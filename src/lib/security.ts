import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { MAX_TEXT_LENGTH } from './contracts';
import { AppError } from './errors';

const PRIVATE_IPV4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

/**
 * Validasi URL referensi agar hanya tautan HTTPS publik yang dapat ditampilkan.
 * Tidak ada permintaan server-side ke URL ini; ini lapisan pertahanan SSRF/link berbahaya.
 */
export function isValidPublicHttpsUrl(value: string): boolean {
  if (value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.')) return false;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return false;
  }
  if (host.startsWith('[') || host.endsWith(']')) return false; // IPv6 literal
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    if (PRIVATE_IPV4.some((pattern) => pattern.test(host))) return false;
    const [a, b, c, d] = host.split('.').map(Number);
    if (a >= 224) return false; // multicast / reserved
    if (a === 192 && b === 0 && c === 0 && d === 0) return false;
  }
  return true;
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Ratakan input pengguna dan konten web ke batas aman sebelum memasuki prompt. */
export function sanitizeUntrustedText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .slice(0, maxLength)
    .trim();
}

export function sanitizeUserInput(value: string): string {
  return sanitizeUntrustedText(value, MAX_TEXT_LENGTH);
}

function getSigningSecret(): string {
  if (process.env.UPLOAD_SIGNING_SECRET && process.env.UPLOAD_SIGNING_SECRET.length >= 16) {
    return process.env.UPLOAD_SIGNING_SECRET;
  }
  const material = [
    process.env.BLOB_READ_WRITE_TOKEN,
    process.env.AI_GATEWAY_API_KEY,
    process.env.BLOB_STORE_ID,
    process.env.UPSTASH_REDIS_REST_TOKEN,
  ]
    .filter((item): item is string => Boolean(item))
    .join('|');
  if (!material) {
    throw new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      'Layanan penyimpanan belum dikonfigurasi.',
    );
  }
  return createHash('sha256').update(`antihoaks-upload:${material}`).digest('hex');
}

export function signUploadBinding(
  checkId: string,
  pathname: string,
  expiresAt: number,
): string {
  const payload = `${checkId}:${pathname}:${expiresAt}`;
  const signature = createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `${expiresAt}.${signature}`;
}

export function verifyUploadBinding(
  checkId: string,
  pathname: string,
  token: string,
): boolean {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const expiresAt = Number(match[1]);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = createHmac('sha256', getSigningSecret())
    .update(`${checkId}:${pathname}:${expiresAt}`)
    .digest('hex');
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(match[2], 'hex'));
}

/** Batas pathname ketat untuk mencegah akses lintas prefix/akun. */
export function isValidCheckPathname(pathname: string): boolean {
  return /^checks\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(pathname);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (
    request.headers.get('x-real-ip')?.trim().slice(0, 64) || 'unknown'
  );
}
