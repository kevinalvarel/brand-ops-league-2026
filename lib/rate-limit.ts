import { NextResponse } from "next/server";

export interface RateLimitConfig {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  backend: "upstash" | "memory";
}

interface MemoryBucket {
  timestamps: number[];
  windowMs: number;
}

interface UpstashPipelineItem {
  result?: number | string | null;
  error?: string;
}

interface MemoryKvEntry {
  value: string;
  expiresAtMs: number;
}

const GUEST_DAILY_LIMITS = {
  campaign_plan: 15,
  media_job: 20,
  publish: 25,
  scrape: 10,
  ai_agent: 40,
  url_extract: 10,
} as const;

export type GuestQuotaAction = keyof typeof GUEST_DAILY_LIMITS;

const globalForStores = globalThis as unknown as {
  __brandopsRateLimitStore?: Map<string, MemoryBucket>;
  __brandopsKvStore?: Map<string, MemoryKvEntry>;
};

function getUpstashCredentials(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return { url: url.replace(/\/+$/, ""), token };
}

/**
 * Sliding-window rate limiter backed by Upstash Redis REST with an automatic
 * bounded in-memory fallback.
 */
export class RateLimiter {
  private getStore(): Map<string, MemoryBucket> {
    if (!globalForStores.__brandopsRateLimitStore) {
      globalForStores.__brandopsRateLimitStore = new Map();
    }
    return globalForStores.__brandopsRateLimitStore;
  }

  public resetMemoryStore(): void {
    globalForStores.__brandopsRateLimitStore?.clear();
  }

  private pruneExpiredBuckets(nowMs: number): void {
    const store = this.getStore();
    if (store.size < 250) {
      return;
    }
    for (const [key, bucket] of store.entries()) {
      const latest = bucket.timestamps[bucket.timestamps.length - 1] ?? 0;
      if (nowMs - latest > bucket.windowMs) {
        store.delete(key);
      }
    }
  }

  public checkMemory(
    config: RateLimitConfig,
    nowMs: number = Date.now(),
  ): RateLimitResult {
    this.pruneExpiredBuckets(nowMs);
    const store = this.getStore();
    const windowStart = nowMs - config.windowMs;
    const bucket = store.get(config.key);
    const activeTimestamps = bucket
      ? bucket.timestamps.filter((ts) => ts > windowStart)
      : [];

    if (activeTimestamps.length >= config.limit) {
      const oldest = activeTimestamps[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + config.windowMs - nowMs) / 1000),
      );
      store.set(config.key, {
        timestamps: activeTimestamps,
        windowMs: config.windowMs,
      });
      return {
        allowed: false,
        limit: config.limit,
        remaining: 0,
        retryAfterSeconds,
        backend: "memory",
      };
    }

    activeTimestamps.push(nowMs);
    store.set(config.key, {
      timestamps: activeTimestamps,
      windowMs: config.windowMs,
    });

    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - activeTimestamps.length),
      retryAfterSeconds: 0,
      backend: "memory",
    };
  }

  private upstashKey(config: RateLimitConfig): string {
    return `rl:${config.key}:${Math.floor(Date.now() / config.windowMs)}`;
  }

  private async checkUpstash(
    config: RateLimitConfig,
    creds: { url: string; token: string },
  ): Promise<RateLimitResult | null> {
    const windowSeconds = Math.max(1, Math.ceil(config.windowMs / 1000));
    const redisKey = this.upstashKey(config);

    try {
      const response = await fetch(`${creds.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["EXPIRE", redisKey, windowSeconds, "NX"],
          ["TTL", redisKey],
        ]),
        signal: AbortSignal.timeout(3000),
      });

      if (!response.ok) {
        return null;
      }

      const items = (await response.json()) as UpstashPipelineItem[];
      const count = Number(items?.[0]?.result ?? 0);
      const ttlRaw = Number(items?.[2]?.result ?? windowSeconds);
      const retryAfterSeconds = ttlRaw > 0 ? ttlRaw : windowSeconds;

      if (!Number.isFinite(count) || count <= 0) {
        return null;
      }

      const allowed = count <= config.limit;
      return {
        allowed,
        limit: config.limit,
        remaining: Math.max(0, config.limit - count),
        retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
        backend: "upstash",
      };
    } catch {
      return null;
    }
  }

  public async check(config: RateLimitConfig): Promise<RateLimitResult> {
    const creds = getUpstashCredentials();
    if (creds) {
      const remoteResult = await this.checkUpstash(config, creds);
      if (remoteResult) {
        return remoteResult;
      }
    }
    return this.checkMemory(config);
  }

  /** Counts what a limit has used so far without counting a new request. */
  public async peek(config: RateLimitConfig): Promise<number> {
    const creds = getUpstashCredentials();
    if (creds) {
      try {
        const response = await fetch(
          `${creds.url}/get/${encodeURIComponent(this.upstashKey(config))}`,
          {
            headers: { Authorization: `Bearer ${creds.token}` },
            signal: AbortSignal.timeout(3000),
          },
        );
        if (response.ok) {
          const data = (await response.json()) as { result?: string | null };
          return Number(data.result) || 0;
        }
      } catch {
        // Same fallback as `check`: the local store.
      }
    }
    const windowStart = Date.now() - config.windowMs;
    return (this.getStore().get(config.key)?.timestamps ?? []).filter(
      (ts) => ts > windowStart,
    ).length;
  }

  private guestQuotaConfig(
    sessionId: string,
    action: GuestQuotaAction,
  ): RateLimitConfig {
    const dayKey = new Date().toISOString().slice(0, 10);
    return {
      key: `guest-quota:${sessionId}:${action}:${dayKey}`,
      limit: GUEST_DAILY_LIMITS[action],
      windowMs: 24 * 60 * 60 * 1000,
    };
  }

  public async checkGuestQuota(
    sessionId: string,
    action: GuestQuotaAction,
  ): Promise<RateLimitResult> {
    return this.check(this.guestQuotaConfig(sessionId, action));
  }

  public async guestQuotaLeft(
    sessionId: string,
    action: GuestQuotaAction,
  ): Promise<{ remaining: number; limit: number }> {
    const config = this.guestQuotaConfig(sessionId, action);
    const used = await this.peek(config);
    return { remaining: Math.max(0, config.limit - used), limit: config.limit };
  }
}

/**
 * JSON key-value store backed by Upstash Redis REST with a local TTL map fallback.
 */
export class UpstashKvStore {
  private getMemoryStore(): Map<string, MemoryKvEntry> {
    if (!globalForStores.__brandopsKvStore) {
      globalForStores.__brandopsKvStore = new Map();
    }
    return globalForStores.__brandopsKvStore;
  }

  private pruneExpired(nowMs: number): void {
    const store = this.getMemoryStore();
    if (store.size < 250) {
      return;
    }
    for (const [key, entry] of store.entries()) {
      if (entry.expiresAtMs <= nowMs) {
        store.delete(key);
      }
    }
  }

  public async setJson(
    key: string,
    value: unknown,
    ttlSeconds = 3600,
  ): Promise<"upstash" | "memory"> {
    const serialized = JSON.stringify(value);
    const safeTtl = Math.max(30, Math.floor(ttlSeconds));
    const nowMs = Date.now();

    this.pruneExpired(nowMs);
    this.getMemoryStore().set(key, {
      value: serialized,
      expiresAtMs: nowMs + safeTtl * 1000,
    });

    const creds = getUpstashCredentials();
    if (!creds) {
      return "memory";
    }

    try {
      const response = await fetch(`${creds.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([["SET", key, serialized, "EX", safeTtl]]),
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        return "upstash";
      }
    } catch {
      // Fall back to in-memory KV store when Upstash is unreachable.
    }

    return "memory";
  }

  public async getJson<T>(key: string): Promise<T | null> {
    const creds = getUpstashCredentials();
    if (creds) {
      try {
        const response = await fetch(
          `${creds.url}/get/${encodeURIComponent(key)}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${creds.token}`,
            },
            signal: AbortSignal.timeout(3000),
          },
        );
        if (response.ok) {
          const body = (await response.json()) as { result?: string | null };
          if (typeof body.result === "string" && body.result.length > 0) {
            return JSON.parse(body.result) as T;
          }
        }
      } catch {
        // Fall back to in-memory store.
      }
    }

    const entry = this.getMemoryStore().get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAtMs <= Date.now()) {
      this.getMemoryStore().delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  }
}

export const defaultRateLimiter = new RateLimiter();
export const defaultKvStore = new UpstashKvStore();

export function resetInMemoryRateLimitStore(): void {
  defaultRateLimiter.resetMemoryStore();
}

export function checkMemoryRateLimit(
  config: RateLimitConfig,
  nowMs: number = Date.now(),
): RateLimitResult {
  return defaultRateLimiter.checkMemory(config, nowMs);
}

export async function checkRateLimit(
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  return defaultRateLimiter.check(config);
}

export async function checkGuestQuota(
  sessionId: string,
  action: GuestQuotaAction,
): Promise<RateLimitResult> {
  return defaultRateLimiter.checkGuestQuota(sessionId, action);
}

export function peekRateLimit(config: RateLimitConfig): Promise<number> {
  return defaultRateLimiter.peek(config);
}

export function getGuestQuotaLeft(
  sessionId: string,
  action: GuestQuotaAction,
): Promise<{ remaining: number; limit: number }> {
  return defaultRateLimiter.guestQuotaLeft(sessionId, action);
}

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

export function rateLimitResponse(
  result: RateLimitResult,
  message = "Terlalu banyak permintaan. Silakan tunggu beberapa saat sebelum mencoba lagi.",
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "Retry-After": String(Math.max(1, result.retryAfterSeconds)),
      },
    },
  );
}

export async function setUpstashJson(
  key: string,
  value: unknown,
  ttlSeconds = 3600,
): Promise<"upstash" | "memory"> {
  return defaultKvStore.setJson(key, value, ttlSeconds);
}

export async function getUpstashJson<T>(key: string): Promise<T | null> {
  return defaultKvStore.getJson<T>(key);
}
