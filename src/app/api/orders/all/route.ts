export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 's-maxage=1, stale-while-revalidate=5',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

function mapPaymentStatus(status: number | null | undefined): string {
  if (status === 1) return "VERIFIED";
  if (status === -1) return "REJECTED";
  return "PENDING";
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const yearFilter = searchParams.get('year');
    const pageParam = searchParams.get('page');
    const limitParam = searchParams.get('limit');

    const where: any = { deleted: false };
    if (yearFilter) {
      const targetYear = parseInt(yearFilter, 10);
      if (!Number.isNaN(targetYear)) {
        where.serviceDate = {
          gte: new Date(Date.UTC(targetYear, 0, 1)),
          lt: new Date(Date.UTC(targetYear + 1, 0, 1)),
        };
      }
    }

    const usePagination = pageParam !== null || limitParam !== null;
    const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(limitParam || '100', 10) || 100));
    const skip = (page - 1) * limit;

    // SAFE FETCH: Avoid Prisma relation joins on businessId to prevent Malformed ObjectID errors when businessId is a plain string
    const [orders, totalCount] = usePagination
      ? await Promise.all([
          prisma.order.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip,
            take: limit,
          }),
          prisma.order.count({ where }),
        ])
      : [
          await prisma.order.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          }),
          0,
        ];

    const isObjectId = (val: unknown): val is string =>
      typeof val === 'string' && /^[a-fA-F0-9]{24}$/.test(val);

    const userIdSet = new Set<string>();
    const businessObjectIdSet = new Set<string>();
    const businessNameSet = new Set<string>();

    for (const order of orders) {
      if (isObjectId(order.userId)) userIdSet.add(order.userId);
      if (isObjectId(order.deliveryAgentId)) userIdSet.add(order.deliveryAgentId);
      if (order.businessId) {
        if (isObjectId(order.businessId)) {
          businessObjectIdSet.add(order.businessId);
        } else if (typeof order.businessId === 'string' && order.businessId.trim()) {
          businessNameSet.add(order.businessId.trim());
        }
      }
    }

    const businessOrFilters: any[] = [];
    if (businessObjectIdSet.size > 0) {
      businessOrFilters.push({ id: { in: Array.from(businessObjectIdSet) } });
    }
    if (businessNameSet.size > 0) {
      businessOrFilters.push({ dealerName: { in: Array.from(businessNameSet) } });
    }

    // Fetch only referenced businesses and users with minimal selected fields
    const [businesses, users] = await Promise.all([
      businessOrFilters.length > 0
        ? prisma.business
            .findMany({
              where: { OR: businessOrFilters },
              select: {
                id: true,
                dealerName: true,
                contactNumber: true,
                email: true,
              },
            })
            .catch(() => [] as any[])
        : Promise.resolve([] as any[]),
      userIdSet.size > 0
        ? prisma.user
            .findMany({
              where: { id: { in: Array.from(userIdSet) } },
              select: {
                id: true,
                phone: true,
                username: true,
                email: true,
                role: true,
                isActive: true,
                avatar: true,
                serviceArea: true,
              },
            })
            .catch(() => [] as any[])
        : Promise.resolve([] as any[]),
    ]);

    const businessMap = new Map<string, any>(businesses.map((b: any) => [String(b.id), b]));
    const userMap = new Map<string, any>(users.map((u: any) => [String(u.id), u]));
    const businessByNameMap = new Map<string, any>(businesses.map((b: any) => [b.dealerName?.toLowerCase()?.trim?.() || '', b]));

    const statusMap: { [key: number]: string } = {
      0: 'PENDING',
      1: 'PICKUP_REQUESTED',
      '-1': 'REJECTED',
      2: 'PICKUP_SUCCESSFUL',
      3: 'REPAIRING',
      4: 'OUT_FOR_DELIVERY',
      5: 'DELIVERED'
    };

    const ordersWithStatus = orders.map((order: any) => {
      let business = order.businessId ? businessMap.get(String(order.businessId)) : null;
      if (!business && order.businessId && typeof order.businessId === 'string') {
        business = businessByNameMap.get(order.businessId.toLowerCase().trim());
      }
      
      const user = order.userId ? userMap.get(String(order.userId)) : null;
      const deliveryAgent = order.deliveryAgentId ? userMap.get(String(order.deliveryAgentId)) : null;

      const stCode = Number(order.orderStatus !== undefined ? order.orderStatus : 1);
      const rf = (order.refurbishData as any) || {};

      return {
        id: order.id,
        orderId: order.orderId,
        userId: order.userId,
        businessId: order.businessId,
        deliveryAgentId: order.deliveryAgentId,
        membershipType: order.membershipType,
        brandName: order.brandName,
        productName: order.productName,
        imeiNumber: order.imeiNumber,
        billImage: order.billImage,
        utrScreenshot: order.utrScreenshot,
        invoicePdf: order.invoicePdf,
        refurbishData: order.refurbishData,
        serviceType: rf.serviceType || (stCode === 2 ? 'IN_SERVICE_CENTER' : 'IN_HOUSE'),
        serviceCenterName: rf.serviceCenterName || '',
        updatedByAgentId: rf.updatedByAgentId || order.deliveryAgentId || null,
        updatedByAgentName: rf.updatedByAgentName || deliveryAgent?.username || deliveryAgent?.phone || null,
        statusHistory: rf.statusHistory || [],
        serviceDate: order.serviceDate ? new Date(order.serviceDate).toISOString().slice(0,10) : null,
        deliveryDate: order.deliveryDate ? new Date(order.deliveryDate).toISOString().slice(0,10) : null,
        serviceCenterDate: order.serviceCenterDate ? new Date(order.serviceCenterDate).toISOString().slice(0,10) : null,
        billingDate: order.billingDate,
        orderDate: order.createdAt,
        customerName: order.customerName,
        contactNumber: order.contactNumber ?? null,
        state: order.state,
        pincode: order.pincode,
        fullAddress: order.fullAddress,
        preferredDate: order.preferredDate,
        warrantyStatus: order.warrantyStatus,
        issueType: order.issueType,
        area: order.area,
        pickupAddress: order.pickupAddress,
        fix: order.fix,
        remark: order.remark,
        receiverName: order.receiverName ?? null,
        mobileNumber: order.mobileNumber ?? null,
        amount: order.amount,
        orderStatus: stCode,
        paymentId: order.paymentId,
        paymentDate: order.createdAt,
        paymentStatus: order.paymentStatus ?? null,
        paymentStatusLabel: mapPaymentStatus(order.paymentStatus),
        expireDate: order.expireDate,
        createdAt: order.createdAt,
        deleted: order.deleted,
        user: user ? {
          id: user.id,
          phone: user.phone,
          username: user.username,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          avatar: user.avatar,
        } : null,
        deliveryAgent: deliveryAgent ? {
          id: deliveryAgent.id,
          phone: deliveryAgent.phone,
          username: deliveryAgent.username,
          email: deliveryAgent.email,
          serviceArea: deliveryAgent.serviceArea,
        } : null,
        business: business ? {
          id: business.id,
          dealerName: business.dealerName,
          contactNumber: business.contactNumber,
          email: business.email,
        } : null,
        businessPhone: business?.contactNumber || null,
        status: statusMap[stCode] || 'UNKNOWN'
      };
    });

    return NextResponse.json(
      {
        orders: ordersWithStatus,
        totalCount: usePagination ? totalCount : ordersWithStatus.length,
        ...(usePagination ? { page, limit, totalPages: Math.ceil(totalCount / limit) } : {}),
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("Error fetching orders:", error);
    return NextResponse.json(
      { error: "Failed to fetch all orders", details: error?.message || String(error) },
      { status: 500, headers: corsHeaders }
    );
  }
}
