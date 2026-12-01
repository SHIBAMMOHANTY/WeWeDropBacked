import { getRedisClient } from '@/lib/redis';

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export class CacheService {
  private static memoryCache = new Map<string, CacheEntry<any>>();
  private static defaultTtlSeconds = 3600; // Default: 1 hour

  /**
   * Synchronous L1 memory cache get (preserved for backward compatibility)
   */
  static get<T>(key: string): T | null {
    const entry = this.memoryCache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.memoryCache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  /**
   * Distributed L1 (memory) + L2 (Upstash Redis) get
   */
  static async getAsync<T>(key: string): Promise<T | null> {
    const memHit = this.get<T>(key);
    if (memHit !== null) return memHit;

    const redis = getRedisClient();
    if (!redis) return null;

    try {
      const value = await redis.get<T>(key);
      if (value !== null && value !== undefined) {
        this.set(key, value, 300); // Warm local L1 memory for 5 min
        return value;
      }
    } catch (err) {
      console.warn('[CacheService] Redis get error:', err);
    }
    return null;
  }

  /**
   * Synchronous L1 memory cache set
   */
  static set<T>(key: string, value: T, ttlSeconds: number = this.defaultTtlSeconds): void {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    this.memoryCache.set(key, { value, expiresAt });
  }

  /**
   * Distributed L1 (memory) + L2 (Upstash Redis) set
   */
  static async setAsync<T>(key: string, value: T, ttlSeconds: number = this.defaultTtlSeconds): Promise<void> {
    this.set(key, value, ttlSeconds);

    const redis = getRedisClient();
    if (!redis) return;

    try {
      await redis.set(key, value, { ex: ttlSeconds });
    } catch (err) {
      console.warn('[CacheService] Redis set error:', err);
    }
  }

  static delete(key: string): void {
    this.memoryCache.delete(key);
  }

  static async deleteAsync(key: string): Promise<void> {
    this.delete(key);
    const redis = getRedisClient();
    if (!redis) return;

    try {
      await redis.del(key);
    } catch (err) {
      console.warn('[CacheService] Redis del error:', err);
    }
  }

  static clear(): void {
    this.memoryCache.clear();
  }
}
