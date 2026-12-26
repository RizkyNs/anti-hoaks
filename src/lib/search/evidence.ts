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

interface RawParallelResult {
  title?: unknown;
  url?: unknown;
  publish_date?: unknown;
  excerpts?: unknown;
  text?: unknown;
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

/**
 * Satu-satunya sumber URL yang dipercaya adalah hasil tool Parallel Search MCP.
 * Output teks bebas dari model tidak pernah dijadikan sumber.
 */
export function extractEvidenceFromSearchResults(
  results: readonly unknown[],
  queries: readonly string[],
): EvidenceItem[] {
  const seen = new Set<string>();
  const evidence: EvidenceItem[] = [];

  for (const raw of results) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as RawParallelResult;
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!isValidPublicHttpsUrl(url)) continue;
    const normalizedUrl = url.replace(/#.*$/, '');
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const domain = extractDomain(normalizedUrl);
    const title = asString(item.title, 300) || domain;
    const excerpts = Array.isArray(item.excerpts)
      ? item.excerpts
          .filter((entry): entry is string => typeof entry === 'string')
          .map((entry) => asString(entry, 900))
          .filter(Boolean)
          .join(' • ')
      : '';
    const snippet = (excerpts || asString(item.text, 1400)).slice(0, 1400);

    evidence.push({
      id: evidence.length + 1,
      query: queries[Math.min(evidence.length, queries.length - 1)] ?? queries[0] ?? '',
      title,
      url: normalizedUrl,
      publisher: publisherFromDomain(domain),
      domain,
      published_at: normalizeDate(item.publish_date),
      snippet,
    });
    if (evidence.length >= LIMITS.maxEvidenceItems) return evidence;
  }

  return evidence;
}
