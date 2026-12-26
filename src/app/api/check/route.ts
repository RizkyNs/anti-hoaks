import { assertAiConfigured } from '@/lib/ai/provider';
import { assertBlobConfigured } from '@/lib/blob/storage';
import { checkRequestSchema } from '@/lib/contracts';
import { AppError, ERROR_MESSAGES, toErrorResponse } from '@/lib/errors';
import { runFactCheck } from '@/lib/fact-check/orchestrator';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BODY_BYTES = 16_384;

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, 'check');

    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > MAX_BODY_BYTES) {
      throw new AppError('VALIDATION_ERROR', 413, ERROR_MESSAGES.VALIDATION_ERROR);
    }
    const rawText = await request.text();
    if (rawText.length > MAX_BODY_BYTES) {
      throw new AppError('VALIDATION_ERROR', 413, ERROR_MESSAGES.VALIDATION_ERROR);
    }

    let raw: unknown;
    try {
      raw = JSON.parse(rawText);
    } catch {
      throw new AppError('VALIDATION_ERROR', 400, ERROR_MESSAGES.VALIDATION_ERROR);
    }

    const parsed = checkRequestSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 400, ERROR_MESSAGES.VALIDATION_ERROR);
    }

    assertAiConfigured();
    if (parsed.data.image) assertBlobConfigured();

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of runFactCheck(parsed.data)) {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          }
        } catch {
          controller.enqueue(
            encoder.encode(
              `${JSON.stringify({
                type: 'error',
                code: 'INTERNAL_ERROR',
                message: ERROR_MESSAGES.INTERNAL_ERROR,
              })}\n`,
            ),
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, no-cache',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
