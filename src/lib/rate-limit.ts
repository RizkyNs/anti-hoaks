import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { hasRateLimitCredential, isProduction } from './config';
import { AppError, ERROR_MESSAGES } from './errors';
import { getClientIp } from './security';

export type RateLimitMode = 'upstash' | 'memory-dev' | 'disabled';

const LIMITS = {
  check: { requests: 5, window: '1 m' as const },
  upload: { requests: 10, window: '1 m' as const },
};

type Bucket = keyof typeof LIMITS;

const upstashLimiters = new Map<Bucket, Ratelimit>();
const memoryHits = new Map<string, number[]>();

function getUpstashLimiter(bucket: Bucket): Ratelimit | null {
  if (!hasRateLimitCredential()) return null;
  let limiter = upstashLimiters.get(bucket);
  if (!limiter) {
    const redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    });
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LIMITS[bucket].requests, LIMITS[bucket].window),
      prefix: `antihoaks:${bucket}`,
      analytics: false,
    });
    upstashLimiters.set(bucket, limiter);
  }
  return limiter;
}

export function getRateLimitMode(): RateLimitMode {
  if (hasRateLimitCredential()) return 'upstash';
  return isProduction() ? 'disabled' : 'memory-dev';
}

function checkMemoryLimit(key: string, max: number): boolean {
  const now = Date.now();
  const recent = (memoryHits.get(key) ?? []).filter((ts) => now - ts < 60_000);
  if (recent.length >= max) {
    memoryHits.set(key, recent);
    return false;
  }
  recent.push(now);
  memoryHits.set(key, recent);
  if (memoryHits.size > 5000) {
    for (const [entryKey, stamps] of memoryHits) {
      if (stamps.every((ts) => now - ts >= 60_000)) memoryHits.delete(entryKey);
    }
  }
  return true;
}

export async function enforceRateLimit(
  request: Request,
  bucket: Bucket,
): Promise<void> {
  const ip = getClientIp(request);
  const key = `${bucket}:${ip}`;
  const { requests } = LIMITS[bucket];

  const limiter = getUpstashLimiter(bucket);
  if (limiter) {
    try {
      const result = await limiter.limit(ip);
      if (!result.success) {
        throw new AppError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED);
      }
      return;
    } catch (error) {
      if (error instanceof AppError) throw error;
      // Fail-open bila Upstash sementara tidak terjangkau; jangan tampilkan detail internal.
      return;
    }
  }

  if (!isProduction() && !checkMemoryLimit(key, requests)) {
    throw new AppError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED);
  }
}
