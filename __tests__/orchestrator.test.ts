import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  assertAiConfigured: vi.fn(),
  extractClaimsAndQueries: vi.fn(),
  runWebSearches: vi.fn(),
  evaluateEvidence: vi.fn(),
  readPrivateImage: vi.fn(),
  deletePrivateImage: vi.fn(),
}));

vi.mock('@/lib/ai/provider', () => ({
  assertAiConfigured: mocks.assertAiConfigured,
}));
vi.mock('@/lib/ai/claim-extraction', () => ({
  extractClaimsAndQueries: mocks.extractClaimsAndQueries,
}));
vi.mock('@/lib/search/provider', () => ({
  runWebSearches: mocks.runWebSearches,
}));
vi.mock('@/lib/ai/evaluate', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/evaluate')>(
    '@/lib/ai/evaluate',
  );
  return { ...actual, evaluateEvidence: mocks.evaluateEvidence };
});
vi.mock('@/lib/blob/storage', () => ({
  readPrivateImage: mocks.readPrivateImage,
  deletePrivateImage: mocks.deletePrivateImage,
}));

import { runFactCheck } from '@/lib/fact-check/orchestrator';
import { buildFactCheckResult } from '@/lib/ai/evaluate';
import type { ClaimExtraction } from '@/lib/ai/claim-extraction';
import type { EvidenceItem } from '@/lib/search/evidence';

const extraction: ClaimExtraction = {
  claim: 'Klaim uji',
  claims: ['Klaim uji'],
  category: 'factual',
  verifiable: true,
  search_queries: ['klaim uji'],
  image_analysis: null,
};
const evidence: EvidenceItem[] = [
  {
    id: 1,
    query: 'klaim uji',
    title: 'Sumber Uji',
    url: 'https://example.go.id/uji',
    publisher: 'Pemerintah',
    domain: 'example.go.id',
    published_at: '2026-01-01',
    snippet: 'Bukti resmi',
  },
];
const assessment = {
  claim: 'Klaim uji',
  verdict: 'benar' as const,
  confidence: 'tinggi' as const,
  confidence_reason: 'Sumber resmi mendukung',
  summary: 'Benar',
  analysis: 'Analisis berdasarkan sumber resmi',
  supporting_evidence: ['Bukti resmi'],
  contradicting_evidence: [],
  source_ids: [1],
  source_relevance: [{ source_id: 1, relevance: 'Sumber resmi' }],
  limitations: [],
};

async function collect(
  generator: AsyncGenerator<unknown>,
): Promise<Array<Record<string, unknown>>> {
  const events: Array<Record<string, unknown>> = [];
  for await (const event of generator) {
    events.push(event as Record<string, unknown>);
  }
  return events;
}

describe('Orkestrasi pemeriksaan', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.assertAiConfigured.mockImplementation(() => undefined);
    mocks.extractClaimsAndQueries.mockResolvedValue(extraction);
    mocks.runWebSearches.mockResolvedValue({
      queries: ['klaim uji'],
      evidence,
      searchCalls: 1,
    });
    mocks.evaluateEvidence.mockResolvedValue(assessment);
  });

  it('memancarkan tahapan nyata lalu hasil terstruktur', async () => {
    const events = await collect(runFactCheck({ text: 'Klaim uji' }));
    expect(events.map((event) => event.type)).toEqual([
      'stage',
      'stage',
      'stage',
      'stage',
      'result',
    ]);
    expect(events.filter((event) => event.type === 'stage').map((event) => event.stage)).toEqual([
      'understanding',
      'searching',
      'comparing',
      'preparing',
    ]);
    const result = events[4].data as { verdict: string; sources: unknown[] };
    expect(result.verdict).toBe('benar');
    expect(result.sources).toHaveLength(1);
    expect(mocks.deletePrivateImage).not.toHaveBeenCalled();
  });

  it('tidak mengarang hasil bila pencarian gagal', async () => {
    mocks.runWebSearches.mockRejectedValue(new Error('gateway search rate_limit'));
    const events = await collect(runFactCheck({ text: 'Klaim uji' }));
    const last = events.at(-1);
    expect(last?.type).toBe('error');
    expect(events.some((event) => event.type === 'result')).toBe(false);
  });

  it('menghapus gambar privat setelah analisis selesai maupun gagal', async () => {
    mocks.readPrivateImage.mockResolvedValue({
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      mediaType: 'image/png',
    });
    const image = {
      checkId: '11111111-1111-4111-8111-111111111111',
      pathname: 'checks/11111111-1111-4111-8111-111111111111.png',
      token: '123.abc',
    };
    await collect(runFactCheck({ text: '', image }));
    expect(mocks.readPrivateImage).toHaveBeenCalledOnce();
    expect(mocks.deletePrivateImage).toHaveBeenCalledWith(image.pathname);

    mocks.deletePrivateImage.mockClear();
    mocks.extractClaimsAndQueries.mockRejectedValue(new Error('AI gagal'));
    await collect(runFactCheck({ text: '', image }));
    expect(mocks.deletePrivateImage).toHaveBeenCalledWith(image.pathname);
  });

  it('buildFactCheckResult tetap memvalidasi sumber secara langsung', () => {
    expect(
      buildFactCheckResult({
        assessment,
        extraction,
        evidence,
        queries: ['klaim uji'],
        hasImage: false,
      }).sources[0].url,
    ).toBe('https://example.go.id/uji');
  });
});
