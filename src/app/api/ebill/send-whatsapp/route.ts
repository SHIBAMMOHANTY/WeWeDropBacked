import { NextRequest, NextResponse } from 'next/server';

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
    const {
      phone,
      customerName,
      orderId,
      device,
      imei,
      amount,
      warranty = '15 Days Warranty',
      pdfUrl,
      filename,
    } = await req.json();

    if (!phone || !customerName || !orderId || !device || !amount) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400, headers: corsHeaders }
      );
    }

    const authkey = process.env.MSG91_AUTH_KEY || '';
    const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER || process.env.MSG91_INTEGRATED_NUMBER || '';

    if (!authkey || !integratedNumber) {
      return NextResponse.json(
        { success: false, error: 'MSG91 WhatsApp credentials not configured on server' },
        { status: 500, headers: corsHeaders }
      );
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const toNumber = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const components: Record<string, any> = {
      body_1: { type: 'text', value: String(customerName) },
      body_2: { type: 'text', value: String(orderId) },
      body_3: { type: 'text', value: String(customerName) },
      body_4: { type: 'text', value: String(device) },
      body_5: { type: 'text', value: String(imei || 'N/A') },
      body_6: { type: 'text', value: String(amount) },
      body_7: { type: 'text', value: String(warranty) },
    };

    if (pdfUrl) {
      components.header_1 = {
        type: 'document',
        filename: filename || `${orderId}.pdf`,
        value: pdfUrl,
      };
    }

    const payload = {
      integrated_number: integratedNumber,
      content_type: 'template',
      payload: {
        messaging_product: 'whatsapp',
        type: 'template',
        template: {
          name: 'sellphone_invoice',
          language: {
            code: 'en',
            policy: 'deterministic',
          },
          namespace: null,
          to_and_components: [
            {
              to: [toNumber],
              components,
            },
          ],
        },
      },
    };

    const msgRes = await fetch('https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey,
      },
      body: JSON.stringify(payload),
    });

    const msgData = await msgRes.json().catch(() => ({}));
    if (!msgRes.ok) {
      return NextResponse.json(
        { success: false, error: msgData?.message || 'MSG91 WhatsApp API error', details: msgData },
        { status: msgRes.status, headers: corsHeaders }
      );
    }

    return NextResponse.json({ success: true, data: msgData }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Server error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
