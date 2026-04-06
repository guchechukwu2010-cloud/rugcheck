import { NextRequest, NextResponse } from "next/server";

const FREE_LIMIT = 3;

// Lightweight in-memory fallback (single instance only — use Redis in prod)
const memStore: Record<string, { count: number; reset: number }> = {};

async function checkWithRedis(ip: string, increment: boolean): Promise<{ allowed: boolean; remaining: number; reset: number }> {
  const { Redis } = await import("@upstash/redis");
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });

  const key = `rl:${ip}`;
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;

  if (!increment) {
    // Just peek — don't increment
    const count = (await redis.get<number>(key)) ?? 0;
    const ttl = await redis.pttl(key);
    const reset = ttl > 0 ? now + ttl : now + windowMs;
    return { allowed: count < FREE_LIMIT, remaining: Math.max(0, FREE_LIMIT - count), reset };
  }

  const pipe = redis.pipeline();
  pipe.incr(key);
  pipe.pttl(key);
  const [count, ttl] = await pipe.exec<[number, number]>();

  if (count === 1) {
    await redis.pexpire(key, windowMs);
  }

  const reset = ttl > 0 ? now + ttl : now + windowMs;
  const allowed = count <= FREE_LIMIT;

  return { allowed, remaining: Math.max(0, FREE_LIMIT - count), reset };
}

function checkWithMemory(ip: string, increment: boolean): { allowed: boolean; remaining: number; reset: number } {
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;

  if (!memStore[ip] || memStore[ip].reset < now) {
    memStore[ip] = { count: 0, reset: now + windowMs };
  }

  if (increment) {
    memStore[ip].count++;
  }

  const count = memStore[ip].count;
  const reset = memStore[ip].reset;
  const allowed = count < FREE_LIMIT;

  return { allowed, remaining: Math.max(0, FREE_LIMIT - count), reset };
}

export async function GET(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "127.0.0.1";
  
  // Only increment when actually performing a check (not on page load)
  const { searchParams } = new URL(req.url);
  const increment = searchParams.get("increment") === "1";

  try {
    let result: { allowed: boolean; remaining: number; reset: number };

    if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
      result = await checkWithRedis(ip, increment);
    } else {
      result = checkWithMemory(ip, increment);
    }

    return NextResponse.json({
      allowed: result.allowed,
      remaining: result.remaining,
      limit: FREE_LIMIT,
      reset: result.reset,
    });
  } catch (err) {
    console.error("Rate limit error:", err);
    // Fail open — allow the request
    return NextResponse.json({ allowed: true, remaining: FREE_LIMIT, limit: FREE_LIMIT, reset: 0 });
  }
}
