import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from '@/lib/errors';
import {
  buildImageDataUrl,
  structuredChat,
} from '@/lib/ai/provider';

const schema = z.object({
  verdict: z.enum(['benar', 'salah']),
  reason: z.string(),
});

function mockFetchResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  process.env.ZROUTER_API_KEY = 'zr_unit_test_key';
});

describe('Provider zrouter', () => {
  it('membangun data URL gambar untuk multimodal', () => {
    const url = buildImageDataUrl(new Uint8Array([0x89, 0x50]), 'image/png');
    expect(url).toBe('data:image/png;base64,iVA=');
  });

  it('mengirim permintaan dengan response_format json_schema dan memvalidasi hasil', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse(200, {
        choices: [{ message: { content: '{"verdict":"benar","reason":"Sumber resmi"}' } }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await structuredChat({
      messages: [{ role: 'user', content: 'Klaim uji' }],
      schema,
      schemaName: 'test_schema',
      maxTokens: 100,
    });

    expect(result.verdict).toBe('benar');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('api.zrouter.dev/v1/chat/completions');
    const body = JSON.parse(init.body as string);
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.properties.verdict).toBeDefined();
  });

  it('membersihkan code fence dan melakukan retry 1x bila JSON pertama tidak valid', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockFetchResponse(200, { choices: [{ message: { content: '```json\n{invalid}\n```' } }] }),
      )
      .mockResolvedValueOnce(
        mockFetchResponse(200, {
          choices: [{ message: { content: '```json\n{"verdict":"salah","reason":"Bukti kuat"}\n```' } }],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await structuredChat({
      messages: [{ role: 'user', content: 'Klaim uji' }],
      schema,
      schemaName: 'test_schema',
      maxTokens: 100,
    });
    expect(result.verdict).toBe('salah');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('mengembalikan INVALID_RESPONSE bila dua kali gagal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() =>
      Promise.resolve(
        mockFetchResponse(200, { choices: [{ message: { content: 'bukan json' } }] }),
      ),
    ));
    await expect(
      structuredChat({ messages: [{ role: 'user', content: 'x' }], schema, schemaName: 't', maxTokens: 100 }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('memetakan error HTTP zrouter ke AppError tanpa membocorkan kredensial', async () => {
    const cases: Array<[number, string, string]> = [
      [401, 'invalid_api_key', 'SERVICE_NOT_CONFIGURED'],
      [402, 'insufficient_balance', 'AI_PROVIDER_ERROR'],
      [404, 'model_not_found', 'AI_PROVIDER_ERROR'],
      [429, 'rate_limited', 'RATE_LIMITED'],
      [503, 'upstream_unavailable', 'AI_PROVIDER_ERROR'],
    ];
    for (const [status, code, expected] of cases) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
        mockFetchResponse(status, { error: { code, message: 'secret internal detail' } }),
      ));
      try {
        await structuredChat({
          messages: [{ role: 'user', content: 'x' }],
          schema,
          schemaName: 't',
          maxTokens: 100,
        });
        expect.unreachable('harus melempar error');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe(expected);
        expect((error as AppError).message).not.toContain('secret internal detail');
      }
    }
  });

  it('menolak bila ZROUTER_API_KEY kosong', async () => {
    delete process.env.ZROUTER_API_KEY;
    await expect(
      structuredChat({ messages: [{ role: 'user', content: 'x' }], schema, schemaName: 't', maxTokens: 100 }),
    ).rejects.toMatchObject({ code: 'SERVICE_NOT_CONFIGURED' });
  });
});
