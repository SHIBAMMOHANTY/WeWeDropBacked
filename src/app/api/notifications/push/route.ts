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
    body: 'Zindagi aur phone dono ko boost chahiye! Doorstep battery change book karo. ⚡',
  },
  {
    title: '🍕 Pizza 30 min me, Phone repair 60 min me!',
    body: 'Service center ki line chhodo, ghar baithe phone theek karao. 🚀',
  },
  {
    title: '📱 Screen pe crack, dil pe attack!',
    body: 'Tension mat lo, humara pilot 60 min me naya display laga dega! ✨',
  },
  {
    title: '💸 Purana phone pada hai bekaar?',
    body: 'Bech do WePickWeDrop pe, pao instant UPI cash bina kisi jhanjhat ke! 🤑',
  },
  {
    title: '☕ Chai thandi ho jayegi, par humara pilot nahi!',
    body: 'Fastest doorstep pickup & repair in town—abhi book karo. 🛵',
  },
  {
    title: '🌧️ Mausam ho ya phone hang, dono mood kharab karte hain!',
    body: 'Phone ko do naya life, doorstep service sirf ek tap door. 🔧',
  },
  {
    title: '😎 Swag tabhi jab phone ho chamakdaar!',
    body: 'Cracked back glass ya dull battery? Aaj hi fix karao ghar baithe! 💎',
  },
  {
    title: '🏃‍♂️ Service center ke chakkar lagana band!',
    body: 'Ab service center khud aapke ghar aayega—60 min me! 🏠',
  },
  {
    title: '📸 Selfie blur aa rahi hai?',
    body: 'Camera lens ho ya speaker, sab original quality me repair hoga! 🎯',
  },
  {
    title: '🔥 Naya phone lena hai par budget tight hai?',
    body: '32-point checked refurbished phones dekho, warranty ke saath! 🛡️',
  },
  {
    title: '⚡ Charger hila-hila ke thak gaye?',
    body: 'Charging jack repair karao aur bina ruke scroll karo! 📲',
  },
  {
    title: '🎁 Purane phone ka best daam chahiye?',
    body: '60 second me price check karo aur ghar se free pickup pao! 🚚',
  },
  {
    title: '🤫 Ek secret batayein?',
    body: 'Aapka phone repair ho sakta hai bina ghar se bahar kadam rakhe! 🛋️',
  },
  {
    title: '🚀 Rocket se tez, bharose me best!',
    body: 'WePickWeDrop ke saath phone repair aur buyback dono super easy. 💯',
  },
  {
    title: '🎧 Awaaz kam aa rahi hai ya mic kharab hai?',
    body: 'Hello-hello bolna band karo, 60 min me speaker/mic fix karao! 🔊',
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

async function generateRandomShayariWithAI(): Promise<{ title: string; body: string } | null> {
  const prompt =
    'Generate 1 short, funny, catchy Hinglish shayari/one-liner push notification for WePickWeDrop (60-minute doorstep mobile repair, sell old phone for instant cash, certified refurbished phones). Return ONLY valid JSON: {"title":"<emoji + short catchy title max 50 chars>","body":"<short witty line max 100 chars>"}.';

  try {
    if (process.env.GEMINI_API_KEY) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 1.0, responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const parsed = text ? JSON.parse(text) : null;
        if (parsed?.title && parsed?.body) return { title: parsed.title, body: parsed.body };
      }
    }

    if (process.env.OPENAI_API_KEY) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 1.0,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        const parsed = text ? JSON.parse(text) : null;
        if (parsed?.title && parsed?.body) return { title: parsed.title, body: parsed.body };
      }
    }
  } catch {
    // Fallback to local pool
  }
  return null;
}

    if (mode === 'random_shayari' || (!finalTitle && !finalBody)) {
      let pick = await generateRandomShayariWithAI();

      if (!pick) {
        const recentLogs = await prisma.notification.findMany({
          where: { type: 'SHAYARI_SENT_LOG' },
          orderBy: { createdAt: 'desc' },
          take: SHAYARI_OFFERS.length - 1,
          select: { title: true },
        });
        const recentTitles = new Set(recentLogs.map((l: any) => l.title));
        const available = SHAYARI_OFFERS.filter((s) => !recentTitles.has(s.title));
        const pool = available.length > 0 ? available : SHAYARI_OFFERS;
        pick = pool[Math.floor(Math.random() * pool.length)];
      }

      finalTitle = pick.title;
      finalBody = pick.body;

      await prisma.notification
        .create({
          data: {
            title: pick.title,
            message: pick.body,
            type: 'SHAYARI_SENT_LOG',
          },
        })
        .catch(() => {});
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
