// Server-side hanya: modul ini membaca kredensial runtime dan tidak boleh diimpor ke komponen client.

export const AI_MODEL = 'tencent/hy4.1-flash';

export const LIMITS = {
  maxTextLength: 8000,
  maxImageBytes: 5 * 1024 * 1024,
  maxQueries: 3,
  maxSearchResults: 3,
  maxEvidenceItems: 10,
  maxOutputTokens: 1400,
  aiTimeoutMs: 45000,
  searchTimeoutMs: 20000,
  uploadValidSeconds: 5 * 60,
} as const;

export function hasAiGatewayCredential(): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY ||
      (process.env.VERCEL_OIDC_TOKEN && process.env.VERCEL_OIDC_TOKEN.length > 0),
  );
}

export function hasBlobCredential(): boolean {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
      (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN),
  );
}

export function hasRateLimitCredential(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}
