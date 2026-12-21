import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET() {
  try {
    const users = await prisma.user.findMany({
      where: { role: 'BILLING_USER' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        phone: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ success: true, users }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch billing users' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { username, phone, email, password } = await req.json();

    if (!username || !phone || !password) {
      return NextResponse.json(
        { success: false, error: 'Name, Phone, and Password are required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ phone: cleanPhone }, ...(email ? [{ email }] : [])],
      },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'A user with this phone or email already exists' },
        { status: 409, headers: corsHeaders }
      );
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);

    const user = await prisma.user.create({
      data: {
        username: String(username).trim(),
        phone: cleanPhone,
        email: email ? String(email).trim() : null,
        password: hashedPassword,
        role: 'BILLING_USER',
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        phone: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, user }, { status: 201, headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create billing user' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, isActive } = await req.json();
    if (!id) {
      return NextResponse.json({ success: false, error: 'User id required' }, { status: 400, headers: corsHeaders });
    }
    const user = await prisma.user.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
      select: { id: true, isActive: true },
    });
    return NextResponse.json({ success: true, user }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update billing user' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { id, username, phone, email, password } = await req.json();
    if (!id || !username || !phone) {
      return NextResponse.json(
        { success: false, error: 'id, username, and phone are required' },
        { status: 400, headers: corsHeaders }
      );
    }
    const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
    const data: any = {
      username: String(username).trim(),
      phone: cleanPhone,
      email: email ? String(email).trim() : null,
    };
    if (password && String(password).trim()) {
      data.password = await bcrypt.hash(String(password).trim(), 10);
    }
    const user = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        username: true,
        phone: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ success: true, user }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to edit billing user' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'User id required' }, { status: 400, headers: corsHeaders });
    }
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ success: true }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete billing user' },
      { status: 500, headers: corsHeaders }
    );
  }
}
