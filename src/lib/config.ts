// Server-side hanya: modul ini membaca kredensial runtime dan tidak boleh diimpor ke komponen client.

export const AI_MODEL = process.env.ZROUTER_MODEL || 'subq-savant-1.5';
export const ZROUTER_BASE_URL = (
  process.env.ZROUTER_BASE_URL || 'https://api.zrouter.dev/v1'
).replace(/\/+$/, '');
export const PARALLEL_MCP_URL =
  process.env.PARALLEL_MCP_URL || 'https://search.parallel.ai/mcp';
export const PARALLEL_MODEL_NAME =
  process.env.PARALLEL_MODEL_NAME || AI_MODEL;

export const LIMITS = {
  maxTextLength: 8000,
  maxImageBytes: 5 * 1024 * 1024,
  maxQueries: 3,
  maxSearchResults: 3,
  maxEvidenceItems: 10,
  extractionMaxTokens: 2048,
  evaluationMaxTokens: 4096,
  aiTimeoutMs: 45000,
  searchTimeoutMs: 20000,
  uploadValidSeconds: 5 * 60,
} as const;

export function hasZrouterCredential(): boolean {
  return Boolean(process.env.ZROUTER_API_KEY);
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
