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
}

const globalForRateLimit = globalThis as unknown as {
  __brandopsRateLimitStore?: Map<string, MemoryBucket>;
};

function getMemoryStore(): Map<string, MemoryBucket> {
  if (!globalForRateLimit.__brandopsRateLimitStore) {
    globalForRateLimit.__brandopsRateLimitStore = new Map();
  }
  return globalForRateLimit.__brandopsRateLimitStore;
}

export function resetInMemoryRateLimitStore(): void {
  globalForRateLimit.__brandopsRateLimitStore?.clear();
}

export function checkMemoryRateLimit(
  config: RateLimitConfig,
  nowMs: number = Date.now(),
): RateLimitResult {
  const store = getMemoryStore();
  const windowStart = nowMs - config.windowMs;
  const bucket = store.get(config.key) ?? { timestamps: [] };

  const activeTimestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= config.limit) {
    const oldest = activeTimestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + config.windowMs - nowMs) / 1000),
    );
    store.set(config.key, { timestamps: activeTimestamps });
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      retryAfterSeconds,
      backend: "memory",
    };
  }

  activeTimestamps.push(nowMs);
  store.set(config.key, { timestamps: activeTimestamps });

  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - activeTimestamps.length),
    retryAfterSeconds: 0,
    backend: "memory",
  };
}

interface UpstashPipelineItem {
  result?: number | string | null;
  error?: string;
}

async function checkUpstashRateLimit(
  config: RateLimitConfig,
  restUrl: string,
  restToken: string,
): Promise<RateLimitResult | null> {
  const windowSeconds = Math.max(1, Math.ceil(config.windowMs / 1000));
  const redisKey = `rl:${config.key}:${Math.floor(Date.now() / config.windowMs)}`;
  const endpoint = `${restUrl.replace(/\/+$/, "")}/pipeline`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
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

export async function checkRateLimit(
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    const remoteResult = await checkUpstashRateLimit(
      config,
      restUrl,
      restToken,
    );
    if (remoteResult) {
      return remoteResult;
    }
  }

  return checkMemoryRateLimit(config);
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

export async function checkGuestQuota(
  sessionId: string,
  action: GuestQuotaAction,
): Promise<RateLimitResult> {
  const limit = GUEST_DAILY_LIMITS[action];
  const dayKey = new Date().toISOString().slice(0, 10);
  return checkRateLimit({
    key: `guest-quota:${sessionId}:${action}:${dayKey}`,
    limit,
    windowMs: 24 * 60 * 60 * 1000,
  });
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

interface MemoryKvEntry {
  value: string;
  expiresAtMs: number;
}

const globalForKv = globalThis as unknown as {
  __brandopsKvStore?: Map<string, MemoryKvEntry>;
};

function getMemoryKvStore(): Map<string, MemoryKvEntry> {
  if (!globalForKv.__brandopsKvStore) {
    globalForKv.__brandopsKvStore = new Map();
  }
  return globalForKv.__brandopsKvStore;
}

export async function setUpstashJson(
  key: string,
  value: unknown,
  ttlSeconds = 3600,
): Promise<"upstash" | "memory"> {
  const serialized = JSON.stringify(value);
  const safeTtl = Math.max(30, Math.floor(ttlSeconds));

  getMemoryKvStore().set(key, {
    value: serialized,
    expiresAtMs: Date.now() + safeTtl * 1000,
  });

  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!restUrl || !restToken) {
    return "memory";
  }

  try {
    const endpoint = `${restUrl.replace(/\/+$/, "")}/pipeline`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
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

export async function getUpstashJson<T>(key: string): Promise<T | null> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    try {
      const endpoint = `${restUrl.replace(/\/+$/, "")}/get/${encodeURIComponent(key)}`;
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${restToken}`,
        },
        signal: AbortSignal.timeout(3000),
      });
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

  const entry = getMemoryKvStore().get(key);
  if (!entry) {
    return null;
  }
  if (entry.expiresAtMs <= Date.now()) {
    getMemoryKvStore().delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    return null;
  }
}

