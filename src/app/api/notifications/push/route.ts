import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const SHAYARI_OFFERS = [
  {
    title: '🎄 Christmas Special • Doorstep Repair!',
    body: 'Phone toota ho ya battery weak, ghar baithe hoga sab theek! Book 60-min pickup today & get ₹100 OFF!',
  },
  {
    title: '✨ Purana Phone Becho, Cash Pao!',
    body: 'Waqt ke saath phone badalna zaroori hai, WePick WeDrop pe best price milna bhi zaroori hai! Instant doorstep valuation.',
  },
  {
    title: '🎁 Refurbished Deals • Festive Dhamaka!',
    body: 'Naya jaisa phone, aadhi keemat mein! 6-month warranty ke saath aaj hi order karein WePick WeDrop par.',
  },
  {
    title: '🚀 60-Minute Express Pickup & Drop!',
    body: 'Service center ki line chhodo, WePick WeDrop ke saath ghar se hi phone jodo! Zero data risk, 100% genuine parts.',
  },
  {
    title: '💝 VIP Pass Offer • Save More!',
    body: 'Har repair aur pickup par extra bachat! Aaj hi VIP Pass activate karein aur paayein priority doorstep service.',
  },
];

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const { title, body, targetRole = 'ALL', mode = 'manual' } = await req.json();

    let finalTitle = title;
    let finalBody = body;

    if (mode === 'random_shayari' || (!finalTitle && !finalBody)) {
      const pick = SHAYARI_OFFERS[Math.floor(Math.random() * SHAYARI_OFFERS.length)];
      finalTitle = pick.title;
      finalBody = pick.body;
    }

    if (!finalTitle || !finalBody) {
      return NextResponse.json(
        { success: false, error: 'Title and body are required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const whereClause: any = {};
    if (targetRole && targetRole !== 'ALL') {
      whereClause.role = targetRole;
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      select: { id: true, username: true, phone: true, role: true, pushToken: true },
    });

    if (users.length > 0) {
      await prisma.notification.createMany({
        data: users.map((u: any) => ({
          userId: u.id,
          title: finalTitle,
          message: finalBody,
          type: 'PROMO',
          isRead: false,
        })),
      }).catch(() => {});
    }

    const tokens = users
      .map((u: any) => u.pushToken)
      .filter((t: any) => typeof t === 'string' && t.startsWith('ExponentPushToken['));

    if (tokens.length === 0) {
      return NextResponse.json(
        {
          success: true,
          sentCount: 0,
          totalUsers: users.length,
          pushDevicesCount: 0,
          inAppOnlyCount: users.length,
          failedCount: 0,
          message: `0 devices have push tokens yet. Delivered in-app notification to ${users.length} user(s).`,
          preview: { title: finalTitle, body: finalBody },
        },
        { headers: corsHeaders }
      );
    }

    const messages = tokens.map((to: string) => ({
      to,
      sound: 'default',
      channelId: 'default',
      priority: 'high',
      title: finalTitle,
      body: finalBody,
      data: { type: 'promo', mode },
    }));

    const chunks: any[][] = [];
    for (let i = 0; i < messages.length; i += 100) {
      chunks.push(messages.slice(i, i + 100));
    }

    const results = [];
    for (const chunk of chunks) {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });
      const json = await res.json();
      results.push(json);
    }

    const devices = users
      .filter((u: any) => typeof u.pushToken === 'string' && u.pushToken.startsWith('ExponentPushToken['))
      .map((u: any) => ({ id: u.id, username: u.username, phone: u.phone, role: u.role }));

    return NextResponse.json(
      {
        success: true,
        sentCount: tokens.length,
        totalUsers: users.length,
        pushDevicesCount: tokens.length,
        devices,
        preview: { title: finalTitle, body: finalBody },
        results,
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('Push notification error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to send push notifications' },
      { status: 500, headers: corsHeaders }
    );
  }
}
