import { describe, expect, it } from 'vitest';
import {
  detectImageSignature,
  extensionForType,
  formatBytes,
  validateImageMetadata,
} from '@/lib/image-validation';
import { MAX_IMAGE_BYTES } from '@/lib/contracts';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const webp = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);

describe('Validasi gambar', () => {
  it('mendeteksi signature JPG, PNG, WebP', () => {
    expect(detectImageSignature(png)).toBe('image/png');
    expect(detectImageSignature(jpeg)).toBe('image/jpeg');
    expect(detectImageSignature(webp)).toBe('image/webp');
    expect(detectImageSignature(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it('memetakan ekstensi dan ukuran', () => {
    expect(extensionForType('image/jpeg')).toBe('jpg');
    expect(extensionForType('image/png')).toBe('png');
    expect(extensionForType('image/webp')).toBe('webp');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
  });

  it('menolak MIME tidak didukung, file kosong, dan >5 MB', () => {
    expect(validateImageMetadata({ type: 'image/gif', size: 100 }).ok).toBe(false);
    expect(validateImageMetadata({ type: 'image/png', size: 0 }).ok).toBe(false);
    expect(
      validateImageMetadata({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 }).ok,
    ).toBe(false);
    expect(validateImageMetadata({ type: 'image/png', size: 1000 }).ok).toBe(true);
  });
});
