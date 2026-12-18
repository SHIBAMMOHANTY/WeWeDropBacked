function generateFormattedStaffId(role: string, id: string, existingStaffId?: string) {
  if (existingStaffId) return existingStaffId;
  const roleUpper = (role || '').toUpperCase();
  const suffix = id ? id.slice(-4).toUpperCase() : Math.floor(1000 + Math.random() * 9000).toString();
  if (roleUpper.includes('FINANCE')) return `WP-FIN-${suffix}`;
  if (roleUpper.includes('REFURBISH')) return `WP-RFB-${suffix}`;
  if (roleUpper.includes('SELLING')) return `WP-SLT-${suffix}`;
  if (roleUpper.includes('DELIVERY') || roleUpper.includes('AGENT')) return `WP-DLV-${suffix}`;
  if (roleUpper.includes('BUSINESS') || roleUpper.includes('DEALER')) return `WP-BIZ-${suffix}`;
  if (roleUpper.includes('ADMIN')) return `WP-ADM-${suffix}`;
  return `WP-USR-${suffix}`;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse, NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-role, x-user-type, x-filter-role',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const queryRole = url.searchParams.get('role') || url.searchParams.get('type') || url.searchParams.get('userType');
    const isBusinessQuery = url.searchParams.get('isBusiness') === 'true' || url.searchParams.get('business') === 'true';
    const headerRole = req.headers.get('x-role') || req.headers.get('x-user-type') || req.headers.get('x-filter-role');

    const rawRole = (queryRole || headerRole || (isBusinessQuery ? 'BUSINESS' : '')).trim().toUpperCase();

    const where: any = {};
    if (rawRole === 'BUSINESS' || rawRole === 'DEALER') {
      where.role = 'BUSINESS';
    } else if (rawRole === 'USER' || rawRole === 'CUSTOMER') {
      where.role = 'USER';
    } else if (rawRole === 'FINANCE_TEAM' || rawRole === 'FINANCE') {
      where.role = 'FINANCE_TEAM';
    } else if (rawRole === 'REFURBISH_TEAM' || rawRole === 'REFURBISH') {
      where.role = 'REFURBISH_TEAM';
    } else if (rawRole === 'SELLING_TEAM' || rawRole === 'SELLING') {
      where.role = 'SELLING_TEAM';
    } else if (rawRole === 'DELIVERY_AGENT' || rawRole === 'AGENT') {
      where.role = 'DELIVERY_AGENT';
    } else if (rawRole === 'STAFF' || rawRole === 'TEAM' || rawRole === 'AGENTS') {
      where.role = { in: ['DELIVERY_AGENT', 'REFURBISH_TEAM', 'SELLING_TEAM', 'FINANCE_TEAM'] };
    } else if (rawRole === 'SUPER_ADMIN' || rawRole === 'ADMIN') {
      where.role = 'SUPER_ADMIN';
    } else if (rawRole && rawRole !== 'ALL') {
      where.role = rawRole as any;
    }

    const pageParam = url.searchParams.get('page');
    const limitParam = url.searchParams.get('limit');
    const usePagination = pageParam !== null || limitParam !== null;
    const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(limitParam || '100', 10) || 100));
    const skip = (page - 1) * limit;

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...(usePagination ? { skip, take: limit } : {}),
      select: {
        id: true,
        phone: true,
        username: true,
        email: true,
        role: true,
        membership: true,
        isActive: true,
        hasOldPhonePermission: true,
        createdAt: true,
        gstName: true,
        gstNumber: true,
        gstAddress: true,
        gstCertificate: true,
        avatar: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        serviceArea: true,
        numericId: true,
      },
    });

    const safeUsers = users.map((user: any) => ({
      ...user,
      role: user.role,
      staffId: generateFormattedStaffId(user.role, user.id, user.numericId ? String(user.numericId) : null),
      customId: generateFormattedStaffId(user.role, user.id, user.numericId ? String(user.numericId) : null),
      avatar: user.avatar || ""
    }));

    return NextResponse.json(safeUsers, { headers: corsHeaders });
  } catch (error: any) {
    console.error('Fetch users error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error?.message },
      { status: 500, headers: corsHeaders }
    );
  }
}
