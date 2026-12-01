import fs from "fs";
import path from "path";
import { getRedisClient } from "./redis";

const filePath = path.join(process.cwd(), "data", "revokedTokens.json");
const REDIS_PREFIX = "revoked_jwt:";
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // Matches 7d JWT expiry

let revoked = new Set<string>();

function load() {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const arr = JSON.parse(raw || "[]");
    if (Array.isArray(arr)) revoked = new Set(arr);
  } catch {
    revoked = new Set();
  }
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(Array.from(revoked), null, 2), "utf8");
  } catch {
    // Vercel serverless filesystem is read-only outside /tmp; Redis handles persistence
  }
}

load();

export function isRevoked(token: string) {
  return revoked.has(token);
}

/**
 * Distributed revocation check across all Vercel instances (Upstash Redis + local Set)
 */
export async function isRevokedAsync(token: string): Promise<boolean> {
  if (revoked.has(token)) return true;

  const redis = getRedisClient();
  if (!redis) return false;

  try {
    const found = await redis.get(`${REDIS_PREFIX}${token}`);
    if (found) {
      revoked.add(token);
      return true;
    }
  } catch {
    // Fallback to local Set
  }
  return false;
}

export function revokeToken(token: string) {
  revoked.add(token);
  persist();

  const redis = getRedisClient();
  if (redis) {
    redis.set(`${REDIS_PREFIX}${token}`, "1", { ex: TOKEN_TTL_SECONDS }).catch(() => {});
  }
}

export function clearRevoked() {
  revoked.clear();
  persist();
}

export function listRevoked() {
  return Array.from(revoked);
}
