import { NextResponse } from 'next/server';
import {
  PARALLEL_MCP_URL,
  hasBlobCredential,
  hasRateLimitCredential,
  hasZrouterCredential,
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
        aiProvider: hasZrouterCredential(),
        webSearch: Boolean(PARALLEL_MCP_URL),
        blob: hasBlobCredential(),
        rateLimit: hasRateLimitCredential(),
      },
      rateLimitMode: getRateLimitMode(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
