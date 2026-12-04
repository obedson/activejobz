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
});