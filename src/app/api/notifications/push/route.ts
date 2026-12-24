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
    title: '💔 Ex ne dil toda? Phone mat todo!',
    body: 'Aur agar toot hi gaya hai, toh 60 min me ghar se pickup kara lo! 😉',
  },
  {
    title: '🔋 Battery 2% pe atak gayi?',
    body: 'Zindagi aur phone dono ko boost chahiye! Doorstep battery change book karo.',
  },
  {
    title: '📱 Purana phone = Purani yaadein',
    body: 'Yaadein rakho, phone becho! WePick WeDrop pe milega sabse best cash price. 💸',
  },
  {
    title: '🍕 Pizza 30 min me, Phone repair 60 min me!',
    body: 'Service center ki line me kyun lagna? Ghar baithe phone theek karao. 🚀',
  },
  {
    title: '👀 Screen pe crack, dil pe attack!',
    body: 'Tension nahi, aaj hi doorstep display replacement book karo. 100% genuine parts!',
  },
  {
    title: '🎁 Naya phone lena hai, budget tight hai?',
    body: 'Certified Refurbished phones 6-month warranty ke saath—aadhi keemat me full swag! 😎',
  },
  {
    title: '😂 Dost ne pucha: "Phone naya hai?"',
    body: 'Humne kaha: "Nahi bhai, WePick WeDrop se refurbish karaya hai—chamka diya ekdum!" ✨',
  },
  {
    title: '🔌 Charger pakad ke baithna band karo!',
    body: 'Agar phone sirf ICU (charging cable) pe zinda hai, toh aaj hi battery change book karo. ⚡',
  },
  {
    title: '📸 Camera blur hai ya zindagi?',
    body: 'Zindagi ka toh pata nahi, par phone ka camera 60 min me crystal clear ho jayega! 😍',
  },
  {
    title: '💸 Jeb khali aur purana phone almari me?',
    body: 'Almari se nikalo, cash pao! Instant doorstep valuation on WePick WeDrop. 🤑',
  },
  {
    title: '🛵 Bahar dhoop/sardi hai, tum ghar raho!',
    body: 'Humara pilot aayega, phone le jayega, aur chamka ke wapas de jayega! 🙌',
  },
];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get('list') === '1') {
    const users = await prisma.user.findMany({
      where: { pushToken: { not: null } },
      select: { id: true, username: true, phone: true, role: true, pushToken: true },
      orderBy: { createdAt: 'desc' },
    });
    const devices = users.filter((u: any) => typeof u.pushToken === 'string' && u.pushToken.startsWith('ExponentPushToken['));
    return NextResponse.json({ success: true, devices }, { headers: corsHeaders });
  }
  return sendPushNotification({ mode: 'random_shayari', targetRole: 'ALL' });
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    return sendPushNotification(body);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Invalid request' },
      { status: 400, headers: corsHeaders }
    );
  }
}

async function sendPushNotification({
  title,
  body,
  targetRole = 'ALL',
  targetUserId,
  mode = 'manual',
}: {
  title?: string;
  body?: string;
  targetRole?: string;
  targetUserId?: string;
  mode?: string;
}) {
  try {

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
    if (targetUserId) {
      whereClause.id = String(targetUserId);
    } else if (targetRole && targetRole !== 'ALL') {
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
      subtitle: 'WePick WeDrop • Express Doorstep',
      title: finalTitle,
      body: finalBody,
      richContent: {
        image: 'https://adminwepickwedrop.vercel.app/invoice-logo.jpg',
      },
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
