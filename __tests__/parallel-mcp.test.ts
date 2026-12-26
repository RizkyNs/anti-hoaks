import { afterEach, describe, expect, it, vi } from 'vitest';
import { runWebSearches } from '@/lib/search/provider';

const searchPayload = {
  results: [
    {
      title: 'Klarifikasi Resmi',
      url: 'https://www.kemdikbud.go.id/klarifikasi',
      publish_date: '2026-10-01',
      excerpts: ['Program beasiswa tetap berjalan.'],
    },
  ],
};

function mcpResponse(payload: unknown, contentType = 'application/json') {
  const body =
    contentType === 'text/event-stream'
      ? `event: message\ndata: ${JSON.stringify(payload)}\n\n`
      : JSON.stringify(payload);
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'mcp-session-id': 'session-123',
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Parallel Search MCP', () => {
  it('menjalankan initialize → initialized → tools/call dan mengumpulkan bukti', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mcpResponse({ jsonrpc: '2.0', id: 1, result: {} }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(
        mcpResponse({
          jsonrpc: '2.0',
          id: 2,
          result: { content: [{ type: 'text', text: JSON.stringify(searchPayload) }] },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const outcome = await runWebSearches(['beasiswa 2027', 'pengumuman pemerintah']);
    expect(outcome.searchCalls).toBe(1);
    expect(outcome.queries).toEqual(['beasiswa 2027', 'pengumuman pemerintah']);
    expect(outcome.evidence).toHaveLength(1);
    expect(outcome.evidence[0].url).toBe('https://www.kemdikbud.go.id/klarifikasi');

    const [, initCall] = fetchMock.mock.calls[2] as [string, RequestInit];
    const callBody = JSON.parse(initCall.body as string);
    expect(callBody.params.name).toBe('web_search');
    expect(callBody.params.arguments.search_queries).toHaveLength(2);
    expect((initCall.headers as Record<string, string>)['mcp-session-id']).toBe('session-123');
  });

  it('mendukung respons SSE', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(mcpResponse({ jsonrpc: '2.0', id: 1, result: {} }))
        .mockResolvedValueOnce(new Response(null, { status: 202 }))
        .mockResolvedValueOnce(
          mcpResponse(
            {
              jsonrpc: '2.0',
              id: 2,
              result: { content: [{ type: 'text', text: JSON.stringify(searchPayload) }] },
            },
            'text/event-stream',
          ),
        ),
    );
    const outcome = await runWebSearches(['beasiswa 2027']);
    expect(outcome.evidence).toHaveLength(1);
  });

  it('melempar SEARCH_FAILED bila MCP gagal atau hasil kosong', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('error', { status: 503 })),
    );
    await expect(runWebSearches(['beasiswa'])).rejects.toMatchObject({
      code: 'SEARCH_FAILED',
    });

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(mcpResponse({ jsonrpc: '2.0', id: 1, result: {} }))
        .mockResolvedValueOnce(new Response(null, { status: 202 }))
        .mockResolvedValueOnce(
          mcpResponse({
            jsonrpc: '2.0',
            id: 2,
            result: {
              content: [{ type: 'text', text: JSON.stringify({ results: [] }) }],
            },
          }),
        ),
    );
    await expect(runWebSearches(['beasiswa'])).rejects.toMatchObject({
      code: 'SEARCH_FAILED',
    });
  });
});
