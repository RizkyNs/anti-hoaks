import { NextResponse } from 'next/server';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'SERVICE_NOT_CONFIGURED'
  | 'AI_PROVIDER_ERROR'
  | 'SEARCH_FAILED'
  | 'INVALID_RESPONSE'
  | 'IMAGE_ERROR'
  | 'TIMEOUT'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const ERROR_MESSAGES = {
  VALIDATION_ERROR: 'Input tidak valid. Periksa kembali teks atau gambar yang dikirim.',
  RATE_LIMITED: 'Terlalu banyak permintaan. Tunggu beberapa saat lalu coba lagi.',
  SERVICE_NOT_CONFIGURED:
    'Layanan AI atau penyimpanan belum dikonfigurasi pada deployment ini.',
  AI_PROVIDER_ERROR:
    'Layanan AI sedang tidak dapat diakses. Silakan coba beberapa saat lagi.',
  SEARCH_FAILED:
    'Pencarian web gagal dilakukan. Kami tidak menampilkan kesimpulan tanpa bukti aktual.',
  INVALID_RESPONSE:
    'Hasil analisis tidak memenuhi format yang diharapkan. Silakan coba lagi.',
  IMAGE_ERROR: 'Gambar tidak valid atau gagal diproses.',
  TIMEOUT: 'Waktu pemrosesan habis. Coba dengan input yang lebih singkat.',
  INTERNAL_ERROR: 'Terjadi kesalahan pada server. Silakan coba lagi.',
} as const;

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof DOMException && error.name === 'AbortError') {
    return new AppError('TIMEOUT', 504, ERROR_MESSAGES.TIMEOUT);
  }

  const message = error instanceof Error ? error.message : '';
  const lower = message.toLowerCase();

  if (
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('deadline')
  ) {
    return new AppError('TIMEOUT', 504, ERROR_MESSAGES.TIMEOUT);
  }
  if (
    lower.includes('zrouter_api_key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('missing credential')
  ) {
    return new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      ERROR_MESSAGES.SERVICE_NOT_CONFIGURED,
    );
  }
  if (lower.includes('insufficient_balance') || lower.includes('model_not_found')) {
    return new AppError(
      'AI_PROVIDER_ERROR',
      502,
      ERROR_MESSAGES.AI_PROVIDER_ERROR,
    );
  }
  if (
    lower.includes('parallel') ||
    lower.includes('mcp') ||
    lower.includes('web_search')
  ) {
    return new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  return new AppError('INTERNAL_ERROR', 500, ERROR_MESSAGES.INTERNAL_ERROR);
}

export function toErrorResponse(error: unknown): NextResponse {
  const appError = normalizeError(error);
  return NextResponse.json(
    { status: 'error', code: appError.code, message: appError.message },
    { status: appError.status },
  );
}
