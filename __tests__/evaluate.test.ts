import { describe, expect, it } from 'vitest';
import { buildFactCheckResult, type Assessment } from '@/lib/ai/evaluate';
import type { ClaimExtraction } from '@/lib/ai/claim-extraction';
import type { EvidenceItem } from '@/lib/search/evidence';

const extraction: ClaimExtraction = {
  claim: 'Benarkah pemerintah menghapus seluruh beasiswa pada 2027?',
  claims: ['Benarkah pemerintah menghapus seluruh beasiswa pada 2027?'],
  category: 'factual',
  verifiable: true,
  search_queries: ['beasiswa mahasiswa 2027 pemerintah'],
  image_analysis: null,
};

const evidence: EvidenceItem[] = [
  {
    id: 1,
    query: 'beasiswa mahasiswa 2027 pemerintah',
    title: 'Klarifikasi Beasiswa',
    url: 'https://kemdikbud.go.id/klarifikasi-beasiswa',
    publisher: 'Kemdikbud',
    domain: 'kemdikbud.go.id',
    published_at: '2026-10-01',
    snippet: 'Program beasiswa tetap berjalan.',
  },
];

const assessment: Assessment = {
  claim: extraction.claim,
  verdict: 'salah',
  confidence: 'tinggi',
  confidence_reason: 'Sumber resmi kementerian membantah klaim tersebut.',
  summary: 'Klaim tidak benar.',
  analysis: 'Kementerian menyatakan beasiswa tidak dihapus.',
  supporting_evidence: [],
  contradicting_evidence: ['Kementerian menyatakan program tetap berjalan.'],
  source_ids: [1, 99],
  source_relevance: [{ source_id: 1, relevance: 'Sumber resmi pembantah klaim.' }],
  limitations: [],
};

describe('buildFactCheckResult', () => {
  it('hanya memasukkan sumber valid dari evidence bundle', () => {
    const result = buildFactCheckResult({
      assessment,
      extraction,
      evidence,
      queries: extraction.search_queries,
      hasImage: false,
    });
    expect(result.verdict).toBe('salah');
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].url).toBe('https://kemdikbud.go.id/klarifikasi-beasiswa');
    expect(result.sources[0].relevance).toBe('Sumber resmi pembantah klaim.');
    expect(result.image_analysis).toBeNull();
  });

  it('memaksa belum_terverifikasi bila semua source_id mengarang', () => {
    const result = buildFactCheckResult({
      assessment: { ...assessment, source_ids: [99, 100] },
      extraction,
      evidence,
      queries: extraction.search_queries,
      hasImage: false,
    });
    expect(result.verdict).toBe('belum_terverifikasi');
    expect(result.sources).toEqual([]);
    expect(result.limitations.join(' ').toLowerCase()).toContain('tidak ada sumber');
  });

  it('memaksa belum_terverifikasi untuk input non-faktual', () => {
    const result = buildFactCheckResult({
      assessment,
      extraction: { ...extraction, verifiable: false, category: 'opinion' },
      evidence,
      queries: extraction.search_queries,
      hasImage: false,
    });
    expect(result.verdict).toBe('belum_terverifikasi');
    expect(result.limitations.join(' ')).toContain('bukan klaim faktual');
  });

  it('menyertakan analisis gambar hanya bila ada gambar', () => {
    const withImage: ClaimExtraction = {
      ...extraction,
      image_analysis: {
        detected_text: 'BEASISWA DIHAPUS 2027',
        visual_context: 'Poster media sosial',
        limitations: 'Teks kecil agak buram',
      },
    };
    const result = buildFactCheckResult({
      assessment,
      extraction: withImage,
      evidence,
      queries: extraction.search_queries,
      hasImage: true,
    });
    expect(result.image_analysis?.detected_text).toBe('BEASISWA DIHAPUS 2027');
    expect(result.limitations.join(' ')).toContain('Teks kecil agak buram');
  });
});
