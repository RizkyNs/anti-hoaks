import { LIMITS } from '@/lib/config';
import type { CheckRequest, StreamEvent } from '@/lib/contracts';
import { AppError, ERROR_MESSAGES, normalizeError } from '@/lib/errors';
import { assertAiConfigured } from '@/lib/ai/provider';
import { extractClaimsAndQueries } from '@/lib/ai/claim-extraction';
import { buildFactCheckResult, evaluateEvidence } from '@/lib/ai/evaluate';
import { deletePrivateImage, readPrivateImage } from '@/lib/blob/storage';
import { sanitizeUntrustedText } from '@/lib/security';
import { runWebSearches } from '@/lib/search/provider';

/**
 * Orkestrasi pemeriksaan yang memancarkan tahapan nyata (bukan animasi palsu).
 * Gambar privat dihapus segera di `finally` setelah analisis selesai atau gagal.
 */
export async function* runFactCheck(
  request: CheckRequest,
): AsyncGenerator<StreamEvent> {
  let cleanupPath: string | null = null;
  let image: Awaited<ReturnType<typeof readPrivateImage>> = null;

  try {
    yield {
      type: 'stage',
      stage: 'understanding',
      message: 'Memahami informasi dan mengidentifikasi klaim',
    };

    assertAiConfigured();

    if (request.image) {
      image = await readPrivateImage(
        request.image.checkId,
        request.image.pathname,
        request.image.token,
      );
      if (!image) {
        throw new AppError(
          'IMAGE_ERROR',
          400,
          'Gambar tidak ditemukan atau sudah kedaluwarsa. Unggah ulang gambar.',
        );
      }
      // Hapus hanya setelah otorisasi HMAC & pathname lolos.
      cleanupPath = request.image.pathname;
    }

    const extraction = await extractClaimsAndQueries({
      text: request.text,
      image: image ?? undefined,
    });

    const queries =
      extraction.search_queries.length > 0
        ? extraction.search_queries
        : [sanitizeUntrustedText(extraction.claim, 160)];
    if (queries[0].length < 3) {
      throw new AppError('INVALID_RESPONSE', 502, ERROR_MESSAGES.INVALID_RESPONSE);
    }

    yield {
      type: 'stage',
      stage: 'searching',
      message: 'Mencari referensi di web',
    };
    const search = await runWebSearches(queries.slice(0, LIMITS.maxQueries));

    yield {
      type: 'stage',
      stage: 'comparing',
      message: 'Membandingkan bukti antar-sumber',
    };
    const assessment = await evaluateEvidence(
      extraction,
      search.evidence,
      Boolean(image),
    );

    yield {
      type: 'stage',
      stage: 'preparing',
      message: 'Menyiapkan hasil pemeriksaan',
    };
    const result = buildFactCheckResult({
      assessment,
      extraction,
      evidence: search.evidence,
      queries: search.queries,
      hasImage: Boolean(image),
    });

    yield { type: 'result', data: result };
  } catch (error) {
    const appError = normalizeError(error);
    yield {
      type: 'error',
      code: appError.code,
      message: appError.message,
    };
  } finally {
    if (cleanupPath) {
      await deletePrivateImage(cleanupPath);
    }
  }
}
