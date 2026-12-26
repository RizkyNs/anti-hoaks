import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(),
  createUploadAuthorization: vi.fn(),
  runFactCheck: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({
  enforceRateLimit: mocks.enforceRateLimit,
  getRateLimitMode: () => 'memory-dev',
}));
vi.mock('@/lib/blob/storage', () => ({
  createUploadAuthorization: mocks.createUploadAuthorization,
  assertBlobConfigured: vi.fn(),
}));
vi.mock('@/lib/fact-check/orchestrator', () => ({
  runFactCheck: mocks.runFactCheck,
}));

import { GET as health } from '@/app/api/health/route';
import { POST as upload } from '@/app/api/upload/route';
import { POST as check } from '@/app/api/check/route';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('API routes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.enforceRateLimit.mockResolvedValue(undefined);
    process.env.ZROUTER_API_KEY = 'zr_testkey_placeholder';
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_testtoken';
  });

  it('GET /api/health tidak membocorkan credential', async () => {
    const response = await health();
    const data = await response.json();
    expect(response.status).toBe(200);
    expect(data.status).toBe('ok');
    expect(data.services.aiProvider).toBe(true);
    expect(data.services.webSearch).toBe(true);
    expect(JSON.stringify(data)).not.toContain('zr_testkey_placeholder');
    expect(JSON.stringify(data)).not.toContain('vercel_blob_rw_testtoken');
  });

  it('POST /api/upload menolak tipe dan ukuran tidak valid', async () => {
    const badType = await upload(makeRequest({ contentType: 'image/gif', size: 100 }));
    expect(badType.status).toBe(400);
    const tooBig = await upload(
      makeRequest({ contentType: 'image/png', size: 6 * 1024 * 1024 }),
    );
    expect(tooBig.status).toBe(400);
    expect(mocks.createUploadAuthorization).not.toHaveBeenCalled();
  });

  it('POST /api/upload mengembalikan autorisasi untuk metadata valid', async () => {
    mocks.createUploadAuthorization.mockResolvedValue({
      checkId: '11111111-1111-4111-8111-111111111111',
      pathname: 'checks/11111111-1111-4111-8111-111111111111.png',
      uploadUrl: 'https://store.private.blob.vercel-storage.com/put',
      token: '123.abc',
      expiresAt: Date.now() + 60000,
    });
    const response = await upload(
      makeRequest({ contentType: 'image/png', size: 1024 }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.uploadUrl).toContain('https://');
  });

  it('POST /api/check menolak input kosong', async () => {
    const response = await check(makeRequest({ text: '   ' }));
    expect(response.status).toBe(400);
  });

  it('POST /api/check mengembalikan 503 bila AI belum dikonfigurasi', async () => {
    delete process.env.ZROUTER_API_KEY;
    const response = await check(makeRequest({ text: 'Benarkah X?' }));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.code).toBe('SERVICE_NOT_CONFIGURED');
  });

  it('POST /api/check mengalirkan event NDJSON dari orkestrator', async () => {
    async function* fake() {
      yield { type: 'stage', stage: 'understanding', message: 'x' };
      yield {
        type: 'error',
        code: 'SEARCH_FAILED',
        message: 'Pencarian web gagal dilakukan.',
      };
    }
    mocks.runFactCheck.mockImplementation(fake);
    const response = await check(makeRequest({ text: 'Benarkah X?' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/x-ndjson');
    const lines = (await response.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(lines[0].type).toBe('stage');
    expect(lines[1].code).toBe('SEARCH_FAILED');
  });
});
