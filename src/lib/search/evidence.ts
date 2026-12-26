import { LIMITS } from '@/lib/config';
import { extractDomain, isValidPublicHttpsUrl, sanitizeUntrustedText } from '@/lib/security';

export interface EvidenceItem {
  id: number;
  query: string;
  title: string;
  url: string;
  publisher: string | null;
  domain: string;
  published_at: string | null;
  snippet: string;
}

interface RawExaResult {
  title?: unknown;
  url?: unknown;
  author?: unknown;
  publishedDate?: unknown;
  text?: unknown;
  summary?: unknown;
  highlights?: unknown;
}

function asString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return sanitizeUntrustedText(value, maxLength);
}

function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  const date = new Date(trimmed.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function publisherFromDomain(domain: string): string | null {
  const parts = domain.split('.');
  if (parts.length < 2) return null;
  const label = parts[parts.length - 2];
  if (!label || label.length < 2) return null;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function unwrapToolOutput(output: unknown): RawExaResult[] {
  if (!output || typeof output !== 'object') return [];
  const direct = output as Record<string, unknown>;
  if (Array.isArray(direct.results)) return direct.results as RawExaResult[];
  if (direct.value && typeof direct.value === 'object') {
    const value = direct.value as Record<string, unknown>;
    if (Array.isArray(value.results)) return value.results as RawExaResult[];
  }
  if (direct.output && typeof direct.output === 'object') {
    return unwrapToolOutput(direct.output);
  }
  return [];
}

/**
 * Satu-satunya sumber URL yang dipercaya adalah hasil tool pencarian AI Gateway.
 * Output teks bebas dari model tidak pernah dijadikan sumber.
 */
export function extractEvidenceFromToolResults(
  toolResults: readonly unknown[],
  allowedQueries: readonly string[],
): EvidenceItem[] {
  const seen = new Set<string>();
  const evidence: EvidenceItem[] = [];

  for (const result of toolResults) {
    if (!result || typeof result !== 'object') continue;
    const item = result as Record<string, unknown>;
    const input = item.input as Record<string, unknown> | undefined;
    const query =
      typeof input?.query === 'string'
        ? asString(input.query, 160)
        : allowedQueries[0] ?? '';

    for (const raw of unwrapToolOutput(item.output)) {
      if (!raw || typeof raw !== 'object') continue;
      const url = typeof raw.url === 'string' ? raw.url.trim() : '';
      if (!isValidPublicHttpsUrl(url)) continue;
      const normalizedUrl = url.replace(/#.*$/, '');
      if (seen.has(normalizedUrl)) continue;
      seen.add(normalizedUrl);

      const domain = extractDomain(normalizedUrl);
      const title = asString(raw.title, 300) || domain;
      const author = asString(raw.author, 100);
      const publisher =
        author && !author.startsWith('http') ? author : publisherFromDomain(domain);

      const highlights = Array.isArray(raw.highlights)
        ? raw.highlights
            .filter((entry): entry is string => typeof entry === 'string')
            .map((entry) => asString(entry, 400))
            .filter(Boolean)
            .join(' • ')
        : '';
      const snippet = (
        highlights ||
        asString(raw.text, 1400) ||
        asString(raw.summary, 800)
      ).slice(0, 1400);

      evidence.push({
        id: evidence.length + 1,
        query,
        title,
        url: normalizedUrl,
        publisher,
        domain,
        published_at: normalizeDate(raw.publishedDate),
        snippet,
      });
      if (evidence.length >= LIMITS.maxEvidenceItems) return evidence;
    }
  }

  return evidence;
}
