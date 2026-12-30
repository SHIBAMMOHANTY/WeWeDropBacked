import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET() {
  try {
    const rows = await prisma.notification.findMany({
      where: { type: 'SELLPHONE_INVOICE' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const invoices = rows.map((r: any) => {
      try {
        return { _dbId: r.id, ...JSON.parse(r.message), createdAt: r.createdAt };
      } catch {
        return { _dbId: r.id, id: r.relatedId || r.id, title: r.title, createdAt: r.createdAt };
      }
    });

    return NextResponse.json({ success: true, data: invoices }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500, headers: corsHeaders });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const invoiceId = String(body.id || `EB-WPWB-${Math.floor(100000 + Math.random() * 900000)}`);
    const payload = { ...body, id: invoiceId };

    const existing = await prisma.notification.findFirst({
      where: { type: 'SELLPHONE_INVOICE', relatedId: invoiceId },
    });

    if (existing) {
      const updated = await prisma.notification.update({
        where: { id: existing.id },
        data: {
          title: `Invoice ${invoiceId} - ${payload.modelName || 'Phone'}`,
          message: JSON.stringify(payload),
        },
      });
      return NextResponse.json({ success: true, data: { _dbId: updated.id, ...payload } }, { status: 200, headers: corsHeaders });
    }

    const record = await prisma.notification.create({
      data: {
        title: `Invoice ${invoiceId} - ${payload.modelName || 'Phone'}`,
        message: JSON.stringify(payload),
        type: 'SELLPHONE_INVOICE',
        relatedId: invoiceId,
      },
    });
    return NextResponse.json({ success: true, data: { _dbId: record.id, ...payload } }, { status: 201, headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500, headers: corsHeaders });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const invoiceId = String(body.id || '');
    if (!invoiceId) {
      return NextResponse.json({ success: false, error: 'Missing invoice id' }, { status: 400, headers: corsHeaders });
    }

    const existing = await prisma.notification.findFirst({
      where: { type: 'SELLPHONE_INVOICE', relatedId: invoiceId },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Invoice not found' }, { status: 404, headers: corsHeaders });
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: {
        title: `Invoice ${invoiceId} - ${body.modelName || 'Phone'}`,
        message: JSON.stringify(body),
      },
    });

    return NextResponse.json({ success: true, data: { _dbId: updated.id, ...body } }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500, headers: corsHeaders });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing invoice id' }, { status: 400, headers: corsHeaders });
    }

    const numericId = Number(id);
    const whereClause: any = {
      type: 'SELLPHONE_INVOICE',
      OR: [
        { relatedId: id },
        ...(!Number.isNaN(numericId) && Number.isInteger(numericId) ? [{ id: numericId }] : []),
      ],
    };

    const deleted = await prisma.notification.deleteMany({
      where: whereClause,
    });

    return NextResponse.json({ success: true, deletedCount: deleted.count }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500, headers: corsHeaders });
  }
}
