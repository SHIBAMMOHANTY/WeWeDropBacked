import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const { userId, pushToken } = await req.json();
    if (!userId || !pushToken) {
      return NextResponse.json(
        { success: false, error: 'userId and pushToken are required' },
        { status: 400, headers: corsHeaders }
      );
    }

    await prisma.user.update({
      where: { id: String(userId) },
      data: { pushToken: String(pushToken) },
    });

    return NextResponse.json({ success: true }, { headers: corsHeaders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save push token' },
      { status: 500, headers: corsHeaders }
    );
  }
}
