import { describe, expect, it } from 'vitest';
import { extractEvidenceFromSearchResults } from '@/lib/search/evidence';
import { MAX_SOURCES } from '@/lib/contracts';

describe('Pengumpulan bukti dari Parallel Search', () => {
  it('mengambil hanya URL HTTPS valid, menduplikasi, dan memetakan tanggal + excerpt', () => {
    const results = [
      {
        title: 'Pengumuman Resmi',
        url: 'https://www.kemenkeu.go.id/berita/beasiswa',
        publish_date: '2026-11-10',
        excerpts: ['Tidak ada penghapusan beasiswa'],
      },
      {
        title: 'Duplikat',
        url: 'https://www.kemenkeu.go.id/berita/beasiswa#bagian',
        excerpts: ['sama'],
      },
      {
        title: 'URL berbahaya',
        url: 'http://127.0.0.1:8080/admin',
        excerpts: ['jangan dipakai'],
      },
      {
        title: 'Tanggal tidak valid',
        url: 'https://example.com/x',
        publish_date: 'kapan saja',
        excerpts: ['cuplikan'],
      },
    ];

    const evidence = extractEvidenceFromSearchResults(results, ['beasiswa 2027']);
    expect(evidence).toHaveLength(2);
    expect(evidence[0].url).toBe('https://www.kemenkeu.go.id/berita/beasiswa');
    expect(evidence[0].domain).toBe('kemenkeu.go.id');
    expect(evidence[0].published_at).toBe('2026-11-10');
    expect(evidence[0].snippet).toContain('Tidak ada penghapusan');
    expect(evidence[1].published_at).toBeNull();
  });

  it('membatasi maksimal 10 sumber', () => {
    const results = Array.from({ length: 15 }, (_, index) => ({
      title: `Sumber ${index}`,
      url: `https://example${index}.com/artikel`,
      excerpts: [`Konten ${index}`],
    }));
    const evidence = extractEvidenceFromSearchResults(results, ['q']);
    expect(evidence).toHaveLength(MAX_SOURCES);
    expect(evidence.map((item) => item.id)).toEqual(
      Array.from({ length: MAX_SOURCES }, (_, index) => index + 1),
    );
  });

  it('mengembalikan array kosong untuk hasil kosong', () => {
    expect(extractEvidenceFromSearchResults([], ['q'])).toEqual([]);
  });
});
