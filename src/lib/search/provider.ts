import { generateText, stepCountIs } from 'ai';
import { AI_MODEL, LIMITS } from '@/lib/config';
import { AppError, ERROR_MESSAGES } from '@/lib/errors';
import { sanitizeUntrustedText } from '@/lib/security';
import { aiGateway } from '@/lib/ai/provider';
import { extractEvidenceFromToolResults, type EvidenceItem } from './evidence';

export interface SearchOutcome {
  queries: string[];
  evidence: EvidenceItem[];
  searchCalls: number;
}

async function runSingleQuery(
  query: string,
): Promise<{ toolResults: unknown[]; succeeded: boolean }> {
  const result = await generateText({
    model: aiGateway(AI_MODEL),
    abortSignal: AbortSignal.timeout(LIMITS.searchTimeoutMs),
    maxOutputTokens: 80,
    stopWhen: stepCountIs(2),
    system:
      'Kamu adalah asisten pencarian untuk pemeriksaan fakta. Gunakan tepat satu panggilan tool exa_search dengan query yang diberikan pengguna, lalu jawab "Selesai." Jangan menjawab fakta dari ingatan sendiri.',
    prompt: `Jalankan pencarian web untuk query berikut: ${sanitizeUntrustedText(query, 160)}`,
    tools: {
      exa_search: aiGateway.tools.exaSearch({
        type: 'fast',
        numResults: LIMITS.maxSearchResults,
        userLocation: 'ID',
        contents: { highlights: { maxCharacters: 1200 } },
      }),
    },
  });

  const toolResults = result.steps.flatMap((step) => [...step.toolResults]);
  return { toolResults, succeeded: toolResults.length > 0 };
}

/**
 * Menjalankan maksimal 3 query melalui Exa Search di Vercel AI Gateway.
 * Hanya hasil tool yang dikumpulkan sebagai bukti.
 */
export async function runWebSearches(queries: readonly string[]): Promise<SearchOutcome> {
  const approvedQueries = queries
    .map((query) => sanitizeUntrustedText(query, 160))
    .filter((query) => query.length >= 3)
    .slice(0, LIMITS.maxQueries);

  if (approvedQueries.length === 0) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const attempts = await Promise.allSettled(
    approvedQueries.map((query) => runSingleQuery(query)),
  );

  const toolResults: unknown[] = [];
  let succeededCalls = 0;
  for (const attempt of attempts) {
    if (attempt.status === 'fulfilled' && attempt.value.succeeded) {
      succeededCalls += 1;
      toolResults.push(...attempt.value.toolResults);
    }
  }

  if (succeededCalls === 0) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  const evidence = extractEvidenceFromToolResults(toolResults, approvedQueries);
  if (evidence.length === 0) {
    throw new AppError('SEARCH_FAILED', 502, ERROR_MESSAGES.SEARCH_FAILED);
  }

  return {
    queries: approvedQueries,
    evidence,
    searchCalls: succeededCalls,
  };
}
