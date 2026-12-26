import { randomBytes } from 'node:crypto';
import { LIMITS, PARALLEL_MCP_URL, PARALLEL_MODEL_NAME } from '@/lib/config';
import { AppError, ERROR_MESSAGES } from '@/lib/errors';
import { sanitizeUntrustedText } from '@/lib/security';
import {
  extractEvidenceFromSearchResults,
  type EvidenceItem,
} from './evidence';

export interface SearchOutcome {
  queries: string[];
  evidence: EvidenceItem[];
  searchCalls: number;
}

const PROTOCOL_VERSION = '2024-11-05';

function parseMcpBody(text: string, contentType: string): unknown {
  if (contentType.includes('text/event-stream')) {
    const messages: unknown[] = [];
    for (const block of text.split('\n\n')) {
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')
        .trim();
      if (!data || data === '[DONE]') continue;
      try {
        messages.push(JSON.parse(data));
      } catch {
        // abaikan potongan non-JSON
      }
    }
    return messages.at(-1);
  }
  return JSON.parse(text);
}

async function mcpPost(
  body: Record<string, unknown>,
  sessionId: string | null,
  timeoutMs: number,
): Promise<{ payload: unknown; sessionId: string | null }> {
  const response = await fetch(PARALLEL_MCP_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(sessionId ? { 'mcp-session-id': sessionId } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const text = await response.text();
  if (!text.trim()) return { payload: null, sessionId: response.headers.get('mcp-session-id') };
  return {
    payload: parseMcpBody(text, response.headers.get('content-type') ?? ''),
    sessionId: response.headers.get('mcp-session-id') ?? sessionId,
  };
}

async function runParallelSearch(queries: readonly string[]): Promise<unknown[]> {
  const timeout = LIMITS.searchTimeoutMs;
  const init = await mcpPost(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'antihoaks', version: '1.0.0' },
      },
    },
    null,
    timeout,
  );
  const sessionId = init.sessionId;

  await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' }, sessionId, timeout);

  const call = await mcpPost(
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'web_search',
        arguments: {
          objective: `Verifikasi faktual: ${sanitizeUntrustedText(queries[0], 240)}`,
          search_queries: [...queries],
          session_id: randomBytes(16).toString('hex'),
          model_name: PARALLEL_MODEL_NAME,
        },
      },
    },
    sessionId,
    timeout,
  );

  const payload = call.payload as {
    error?: unknown;
    result?: { isError?: boolean; content?: Array<{ type?: string; text?: string }> };
  } | null;
  if (payload?.error || payload?.result?.isError) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const rawText = payload?.result?.content?.find(
    (item) => item.type === 'text' && typeof item.text === 'string',
  )?.text;
  if (!rawText) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const results = (parsed as { results?: unknown })?.results;
  if (!Array.isArray(results)) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }
  return results;
}

/**
 * Menjalankan maksimal 3 query melalui Parallel Search MCP (tanpa API key).
 * Hanya hasil tool yang dikumpulkan sebagai bukti; tidak ada URL dari teks model.
 */
export async function runWebSearches(queries: readonly string[]): Promise<SearchOutcome> {
  const approvedQueries = queries
    .map((query) => sanitizeUntrustedText(query, 160))
    .filter((query) => query.length >= 3)
    .slice(0, LIMITS.maxQueries);

  if (approvedQueries.length === 0) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  let results: unknown[];
  try {
    results = await runParallelSearch(approvedQueries);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const evidence = extractEvidenceFromSearchResults(results, approvedQueries);
  if (evidence.length === 0) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  return { queries: approvedQueries, evidence, searchCalls: 1 };
}
