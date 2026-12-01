import { Redis } from '@upstash/redis';

const globalForRedis = globalThis as unknown as { upstashRedis?: Redis | null };

/**
 * Shared HTTP-based Upstash Redis client for Vercel Serverless.
 * Returns null when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not configured,
 * allowing callers to fall back gracefully to in-memory behavior.
 */
export function getRedisClient(): Redis | null {
  if (globalForRedis.upstashRedis !== undefined) {
    return globalForRedis.upstashRedis;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    globalForRedis.upstashRedis = null;
    return null;
  }

  globalForRedis.upstashRedis = new Redis({ url, token });
  return globalForRedis.upstashRedis;
}
