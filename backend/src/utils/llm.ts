import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import { ApiError } from './ApiError.js';

export interface LlmOptions {
  system?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface GenerationReport {
  traceId: string;
  config: ProviderConfig;
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  options: LlmOptions;
  latencySeconds: number;
  httpStatus?: number;
  inputTokens?: number;
  outputTokens?: number;
  output?: string;
  stopReason?: string;
  error?: string;
}

/**
 * Sends one `$ai_generation` event to PostHog AI Observability. Every LLM call in
 * this app goes through requestCompletion, so this is the single capture point.
 * The distinct id comes from the request's PostHog context (set by the authenticate
 * middleware); without one the event is sent anonymously. Never throws.
 */
function captureGeneration(report: GenerationReport): void {
  if (!posthog) return;
  try {
    const distinctId = posthog.getContext()?.distinctId;
    posthog.captureAi({
      distinctId: distinctId ?? randomUUID(),
      event: '$ai_generation',
      properties: {
        $ai_trace_id: report.traceId,
        // One-shot workload (no multi-turn conversation), so there is no session.
        $ai_session_id: null,
        $ai_model: report.config.model,
        $ai_provider: env.llm.provider,
        $ai_input: report.messages,
        $ai_input_tokens: report.inputTokens,
        $ai_output_choices: report.output === undefined ? undefined : [{ role: 'assistant', content: report.output }],
        $ai_output_tokens: report.outputTokens,
        $ai_latency: report.latencySeconds,
        $ai_http_status: report.httpStatus,
        $ai_base_url: report.config.baseUrl,
        $ai_request_url: `${report.config.baseUrl.replace(/\/+$/, '')}/chat/completions`,
        $ai_temperature: report.options.temperature ?? 0.4,
        $ai_max_tokens: report.options.maxTokens ?? 2000,
        $ai_stream: false,
        $ai_stop_reason: report.stopReason,
        $ai_is_error: Boolean(report.error),
        $ai_error: report.error,
        ...(distinctId ? {} : { $process_person_profile: false }),
      },
    });
  } catch {
    // Analytics must never fail the LLM call.
  }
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
  const result = await requestCompletion(prompt, options, randomUUID());
  return result.content;
}

export async function generateTextWithRetry(
  prompt: string,
  options: LlmOptions = {},
  attempts = 3,
): Promise<string> {
  const result = await requestCompletionWithRetry(prompt, options, attempts);
  return result.content;
}

async function requestCompletion(
  prompt: string,
  options: LlmOptions,
  traceId: string,
): Promise<{ content: string; finishReason?: string }> {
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

  const startedAt = Date.now();
  const elapsed = () => (Date.now() - startedAt) / 1000;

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
    const timedOut = err instanceof Error && err.name === 'AbortError';
    captureGeneration({
      traceId,
      config,
      messages,
      options,
      latencySeconds: elapsed(),
      error: timedOut ? 'AI provider request timed out' : err instanceof Error ? err.message : 'Unknown error',
    });
    if (timedOut) {
      throw new ApiError(504, 'AI provider request timed out');
    }
    throw new ApiError(502, `AI provider connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = await response.text();
    captureGeneration({
      traceId,
      config,
      messages,
      options,
      latencySeconds: elapsed(),
      httpStatus: response.status,
      error: body.slice(0, 300),
    });
    throw new ApiError(502, `LLM request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const choice = data.choices?.[0];
  captureGeneration({
    traceId,
    config,
    messages,
    options,
    latencySeconds: elapsed(),
    httpStatus: response.status,
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
    output: choice?.message?.content ?? '',
    stopReason: choice?.finish_reason ?? undefined,
  });
  return {
    content: choice?.message?.content ?? '',
    finishReason: choice?.finish_reason ?? undefined,
  };
}

async function requestCompletionWithRetry(
  prompt: string,
  options: LlmOptions,
  attempts: number,
): Promise<{ content: string; finishReason?: string }> {
  let lastError: unknown = null;
  let currentMaxTokens = options.maxTokens ?? 2000;
  // One trace per call; retries are further generations in the same trace.
  const traceId = randomUUID();

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await requestCompletion(
        prompt,
        {
          ...options,
          maxTokens: currentMaxTokens,
        },
        traceId,
      );
      const trimmed = result.content.trim();
      const truncated = result.finishReason === 'length';
      if (trimmed.length > 0 && !truncated) {
        return result;
      }
      if (truncated) {
        currentMaxTokens = Math.min(Math.ceil(currentMaxTokens * 1.5), 8192);
      }
      lastError = new ApiError(
        502,
        truncated
          ? 'LLM response was truncated before completion'
          : 'LLM returned an empty response',
      );
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof ApiError) {
    throw lastError;
  }
  throw new ApiError(502, 'LLM request failed after retries');
}

function findBalancedJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }

  return null;
}

/**
 * Extracts and parses a JSON object from raw LLM text, handling markdown fences
 * and surrounding prose.
 */
export function extractJsonObject<T>(raw: string): T {
  const fencedMatches = [...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const match of fencedMatches) {
    const candidate = match[1]?.trim();
    if (!candidate) continue;
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // Try next block or fall back to brace extraction.
    }
  }

  const balanced = findBalancedJsonObject(raw);
  if (balanced) {
    try {
      return JSON.parse(balanced) as T;
    } catch {
      // Fall through to full-span error handling.
    }
  }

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

export async function generateJson<T>(
  prompt: string,
  options: LlmOptions = {},
  attempts = 2,
): Promise<T> {
  const jsonOptions: LlmOptions = {
    ...options,
    system: `${options.system ?? ''}\nRespond with a single valid JSON object and no extra text.`.trim(),
  };

  let lastError: unknown = null;
  let currentMaxTokens = jsonOptions.maxTokens ?? 2000;
  // One trace per call; retries are further generations in the same trace.
  const traceId = randomUUID();

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await requestCompletion(
        prompt,
        {
          ...jsonOptions,
          maxTokens: currentMaxTokens,
        },
        traceId,
      );
      if (result.finishReason === 'length') {
        currentMaxTokens = Math.min(Math.ceil(currentMaxTokens * 1.5), 8192);
        lastError = new ApiError(502, 'LLM response was truncated before completion');
        continue;
      }
      if (!result.content.trim()) {
        lastError = new ApiError(502, 'LLM returned an empty response');
        continue;
      }
      return extractJsonObject<T>(result.content);
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof ApiError) {
    throw lastError;
  }
  throw new ApiError(502, 'LLM JSON request failed after retries');
}
