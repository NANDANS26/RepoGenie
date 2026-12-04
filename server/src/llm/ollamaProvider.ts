/**
 * Ollama LLM Provider Implementation
 * Targets Qwen 3.5 (qwen3.5:9b-q4_K_M primary, qwen3.5:4b fallback) via Ollama HTTP API.
 */

import { SYSTEM_SECURITY_PROMPT } from './promptTemplates.ts';
import type {
  ILLMProvider,
  LLMGenerationOptions,
  LLMGenerationResult,
  LLMProviderStatus,
} from './types.ts';

interface OllamaError extends Error {
  code?: string;
  rawOutput?: string;
}

/**
 * Strip any accidental inline <think>...</think> reasoning blocks from visible output.
 */
function stripThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export class OllamaProvider implements ILLMProvider {
  public readonly id = 'ollama';
  public readonly name = 'Ollama Local Provider (Qwen 3.5)';

  private baseUrl: string;
  private configuredModel: string;
  private fallbackModel?: string;
  private numCtx: number;
  private numPredict: number;
  private temperature: number;
  private defaultTimeoutMs: number;
  private keepAlive: string;

  constructor(options: {
    baseUrl?: string;
    model?: string;
    fallbackModel?: string;
    numCtx?: number;
    numPredict?: number;
    temperature?: number;
    timeoutMs?: number;
    keepAlive?: string;
  } = {}) {
    this.baseUrl = (options.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    this.configuredModel = options.model || 'qwen3.5:4b';
    this.fallbackModel =
      options.fallbackModel && options.fallbackModel !== this.configuredModel && options.fallbackModel !== 'none'
        ? options.fallbackModel
        : undefined;
    this.numCtx = options.numCtx || 8192;
    this.numPredict = options.numPredict || 2048;
    this.temperature = options.temperature ?? 0.3;
    this.defaultTimeoutMs = options.timeoutMs || 120000;
    this.keepAlive = options.keepAlive || '5m';
  }

  /**
   * Check Ollama connectivity and whether the target model is installed.
   */
  async getStatus(): Promise<LLMProviderStatus> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);

      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);

      if (!res.ok) {
        return {
          provider: 'ollama',
          available: false,
          configuredModel: this.configuredModel,
          fallbackModel: this.fallbackModel,
          modelInstalled: false,
          installedModels: [],
          contextSize: this.numCtx,
          error: `Ollama returned HTTP ${res.status}: ${res.statusText}`,
          errorCode: 'OLLAMA_HTTP_ERROR',
        };
      }

      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const installedModels = (data.models || []).map((m) => m.name);

      const isModelInstalled = installedModels.some(
        (m) =>
          m === this.configuredModel ||
          m === `${this.configuredModel}:latest` ||
          m.startsWith(this.configuredModel.split(':')[0])
      );

      return {
        provider: 'ollama',
        available: true,
        configuredModel: this.configuredModel,
        fallbackModel: this.fallbackModel,
        modelInstalled: isModelInstalled,
        installedModels,
        contextSize: this.numCtx,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        provider: 'ollama',
        available: false,
        configuredModel: this.configuredModel,
        fallbackModel: this.fallbackModel,
        modelInstalled: false,
        installedModels: [],
        contextSize: this.numCtx,
        error: `Cannot reach Ollama at ${this.baseUrl}: ${message}`,
        errorCode: 'OLLAMA_UNAVAILABLE',
      };
    }
  }

  /**
   * Generate raw text using Ollama chat endpoint.
   */
  async generateText(prompt: string, options?: LLMGenerationOptions): Promise<LLMGenerationResult> {
    const startTime = Date.now();
    const model = options?.model || this.configuredModel;
    const timeoutMs = options?.timeoutMs || this.defaultTimeoutMs;
    const systemPrompt = options?.systemPrompt || SYSTEM_SECURITY_PROMPT;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
          think: false,
          stream: false,
          keep_alive: this.keepAlive,
          options: {
            temperature: options?.temperature ?? this.temperature,
            num_ctx: this.numCtx,
            num_predict: options?.maxTokens ?? this.numPredict,
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 404) {
          const err: OllamaError = new Error(
            `Model "${model}" not found in Ollama. Pull it with: ollama pull ${model}`
          );
          err.code = 'MODEL_NOT_INSTALLED';
          throw err;
        }
        const errText = await response.text();
        const err: OllamaError = new Error(`Ollama generation error (HTTP ${response.status}): ${errText}`);
        err.code = 'OLLAMA_ERROR';
        throw err;
      }

      const data = (await response.json()) as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };

      // Never expose internal message.thinking tokens; only return sanitized content
      const text = stripThinkingTags(data.message?.content || '');
      const durationMs = Date.now() - startTime;

      return {
        text,
        modelUsed: model,
        promptTokens: data.prompt_eval_count,
        completionTokens: data.eval_count,
        totalTokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
        durationMs,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        const timeoutError: OllamaError = new Error(
          `Ollama request timed out after ${timeoutMs}ms for model "${model}". Consider lowering context or using fallback model.`
        );
        timeoutError.code = 'MODEL_TIMEOUT';
        throw timeoutError;
      }
      throw err;
    }
  }

  /**
   * Generate structured JSON output with strict schema constraint and error reporting.
   */
  async generateStructured<T = Record<string, unknown>>(
    prompt: string,
    schemaDescription: string,
    options?: LLMGenerationOptions
  ): Promise<{ data: T; result: LLMGenerationResult }> {
    const startTime = Date.now();
    const model = options?.model || this.configuredModel;
    const timeoutMs = options?.timeoutMs || this.defaultTimeoutMs;
    const systemPrompt = options?.systemPrompt || SYSTEM_SECURITY_PROMPT;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: `${systemPrompt}\n\nSTRICT JSON REQUIREMENT:\nYou MUST return purely a valid JSON object matching this description:\n${schemaDescription}`,
            },
            { role: 'user', content: prompt },
          ],
          format: 'json',
          think: false,
          stream: false,
          keep_alive: this.keepAlive,
          options: {
            temperature: options?.temperature ?? this.temperature,
            num_ctx: this.numCtx,
            num_predict: options?.maxTokens ?? this.numPredict,
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 404) {
          const err: OllamaError = new Error(
            `Model "${model}" not found in Ollama. Pull it with: ollama pull ${model}`
          );
          err.code = 'MODEL_NOT_INSTALLED';
          throw err;
        }
        const errText = await response.text();
        const err: OllamaError = new Error(`Ollama structured generation error (HTTP ${response.status}): ${errText}`);
        err.code = 'OLLAMA_ERROR';
        throw err;
      }

      const data = (await response.json()) as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };

      const rawContent = stripThinkingTags(data.message?.content || '');
      const durationMs = Date.now() - startTime;

      // Clean response of potential markdown wrapping
      let cleanedJson = rawContent;
      if (cleanedJson.startsWith('```json')) {
        cleanedJson = cleanedJson.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanedJson.startsWith('```')) {
        cleanedJson = cleanedJson.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      let parsed: T;
      try {
        parsed = JSON.parse(cleanedJson) as T;
      } catch (parseErr: unknown) {
        const error: OllamaError = new Error(
          `Failed to parse model output as JSON: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
        );
        error.code = 'MODEL_RESPONSE_INVALID';
        error.rawOutput = rawContent;
        throw error;
      }

      const result: LLMGenerationResult = {
        text: rawContent,
        json: parsed as unknown as Record<string, unknown>,
        modelUsed: model,
        promptTokens: data.prompt_eval_count,
        completionTokens: data.eval_count,
        totalTokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
        durationMs,
      };

      return { data: parsed, result };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        const timeoutError: OllamaError = new Error(
          `Ollama structured generation timed out after ${timeoutMs}ms for model "${model}".`
        );
        timeoutError.code = 'MODEL_TIMEOUT';
        throw timeoutError;
      }
      throw err;
    }
  }
}
