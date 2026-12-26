import { randomUUID } from 'node:crypto';
import { del, get, issueSignedToken, presignUrl } from '@vercel/blob';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  type AllowedImageType,
  type UploadAuthorization,
  type UploadRequest,
} from '@/lib/contracts';
import { LIMITS, hasBlobCredential } from '@/lib/config';
import { AppError } from '@/lib/errors';
import { isValidCheckPathname, signUploadBinding, verifyUploadBinding } from '@/lib/security';
import {
  detectImageSignature,
  extensionForType,
} from '@/lib/image-validation';

export function assertBlobConfigured(): void {
  if (!hasBlobCredential()) {
    throw new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      'Penyimpanan gambar privat (Vercel Blob) belum dikonfigurasi. Fitur teks tetap tersedia.',
    );
  }
}

/** Menerbitkan URL PUT bertanda tangan untuk direct client upload ke Blob Private. */
export async function createUploadAuthorization(
  request: UploadRequest,
): Promise<UploadAuthorization> {
  assertBlobConfigured();

  const checkId = randomUUID();
  const pathname = `checks/${checkId}.${extensionForType(request.contentType)}`;
  const expiresAt = Date.now() + LIMITS.uploadValidSeconds * 1000;
  const token = signUploadBinding(checkId, pathname, expiresAt);

  try {
    const signedToken = await issueSignedToken({
      pathname,
      operations: ['put'],
      allowedContentTypes: [request.contentType],
      maximumSizeInBytes: request.size,
      validUntil: expiresAt,
    });

    const { presignedUrl } = await presignUrl(signedToken, {
      operation: 'put',
      pathname,
      access: 'private',
      allowedContentTypes: [request.contentType],
      maximumSizeInBytes: request.size,
      validUntil: expiresAt,
      ttlDays: 1,
      addRandomSuffix: false,
      allowOverwrite: false,
    });

    return { checkId, pathname, uploadUrl: presignedUrl, token, expiresAt };
  } catch {
    throw new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      'Gagal menyiapkan penyimpanan gambar privat. Periksa konfigurasi Vercel Blob.',
    );
  }
}

export interface PrivateImage {
  bytes: Uint8Array;
  mediaType: AllowedImageType;
}

/**
 * Memastikan referensi gambar berasal dari token upload yang kita terbitkan sendiri,
 * lalu mengambil isinya dari private store dan memverifikasi signature + ukuran.
 */
export async function readPrivateImage(
  checkId: string,
  pathname: string,
  token: string,
): Promise<PrivateImage | null> {
  assertBlobConfigured();
  if (!isValidCheckPathname(pathname)) {
    throw new AppError('IMAGE_ERROR', 400, 'Referensi gambar tidak valid.');
  }
  if (!checkId || !pathname.includes(checkId)) {
    throw new AppError('IMAGE_ERROR', 400, 'Referensi gambar tidak sesuai.');
  }
  if (!verifyUploadBinding(checkId, pathname, token)) {
    throw new AppError('IMAGE_ERROR', 400, 'Otorisasi gambar tidak valid atau kedaluwarsa.');
  }

  const result = await get(pathname, {
    access: 'private',
    abortSignal: AbortSignal.timeout(10_000),
  });
  if (!result) return null;

  const buffer = await new Response(result.stream).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new AppError('IMAGE_ERROR', 400, 'Ukuran gambar tidak valid.');
  }

  const declared = result.blob.contentType;
  if (!ALLOWED_IMAGE_TYPES.includes(declared as AllowedImageType)) {
    throw new AppError('IMAGE_ERROR', 400, 'Tipe gambar tidak didukung.');
  }
  if (detectImageSignature(bytes) !== declared) {
    throw new AppError('IMAGE_ERROR', 400, 'Isi gambar tidak sesuai dengan tipe berkas.');
  }

  return { bytes, mediaType: declared as AllowedImageType };
}

export async function deletePrivateImage(pathname: string): Promise<void> {
  if (!isValidCheckPathname(pathname)) return;
  try {
    await del(pathname);
  } catch {
    // TTL 1 hari pada Blob menjadi perlindungan bila penghapusan aktif gagal.
  }
}
