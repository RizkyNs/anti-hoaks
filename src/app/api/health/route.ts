import { NextResponse } from 'next/server';
import {
  hasAiGatewayCredential,
  hasBlobCredential,
  hasRateLimitCredential,
} from '@/lib/config';
import { getRateLimitMode } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        aiGateway: hasAiGatewayCredential(),
        blob: hasBlobCredential(),
        rateLimit: hasRateLimitCredential(),
      },
      rateLimitMode: getRateLimitMode(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
