import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export interface LlmOptions {
  system?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

function resolveProvider(): ProviderConfig {
  const provider = env.llm.provider;

  if (provider === 'gemini') {
    return {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: env.llm.geminiApiKey,
      model: env.llm.model || 'gemini-2.0-flash',
    };
  }

  if (provider === 'openai') {
    return {
      baseUrl: 'https://api.openai.com/v1',
      apiKey: env.llm.openaiApiKey,
      model: env.llm.model || 'gpt-4o-mini',
    };
  }

  return {
    baseUrl: env.llm.baseUrl || 'https://openrouter.ai/api/v1',
    apiKey: env.llm.apiKey,
    model: env.llm.model,
  };
}

export function isLlmConfigured(): boolean {
  const config = resolveProvider();
  return Boolean(config.apiKey && config.model);
}

export async function generateText(prompt: string, options: LlmOptions = {}): Promise<string> {
  const config = resolveProvider();
  if (!config.apiKey) {
    throw new Error(`No API key configured for LLM provider "${env.llm.provider}"`);
  }
  if (!config.model) {
    throw new Error(`No model configured for LLM provider "${env.llm.provider}"`);
  }

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (options.system) messages.push({ role: 'system', content: options.system });
  messages.push({ role: 'user', content: prompt });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        max_tokens: options.maxTokens ?? 2000,
        temperature: options.temperature ?? 0.4,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(504, 'AI provider request timed out');
    }
    throw new ApiError(502, `AI provider connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = await response.text();
    throw new ApiError(502, `LLM request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  return data.choices?.[0]?.message?.content ?? '';
}

export async function generateJson<T>(prompt: string, options: LlmOptions = {}): Promise<T> {
  const raw = await generateText(prompt, {
    ...options,
    system: `${options.system ?? ''}\nRespond with a single valid JSON object and no extra text.`.trim(),
  });
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new ApiError(502, 'LLM did not return valid JSON');
  }
  try {
    return JSON.parse(raw.slice(start, end + 1)) as T;
  } catch {
    throw new ApiError(502, 'LLM returned malformed JSON');
  }
}
