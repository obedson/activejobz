import { afterEach, describe, expect, it, vi } from 'vitest';

describe('llm utils', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('reports unconfigured when no key/model is present', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', '');
    vi.stubEnv('LLM_MODEL', '');
    const { isLlmConfigured } = await import('../src/utils/llm.js');
    expect(isLlmConfigured()).toBe(false);
  });

  it('reports configured when key and model are present', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const { isLlmConfigured } = await import('../src/utils/llm.js');
    expect(isLlmConfigured()).toBe(true);
  });

  it('throws a clear error when no API key is configured', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', '');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const { generateText } = await import('../src/utils/llm.js');
    await expect(generateText('hello')).rejects.toThrow(/No API key/);
  });

  it('extracts JSON from a fenced/prose response', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Sure! Here you go:\n```json\n{"score": 88}\n```' } }] }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);
    const { generateJson } = await import('../src/utils/llm.js');
    await expect(generateJson<{ score: number }>('rate this')).resolves.toEqual({ score: 88 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries and succeeds when the first response is empty', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '   ' } }] }), text: async () => '' })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: 'Hello there' }, finish_reason: 'stop' }] }), text: async () => '' });
    vi.stubGlobal('fetch', fetchMock);
    const { generateTextWithRetry } = await import('../src/utils/llm.js');
    await expect(generateTextWithRetry('hello')).resolves.toBe('Hello there');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries with increased max_tokens when the response is truncated at the token limit', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] }), text: async () => '' })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: 'complete' }, finish_reason: 'stop' }] }), text: async () => '' });
    vi.stubGlobal('fetch', fetchMock);
    const { generateTextWithRetry } = await import('../src/utils/llm.js');
    await expect(generateTextWithRetry('hello', { maxTokens: 500 })).resolves.toBe('complete');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(firstBody.max_tokens).toBe(500);
    expect(secondBody.max_tokens).toBe(750);
  });

  it('throws after exhausting retries on repeated empty responses', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '' } }] }), text: async () => '' }));
    const { generateTextWithRetry } = await import('../src/utils/llm.js');
    await expect(generateTextWithRetry('hello', {}, 2)).rejects.toThrow(/empty response/);
  });

  it('surfaces a non-OK provider response', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => 'rate limited' }));
    const { generateText } = await import('../src/utils/llm.js');
    await expect(generateText('hello')).rejects.toThrow(/429/);
  });

  it('extracts JSON cleanly when trailing prose contains curly braces', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"title": "Frontend {React} Engineer", "ok": true}\nNote: {see above}' } }],
      }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);
    const { generateJson } = await import('../src/utils/llm.js');
    await expect(generateJson<{ title: string; ok: boolean }>('extract')).resolves.toEqual({
      title: 'Frontend {React} Engineer',
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries generateJson when the first response is truncated or malformed JSON', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '{"summary": "cut off' }, finish_reason: 'length' }] }),
        text: async () => '',
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '{"summary": "complete"}' }, finish_reason: 'stop' }] }),
        text: async () => '',
      });
    vi.stubGlobal('fetch', fetchMock);
    const { generateJson } = await import('../src/utils/llm.js');
    await expect(generateJson<{ summary: string }>('tailor', { maxTokens: 1000 })).resolves.toEqual({
      summary: 'complete',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondBody.max_tokens).toBe(1500);
  });
});