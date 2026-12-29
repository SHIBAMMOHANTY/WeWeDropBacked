import { z } from 'zod';
import { getAuthSession, jsonResponse } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { waitUntil } from '@vercel/functions';
import { emitRealtimeEvent } from '@/lib/realtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStoreHeaders = { 'Cache-Control': 'no-store' };
const brandCacheHeaders = { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' };

function normalizeStorageLabel(raw: string): string {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  // Normalize "8GB/256GB" or "256GB" consistently
  return cleaned
    .replace(/(\d+)(G|T)B?/g, (_, n, unit) => `${n}${unit === 'T' ? 'TB' : 'GB'}`)
    .replace(/GBB/g, 'GB')
    .replace(/TBB/g, 'TB');
}

const deviceSchema = z.object({
  brand: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(240).optional().nullable(),
  storage: z.string().trim().min(1).max(30),
  launchPrice: z.coerce.number().nonnegative().optional().default(0),
  launchDate: z.string().trim().max(30).optional().nullable(),
  basePriceExcellent: z.coerce.number().nonnegative(),
  basePriceGood: z.coerce.number().nonnegative().optional().default(0),
  basePriceAverage: z.coerce.number().nonnegative().optional().default(0),
  isActive: z.boolean().optional()
});
const updateSchema = deviceSchema.partial().extend({ id: z.string().min(1) });
async function requireAdmin(req: Request) { const session = await getAuthSession(req); if (session.role !== 'SUPER_ADMIN') throw new Error('Forbidden'); }

function normalizeDeviceName(brand: string, model: string, existingName?: string | null) {
  const brandValue = String(brand || '').trim();
  const modelValue = String(model || '').trim();
  const requestedName = String(existingName || '').trim();

  if (requestedName) return requestedName;
  if (!brandValue || !modelValue) return '';

  const alreadyPrefixed = modelValue.toLowerCase().startsWith(brandValue.toLowerCase());
  return alreadyPrefixed ? modelValue : `${brandValue} ${modelValue}`;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url); const brand = searchParams.get('brand')?.trim();
    if (searchParams.get('view') === 'brands') {
      const rows = await prisma.deviceMaster.findMany({ where: { isDeleted: false }, select: { brand: true } });
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.brand, (counts.get(row.brand) || 0) + 1);
      const brands = [...counts.entries()]
        .map(([brand, deviceCount]) => ({ brand, deviceCount }))
        .filter((item) => Number(item.deviceCount) > 0)
        .sort((a, b) => a.brand.localeCompare(b.brand));
      return jsonResponse({ success: true, brands }, 200, brandCacheHeaders);
    }
    const page = Math.max(1, Number(searchParams.get('page')) || 1); const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 25));
    const where: any = { isDeleted: false };
    if (brand) where.brand = { equals: brand, mode: 'insensitive' as const };
    const [total, devices] = await Promise.all([prisma.deviceMaster.count({ where }), prisma.deviceMaster.findMany({ where, orderBy: [{ name: 'asc' }, { storage: 'asc' }, { model: 'asc' }], skip: (page - 1) * limit, take: limit })]);
    return jsonResponse({ success: true, devices, pagination: { total, page, limit, pages: Math.ceil(total / limit) } }, 200, noStoreHeaders);
  } catch (error: any) { return jsonResponse({ error: error.message || 'Failed to load devices' }, error.message === 'Forbidden' ? 403 : 500, noStoreHeaders); }
}

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const input = deviceSchema.parse(await req.json());

    const normalizedStorage = normalizeStorageLabel(input.storage);
    const normalizedName = normalizeDeviceName(input.brand, input.model, input.name);
    const basePriceGood =
      input.basePriceGood > 0
        ? input.basePriceGood
        : Math.round(input.basePriceExcellent * 0.9);
    const basePriceAverage =
      input.basePriceAverage > 0
        ? input.basePriceAverage
        : Math.round(input.basePriceExcellent * 0.78);

    const existingDevice = await prisma.deviceMaster.findFirst({
      where: {
        brand: { equals: input.brand, mode: 'insensitive' },
        model: { equals: input.model, mode: 'insensitive' },
        storage: { equals: normalizedStorage, mode: 'insensitive' },
      },
      select: { id: true, isDeleted: true },
    });

    if (existingDevice && !existingDevice.isDeleted) {
      return jsonResponse({ error: 'A device with this brand, model, and storage already exists' }, 409, noStoreHeaders);
    }

    const payload = {
      ...input,
      storage: normalizedStorage,
      name: normalizedName,
      basePriceGood,
      basePriceAverage,
      isActive: input.isActive ?? true,
      isDeleted: false,
    };

    // Restore soft-deleted record instead of failing with P2002 unique constraint error
    const device = existingDevice?.isDeleted
      ? await prisma.deviceMaster.update({
          where: { id: existingDevice.id },
          data: payload,
        })
      : await prisma.deviceMaster.create({ data: payload });

    waitUntil(
      emitRealtimeEvent('admin-dashboard', 'devices:updated', {
        action: 'created',
        deviceId: device.id,
        brand: device.brand,
        model: device.model,
      })
    );

    return jsonResponse({ success: true, device }, 201, noStoreHeaders);
  } catch (error: any) {
    if (error instanceof z.ZodError) return jsonResponse({ error: 'Validation failed', details: error.errors }, 400, noStoreHeaders);
    if (error.code === 'P2002') return jsonResponse({ error: 'A device with this brand, model, and storage already exists' }, 409, noStoreHeaders);
    return jsonResponse({ error: error.message || 'Failed to create device' }, error.message === 'Forbidden' ? 403 : 500, noStoreHeaders);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin(req);
    const { id, ...data } = updateSchema.parse(await req.json());

    const existing = await prisma.deviceMaster.findUnique({
      where: { id },
      select: { id: true, brand: true, model: true, storage: true, isDeleted: true }
    });

    if (!existing || existing.isDeleted) {
      return jsonResponse({ error: 'Device not found' }, 404, noStoreHeaders);
    }

    const nextBrand = data.brand ?? existing.brand;
    const nextModel = data.model ?? existing.model;
    const nextStorage = data.storage ? normalizeStorageLabel(data.storage) : existing.storage;

    const duplicate = await prisma.deviceMaster.findFirst({
      where: {
        isDeleted: false,
        brand: nextBrand,
        model: nextModel,
        storage: nextStorage,
        id: { not: id }
      },
      select: { id: true }
    });

    if (duplicate) {
      return jsonResponse({ error: 'A device with this brand, model, and storage already exists' }, 409, noStoreHeaders);
    }

    const nextName = normalizeDeviceName(nextBrand, nextModel, data.name ?? undefined);
    const updatePayload: any = { ...data, storage: nextStorage, name: nextName };
    if (data.basePriceExcellent && data.basePriceExcellent > 0) {
      if (data.basePriceGood === 0) updatePayload.basePriceGood = Math.round(data.basePriceExcellent * 0.9);
      if (data.basePriceAverage === 0) updatePayload.basePriceAverage = Math.round(data.basePriceExcellent * 0.78);
    }
    const device = await prisma.deviceMaster.update({ where: { id }, data: updatePayload });
    waitUntil(
      emitRealtimeEvent('admin-dashboard', 'devices:updated', {
        action: 'updated',
        deviceId: device.id,
      })
    );
    return jsonResponse({ success: true, device }, 200, noStoreHeaders);
  } catch (error: any) {
    if (error instanceof z.ZodError) return jsonResponse({ error: 'Validation failed', details: error.errors }, 400, noStoreHeaders);
    if (error?.code === 'P2002') return jsonResponse({ error: 'A device with this brand, model, and storage already exists' }, 409, noStoreHeaders);
    if (error?.code === 'P2025') return jsonResponse({ error: 'Device not found' }, 404, noStoreHeaders);
    return jsonResponse({ error: error.message || 'Failed to update device' }, error.message === 'Forbidden' ? 403 : 500, noStoreHeaders);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin(req);
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return jsonResponse({ error: 'Device id is required' }, 400, noStoreHeaders);
    await prisma.deviceMaster.update({ where: { id }, data: { isDeleted: true } });
    return jsonResponse({ success: true }, 200, noStoreHeaders);
  } catch (error: any) {
    return jsonResponse({ error: error.message || 'Failed to delete device' }, error.message === 'Forbidden' ? 403 : 500, noStoreHeaders);
  }
}
