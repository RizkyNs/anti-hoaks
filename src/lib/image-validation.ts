import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  type AllowedImageType,
} from './contracts';

export type ImageValidationResult =
  | { ok: true; contentType: AllowedImageType; extension: 'jpg' | 'png' | 'webp' }
  | { ok: false; error: string };

export function detectImageSignature(bytes: Uint8Array): AllowedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function extensionForType(type: AllowedImageType): 'jpg' | 'png' | 'webp' {
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  return 'jpg';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateImageMetadata(
  file: Pick<File, 'type' | 'size'>,
): ImageValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as AllowedImageType)) {
    return {
      ok: false,
      error: 'Format tidak didukung. Gunakan JPG, JPEG, PNG, atau WebP.',
    };
  }
  if (file.size === 0) {
    return { ok: false, error: 'File gambar kosong. Pilih gambar lain.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `Ukuran gambar melebihi 5 MB (${formatBytes(file.size)}). Kompres gambar terlebih dahulu.`,
    };
  }
  return {
    ok: true,
    contentType: file.type as AllowedImageType,
    extension: extensionForType(file.type as AllowedImageType),
  };
}

export async function validateImageFile(file: File): Promise<ImageValidationResult> {
  const metadata = validateImageMetadata(file);
  if (!metadata.ok) return metadata;

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const signature = detectImageSignature(header);
  if (signature !== metadata.contentType) {
    return {
      ok: false,
      error: 'Isi file tidak sesuai dengan format gambar yang dinyatakan (MIME palsu).',
    };
  }
  return metadata;
}
