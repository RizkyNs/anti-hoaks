import { NextResponse } from 'next/server';
import { createUploadAuthorization } from '@/lib/blob/storage';
import { uploadRequestSchema } from '@/lib/contracts';
import { AppError, ERROR_MESSAGES, toErrorResponse } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, 'upload');

    const raw = await request.json().catch(() => null);
    const parsed = uploadRequestSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 400, ERROR_MESSAGES.VALIDATION_ERROR);
    }

    const authorization = await createUploadAuthorization(parsed.data);
    return NextResponse.json(authorization, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
