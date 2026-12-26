import { describe, expect, it } from 'vitest';
import { extractEvidenceFromToolResults } from '@/lib/search/evidence';
import { MAX_SOURCES } from '@/lib/contracts';

describe('Pengumpulan bukti dari hasil pencarian', () => {
  it('mengambil hanya URL HTTPS valid, menduplikasi, dan membatasi jumlah', () => {
    const toolResults = [
      {
        type: 'tool-result',
        input: { query: 'beasiswa 2027' },
        output: {
          type: 'json',
          value: {
            results: [
              {
                title: 'Pengumuman Resmi',
                url: 'https://www.kemenkeu.go.id/berita/beasiswa',
                author: 'Kemenkeu',
                publishedDate: '2026-11-10T00:00:00Z',
                highlights: ['Tidak ada penghapusan beasiswa'],
              },
              {
                title: 'Duplikat',
                url: 'https://www.kemenkeu.go.id/berita/beasiswa#bagian',
                text: 'sama',
              },
              {
                title: 'URL berbahaya',
                url: 'http://127.0.0.1:8080/admin',
                text: 'jangan dipakai',
              },
            ],
          },
        },
      },
    ];

    const evidence = extractEvidenceFromToolResults(toolResults, ['beasiswa 2027']);
    expect(evidence).toHaveLength(1);
    expect(evidence[0].url).toBe('https://www.kemenkeu.go.id/berita/beasiswa');
    expect(evidence[0].domain).toBe('kemenkeu.go.id');
    expect(evidence[0].published_at).toBe('2026-11-10');
    expect(evidence[0].snippet).toContain('Tidak ada penghapusan');
  });

  it('membatasi maksimal 10 sumber', () => {
    const results = Array.from({ length: 15 }, (_, index) => ({
      title: `Sumber ${index}`,
      url: `https://example${index}.com/artikel`,
      text: `Konten ${index}`,
    }));
    const evidence = extractEvidenceFromToolResults(
      [{ output: { value: { results } } }],
      ['q'],
    );
    expect(evidence).toHaveLength(MAX_SOURCES);
    expect(evidence.map((item) => item.id)).toEqual(
      Array.from({ length: MAX_SOURCES }, (_, index) => index + 1),
    );
  });

  it('mengabaikan error dari tool dan mengembalikan array kosong', () => {
    const evidence = extractEvidenceFromToolResults(
      [{ output: { value: { error: 'rate_limit', message: 'limited' } } }],
      ['q'],
    );
    expect(evidence).toEqual([]);
  });
});
