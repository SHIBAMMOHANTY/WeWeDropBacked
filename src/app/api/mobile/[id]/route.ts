import { NextRequest, NextResponse } from 'next/server';
import { DeviceRepository } from '@/repositories/mobile/device.repository';
import { CacheService } from '@/lib/mobile/cache';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, x-agent-key, x-user-id',
};

const deviceResponseHeaders = {
  ...corsHeaders,
  'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    if (!id) {
      return NextResponse.json({ error: 'Device identifier is required' }, { status: 400, headers: corsHeaders });
    }

    const cacheKey = `device_details_${id}`;
    const cachedData = await CacheService.getAsync<any>(cacheKey);
    if (cachedData) {
      return NextResponse.json({ success: true, device: cachedData }, { headers: deviceResponseHeaders });
    }

    // ─── 1. Try Device & DeviceMaster in parallel when id is a Mongo ObjectId ───
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    let device: any = null;
    let master: any = null;

    if (isObjectId) {
      [device, master] = await Promise.all([
        DeviceRepository.findById(id),
        prisma.deviceMaster.findUnique({ where: { id } }),
      ]);
    } else {
      device = await DeviceRepository.findBySlug(id);
    }

    if (device) {
      const deviceDetails = {
        id:          device.id,
        brand:       device.brand,
        model:       device.model,
        display:     device.display     || 'N/A',
        processor:   device.processor   || 'N/A',
        ram:         device.ram         || 'N/A',
        storage:     device.storage     || 'N/A',
        battery:     device.battery     || 'N/A',
        camera:      device.camera      || 'N/A',
        os:          device.os          || 'N/A',
        images:      device.images?.length ? device.images : [],
        launchPrice: device.launchPrice || 0,
        releaseDate: device.releaseDate || null,
      };
      await CacheService.setAsync(cacheKey, deviceDetails, 3600);
      return NextResponse.json({ success: true, device: deviceDetails }, { headers: deviceResponseHeaders });
    }

    // ─── 2. Fallback to DeviceMaster (buyback catalog) ───
    if (isObjectId) {

      if (master) {
        const isApple = master.brand.toLowerCase() === 'apple';
        const deviceDetails = {
          id:          master.id,
          brand:       master.brand,
          model:       `${master.model} (${master.storage})`,
          display:     'N/A',
          processor:   isApple ? 'Apple A-series Chip' : 'Octa Core Processor',
          ram:         isApple ? '6 GB RAM' : '8 GB RAM',
          storage:     master.storage,
          battery:     isApple ? '3349 mAh' : '5000 mAh',
          camera:      isApple ? '12MP + 12MP Dual Camera' : '50MP Rear Camera',
          os:          isApple ? 'iOS' : 'Android',
          images:      [],
          launchPrice: master.launchPrice,
          releaseDate: master.launchDate || null,
          // Buyback prices
          buyback: {
            excellent: master.basePriceExcellent,
            good:      master.basePriceGood,
            average:   master.basePriceAverage,
          },
        };
        await CacheService.setAsync(cacheKey, deviceDetails, 3600);
        return NextResponse.json({ success: true, device: deviceDetails }, { headers: deviceResponseHeaders });
      }
    }

    // ─── 3. Nothing found ───
    return NextResponse.json({ error: 'Device not found' }, { status: 404, headers: corsHeaders });
  } catch (error: any) {
    console.error('Error in mobile details API:', error);
    return NextResponse.json(
      { error: 'Internal Server Error', message: error.message },
      { status: 500, headers: corsHeaders }
    );
  }
}
