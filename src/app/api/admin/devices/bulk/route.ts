import { z } from 'zod';
import { getAuthSession, jsonResponse } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { parse as csvParse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { waitUntil } from '@vercel/functions';
import { emitRealtimeEvent } from '@/lib/realtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStoreHeaders = { 'Cache-Control': 'no-store' };

const bulkRowSchema = z.object({
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  name: z.string().trim().optional().nullable(),
  storage: z.string().trim().min(1),
  launchPrice: z.coerce.number().nonnegative().optional().default(0),
  launchDate: z.string().trim().optional().nullable(),
  basePriceExcellent: z.coerce.number().nonnegative(),
  basePriceGood: z.coerce.number().nonnegative().optional().default(0),
  basePriceAverage: z.coerce.number().nonnegative().optional().default(0),
  isActive: z.boolean().optional().default(true),
});

function normalizeStorageLabel(raw: string): string {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  return cleaned
    .replace(/(\d+)(G|T)B?/g, (_, n, unit) => `${n}${unit === 'T' ? 'TB' : 'GB'}`)
    .replace(/GBB/g, 'GB')
    .replace(/TBB/g, 'TB');
}

function normalizeDeviceName(brand: string, model: string, existingName?: string | null) {
  const b = brand.trim();
  const m = model.trim();
  const n = (existingName || '').trim();
  if (n) return n;
  return m.toLowerCase().startsWith(b.toLowerCase()) ? m : `${b} ${m}`;
}

/**
 * POST /api/admin/devices/bulk
 * Supports JSON ({ devices: [...] }) or multipart/form-data (CSV / XLSX file)
 * for fast batched upsert into DeviceMaster.
 */
export async function POST(req: Request) {
  try {
    const session = await getAuthSession(req);
    if (session.role !== 'SUPER_ADMIN') {
      return jsonResponse({ error: 'Forbidden' }, 403, noStoreHeaders);
    }

    let rawRows: any[] = [];
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return jsonResponse({ error: 'File is required' }, 400, noStoreHeaders);
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const fileName = (file.name || '').toLowerCase();

      if (fileName.endsWith('.csv')) {
        rawRows = csvParse(buffer.toString('utf8'), {
          columns: true,
          skip_empty_lines: true,
          trim: true,
        });
      } else {
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const firstSheet = workbook.SheetNames[0];
        rawRows = firstSheet ? XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet]) : [];
      }
    } else {
      const body = await req.json();
      rawRows = Array.isArray(body) ? body : body.devices || [];
    }

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return jsonResponse({ error: 'No device rows provided' }, 400, noStoreHeaders);
    }

    let created = 0;
    let updated = 0;
    const errors: Array<{ row: number; error: string }> = [];

    // Process in parallel chunks of 10 to maximize throughput without exhausting MongoDB pool
    const CHUNK_SIZE = 10;
    for (let i = 0; i < rawRows.length; i += CHUNK_SIZE) {
      const chunk = rawRows.slice(i, i + CHUNK_SIZE);
      await Promise.all(
        chunk.map(async (raw, idx) => {
          const rowNum = i + idx + 1;
          try {
            const parsed = bulkRowSchema.parse({
              brand: raw.brand ?? raw.Brand,
              model: raw.model ?? raw.Model,
              name: raw.name ?? raw.Name,
              storage: raw.storage ?? raw.Storage ?? raw.variant ?? raw.Variant,
              launchPrice: raw.launchPrice ?? raw.LaunchPrice ?? 0,
              launchDate: raw.launchDate ?? raw.LaunchDate ?? null,
              basePriceExcellent: raw.basePriceExcellent ?? raw.BasePriceExcellent ?? raw.price ?? raw.Price,
              basePriceGood: raw.basePriceGood ?? raw.BasePriceGood ?? 0,
              basePriceAverage: raw.basePriceAverage ?? raw.BasePriceAverage ?? 0,
              isActive: raw.isActive ?? true,
            });

            const storage = normalizeStorageLabel(parsed.storage);
            const name = normalizeDeviceName(parsed.brand, parsed.model, parsed.name);
            const basePriceGood =
              parsed.basePriceGood > 0
                ? parsed.basePriceGood
                : Math.round(parsed.basePriceExcellent * 0.9);
            const basePriceAverage =
              parsed.basePriceAverage > 0
                ? parsed.basePriceAverage
                : Math.round(parsed.basePriceExcellent * 0.78);

            const existing = await prisma.deviceMaster.findFirst({
              where: {
                brand: { equals: parsed.brand, mode: 'insensitive' },
                model: { equals: parsed.model, mode: 'insensitive' },
                storage: { equals: storage, mode: 'insensitive' },
              },
              select: { id: true },
            });

            const data = {
              brand: parsed.brand,
              model: parsed.model,
              name,
              storage,
              launchPrice: parsed.launchPrice,
              launchDate: parsed.launchDate ?? null,
              basePriceExcellent: parsed.basePriceExcellent,
              basePriceGood,
              basePriceAverage,
              isActive: parsed.isActive,
              isDeleted: false,
            };

            if (existing) {
              await prisma.deviceMaster.update({ where: { id: existing.id }, data });
              updated += 1;
            } else {
              await prisma.deviceMaster.create({ data });
              created += 1;
            }
          } catch (err: any) {
            errors.push({ row: rowNum, error: err?.message || 'Invalid row' });
          }
        })
      );
    }

    waitUntil(
      emitRealtimeEvent('admin-dashboard', 'devices:updated', {
        action: 'bulk_upsert',
        created,
        updated,
      })
    );

    return jsonResponse(
      {
        success: true,
        totalProcessed: rawRows.length,
        created,
        updated,
        failed: errors.length,
        errors: errors.slice(0, 20),
      },
      200,
      noStoreHeaders
    );
  } catch (error: any) {
    return jsonResponse(
      { error: error?.message || 'Bulk upload failed' },
      error?.status || 500,
      noStoreHeaders
    );
  }
}
