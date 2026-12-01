import Pusher from 'pusher';

const globalForPusher = globalThis as unknown as { pusherClient?: Pusher | null };

function getPusherClient(): Pusher | null {
  if (globalForPusher.pusherClient !== undefined) {
    return globalForPusher.pusherClient;
  }

  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.PUSHER_CLUSTER || 'ap2'; // ap2 = Mumbai

  if (!appId || !key || !secret) {
    globalForPusher.pusherClient = null;
    return null;
  }

  globalForPusher.pusherClient = new Pusher({
    appId,
    key,
    secret,
    cluster,
    useTLS: true,
  });
  return globalForPusher.pusherClient;
}

/**
 * Publish a real-time event via Pusher Channels (Vercel-compatible WebSocket alternative).
 * Safe no-op when Pusher environment variables are not configured.
 */
export async function emitRealtimeEvent(
  channel: string | string[],
  event: string,
  data: Record<string, any>
): Promise<void> {
  const pusher = getPusherClient();
  if (!pusher) return;

  try {
    await pusher.trigger(channel, event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(`[Realtime] Failed to trigger ${event}:`, err);
  }
}
