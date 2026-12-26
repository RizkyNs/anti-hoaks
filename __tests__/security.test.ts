import { describe, expect, it } from 'vitest';
import {
  extractDomain,
  isValidCheckPathname,
  isValidPublicHttpsUrl,
  sanitizeUntrustedText,
  signUploadBinding,
  verifyUploadBinding,
} from '@/lib/security';

describe('URL & sanitasi', () => {
  it('hanya menerima HTTPS publik', () => {
    expect(isValidPublicHttpsUrl('https://www.kemenkeu.go.id/siaran')).toBe(true);
    expect(isValidPublicHttpsUrl('http://example.com')).toBe(false);
    expect(isValidPublicHttpsUrl('https://localhost/x')).toBe(false);
    expect(isValidPublicHttpsUrl('https://127.0.0.1/x')).toBe(false);
    expect(isValidPublicHttpsUrl('https://10.0.0.5/x')).toBe(false);
    expect(isValidPublicHttpsUrl('https://192.168.1.1/x')).toBe(false);
    expect(isValidPublicHttpsUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isValidPublicHttpsUrl('https://user:pass@example.com')).toBe(false);
    expect(isValidPublicHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isValidPublicHttpsUrl('https://example.com:8443')).toBe(false);
  });

  it('mengekstrak domain dan membersihkan karakter kontrol', () => {
    expect(extractDomain('https://www.reuters.com/world/x')).toBe('reuters.com');
    expect(sanitizeUntrustedText('Halo\u0000 dunia\r\nbaris', 100)).toBe(
      'Halo dunia\nbaris',
    );
    expect(sanitizeUntrustedText('abcdef', 3)).toBe('abc');
  });
});

describe('Binding upload HMAC', () => {
  const checkId = '11111111-1111-4111-8111-111111111111';
  const pathname = `checks/${checkId}.png`;

  it('menandatangani dan memverifikasi token yang valid', () => {
    process.env.UPLOAD_SIGNING_SECRET = 'rahasia-pengujian-yang-panjang';
    const expiresAt = Date.now() + 60_000;
    const token = signUploadBinding(checkId, pathname, expiresAt);
    expect(verifyUploadBinding(checkId, pathname, token)).toBe(true);
    expect(verifyUploadBinding(checkId, 'checks/lain.png', token)).toBe(false);
  });

  it('menolak token kedaluwarsa atau rusak', () => {
    process.env.UPLOAD_SIGNING_SECRET = 'rahasia-pengujian-yang-panjang';
    const expired = signUploadBinding(checkId, pathname, Date.now() - 1000);
    expect(verifyUploadBinding(checkId, pathname, expired)).toBe(false);
    expect(verifyUploadBinding(checkId, pathname, 'tidak-valid')).toBe(false);
  });

  it('membatasi pathname ke prefix checks/<uuid>.<ext>', () => {
    expect(isValidCheckPathname(pathname)).toBe(true);
    expect(isValidCheckPathname('publik/foto.png')).toBe(false);
    expect(isValidCheckPathname('checks/../rahasia.png')).toBe(false);
  });
});
