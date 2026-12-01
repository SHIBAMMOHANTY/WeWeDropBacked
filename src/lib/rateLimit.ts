import { Ratelimit } from '@upstash/ratelimit';
import { getRedisClient } from './redis';

const limiters = new Map<string, Ratelimit>();
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'anonymous';
}

/**
 * Sliding-window rate limiter backed by Upstash Redis when configured,
 * with an in-memory fallback for local dev or unconfigured environments.
 */
export async function checkRateLimit(
  req: Request,
  namespace: string,
  maxRequests: number = 30,
  windowSeconds: number = 60
): Promise<RateLimitResult> {
  const identifier = `${namespace}:${getClientIp(req)}`;
  const redis = getRedisClient();

  if (redis) {
    const cacheKey = `${namespace}:${maxRequests}:${windowSeconds}`;
    let limiter = limiters.get(cacheKey);
    if (!limiter) {
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(maxRequests, `${windowSeconds} s`),
        prefix: `rl:${namespace}`,
      });
      limiters.set(cacheKey, limiter);
    }

    try {
      const res = await limiter.limit(identifier);
      return {
        allowed: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: res.reset,
      };
    } catch (err) {
      console.warn(`[RateLimit:${namespace}] Redis check failed, allowing request:`, err);
      return { allowed: true, limit: maxRequests, remaining: maxRequests, reset: Date.now() + windowSeconds * 1000 };
    }
  }

  // In-memory fallback per serverless instance
  const now = Date.now();
  const bucket = memoryBuckets.get(identifier);
  if (!bucket || now > bucket.resetAt) {
    const resetAt = now + windowSeconds * 1000;
    memoryBuckets.set(identifier, { count: 1, resetAt });
    return { allowed: true, limit: maxRequests, remaining: maxRequests - 1, reset: resetAt };
  }

  bucket.count += 1;
  return {
    allowed: bucket.count <= maxRequests,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - bucket.count),
    reset: bucket.resetAt,
  };
}
