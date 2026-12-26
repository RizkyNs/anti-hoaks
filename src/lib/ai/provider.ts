import { z } from 'zod';
import { AI_MODEL, LIMITS, ZROUTER_BASE_URL, hasZrouterCredential } from '@/lib/config';
import { AppError, ERROR_MESSAGES } from '@/lib/errors';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
}

export function assertAiConfigured(): void {
  if (!hasZrouterCredential()) {
    throw new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      'Layanan AI (ZROUTER_API_KEY) belum dikonfigurasi pada deployment ini.',
    );
  }
}

/** Gambar dikirim benar-benar sebagai data multimodal ke model vision. */
export function buildImageDataUrl(
  bytes: Uint8Array,
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp',
): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mediaType};base64,${btoa(binary)}`;
}

function extractJsonObject(content: string): unknown {
  const trimmed = content.trim();
  const candidates: string[] = [trimmed];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) candidates.push(fenced[1].trim());
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // coba kandidat berikutnya
    }
  }
  return null;
}

function mapProviderHttpError(status: number, code: string): AppError {
  if (status === 401 || code === 'invalid_api_key') {
    return new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      'Kredensial layanan AI tidak valid. Periksa ZROUTER_API_KEY.',
    );
  }
  if (status === 402 || code === 'insufficient_balance') {
    return new AppError(
      'AI_PROVIDER_ERROR',
      502,
      'Saldo/kuota layanan AI tidak mencukupi saat ini. Silakan coba lagi nanti.',
    );
  }
  if (status === 404 || code === 'model_not_found') {
    return new AppError('AI_PROVIDER_ERROR', 502, ERROR_MESSAGES.AI_PROVIDER_ERROR);
  }
  if (status === 429 || code === 'rate_limited') {
    return new AppError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED);
  }
  return new AppError('AI_PROVIDER_ERROR', 502, ERROR_MESSAGES.AI_PROVIDER_ERROR);
}

async function requestCompletion(
  messages: ChatMessage[],
  schema: z.ZodType,
  schemaName: string,
  maxTokens: number,
): Promise<string> {
  const apiKey = process.env.ZROUTER_API_KEY;
  if (!apiKey) assertAiConfigured();

  const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  delete jsonSchema.$schema;

  const response = await fetch(`${ZROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages,
      max_tokens: maxTokens,
      temperature: 0.2,
      response_format: {
        type: 'json_schema',
        json_schema: { name: schemaName, strict: true, schema: jsonSchema },
      },
    }),
    signal: AbortSignal.timeout(LIMITS.aiTimeoutMs),
  });

  if (!response.ok) {
    let code = '';
    try {
      const body = (await response.json()) as { error?: { code?: string } };
      code = body.error?.code ?? '';
    } catch {
      // abaikan
    }
    throw mapProviderHttpError(response.status, code);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>;
  };
  const choice = payload.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    if (choice?.finish_reason === 'length') {
      throw new AppError('INVALID_RESPONSE', 502, ERROR_MESSAGES.INVALID_RESPONSE);
    }
    throw new AppError('AI_PROVIDER_ERROR', 502, ERROR_MESSAGES.AI_PROVIDER_ERROR);
  }
  return content;
}

/**
 * Memanggil SubQ Savant 1.5 melalui zrouter dengan structured JSON + validasi Zod.
 * Satu retry otomatis bila JSON/schema tidak valid (tanpa log teks pengguna).
 */
export async function structuredChat<T>(params: {
  messages: ChatMessage[];
  schema: z.ZodType<T>;
  schemaName: string;
  maxTokens: number;
}): Promise<T> {
  assertAiConfigured();

  for (let attempt = 0; attempt < 2; attempt++) {
    const content = await requestCompletion(
      params.messages,
      params.schema,
      params.schemaName,
      params.maxTokens,
    );
    const raw = extractJsonObject(content);
    if (raw !== null) {
      const parsed = params.schema.safeParse(raw);
      if (parsed.success) return parsed.data;
    }
    if (attempt === 0) {
      params.messages = [
        ...params.messages,
        {
          role: 'assistant',
          content: content.slice(0, 1200),
        },
        {
          role: 'user',
          content:
            'Respons sebelumnya bukan JSON yang sesuai skema. Keluarkan HANYA satu objek JSON valid sesuai skema, tanpa komentar, tanpa markdown, dan tanpa teks tambahan.',
        },
      ];
    }
  }

  throw new AppError('INVALID_RESPONSE', 502, ERROR_MESSAGES.INVALID_RESPONSE);
}
