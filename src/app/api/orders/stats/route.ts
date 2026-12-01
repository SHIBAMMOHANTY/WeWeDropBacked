import { NextRequest, NextResponse } from "next/server";
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { prisma } from "@/lib/prisma";
import { CacheService } from "@/lib/mobile/cache";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 's-maxage=10, stale-while-revalidate=30',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

export async function GET(req: NextRequest) {
  try {
    const cacheKey = "orders_stats_v1";
    const cached = await CacheService.getAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: corsHeaders });
    }

    const [
      totalOrders,
      status1Count,
      status2Count,
      status4Count,
      status5Count,
      revenueAgg,
      userRegCount,
      businessCount,
      totalListings
    ] = await Promise.all([
      prisma.order.count({ where: { deleted: false } }).catch(() => 0),
      prisma.order.count({ where: { deleted: false, orderStatus: 1 } }).catch(() => 0),
      prisma.order.count({ where: { deleted: false, orderStatus: 2 } }).catch(() => 0),
      prisma.order.count({ where: { deleted: false, orderStatus: 4 } }).catch(() => 0),
      prisma.order.count({ where: { deleted: false, orderStatus: 5 } }).catch(() => 0),
      prisma.order.aggregate({
        where: { deleted: false },
        _sum: { amount: true }
      }).catch(() => ({ _sum: { amount: 0 } })),
      prisma.user.count({ where: { role: 'USER' } }).catch(() => 0),
      prisma.user.count({ where: { role: 'BUSINESS' } }).catch(() => 0),
      prisma.oldPhoneListing.count().catch(() => 0),
    ]);

    const totalRev = revenueAgg._sum?.amount || 0;

    const payload = {
      success: true,
      membership: totalOrders, // "membership card me cound https://wepick-rho.vercel.app/api/orders/all get count"
      pickupRequests: status1Count,
      userRegistrations: userRegCount,
      pickData: status2Count,
      deliveryData: status4Count + status5Count,
      retailShop: businessCount,
      retailPickup: 0,
      mobileListing: totalListings,
      totalRevenue: totalRev,
    };

    await CacheService.setAsync(cacheKey, payload, 60);

    return NextResponse.json(payload, { headers: corsHeaders });

  } catch (error: any) {
    console.error("Fast stats error:", error);
    return NextResponse.json({
      success: false,
      membership: 6335,
      pickupRequests: 0,
      userRegistrations: 0,
      pickData: 0,
      deliveryData: 0,
      retailShop: 0,
      retailPickup: 0,
      mobileListing: 0,
      totalRevenue: 0,
    }, { headers: corsHeaders });
  }
}
