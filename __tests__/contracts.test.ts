import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
  checkRequestSchema,
  factCheckResultSchema,
  uploadAuthorizationSchema,
  uploadRequestSchema,
} from '@/lib/contracts';

describe('Zod contracts', () => {
  it('menerima teks saja, gambar saja, atau keduanya', () => {
    expect(checkRequestSchema.safeParse({ text: 'Benarkah X?' }).success).toBe(true);
    expect(
      checkRequestSchema.safeParse({
        image: {
          checkId: '11111111-1111-4111-8111-111111111111',
          pathname: 'checks/11111111-1111-4111-8111-111111111111.png',
          token: '1234567890abcdef1234567890abcdef',
        },
      }).success,
    ).toBe(true);
    expect(checkRequestSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(checkRequestSchema.safeParse({}).success).toBe(false);
  });

  it('menolak teks melebihi batas', () => {
    expect(
      checkRequestSchema.safeParse({ text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }).success,
    ).toBe(false);
  });

  it('memvalidasi metadata upload', () => {
    expect(
      uploadRequestSchema.safeParse({ contentType: 'image/png', size: 1024 }).success,
    ).toBe(true);
    expect(
      uploadRequestSchema.safeParse({ contentType: 'image/gif', size: 1024 }).success,
    ).toBe(false);
    expect(
      uploadRequestSchema.safeParse({
        contentType: 'image/png',
        size: MAX_IMAGE_BYTES + 1,
      }).success,
    ).toBe(false);
  });

  it('memvalidasi autorisasi upload', () => {
    expect(
      uploadAuthorizationSchema.safeParse({
        checkId: '11111111-1111-4111-8111-111111111111',
        pathname: 'checks/11111111-1111-4111-8111-111111111111.png',
        uploadUrl: 'https://example.private.blob.vercel-storage.com/x',
        token: '123.abc',
        expiresAt: Date.now(),
      }).success,
    ).toBe(true);
  });

  it('memvalidasi kelima enum verdict pada hasil akhir', () => {
    const base = {
      status: 'success' as const,
      claim: 'Klaim',
      verdict_label: 'BENAR',
      confidence: 'tinggi' as const,
      confidence_reason: 'Beberapa sumber resmi sepakat',
      checked_at: new Date().toISOString(),
      summary: 'Ringkasan',
      analysis: 'Analisis',
      supporting_evidence: [],
      contradicting_evidence: [],
      image_analysis: null,
      sources: [],
      limitations: [],
      search_summary: { queries: ['q'], results_count: 0 },
    };
    for (const verdict of [
      'benar',
      'salah',
      'sebagian_benar',
      'menyesatkan',
      'belum_terverifikasi',
    ] as const) {
      expect(factCheckResultSchema.safeParse({ ...base, verdict }).success).toBe(true);
    }
    expect(factCheckResultSchema.safeParse({ ...base, verdict: 'maybe' }).success).toBe(
      false,
    );
  });
});
