/**
 * LLM Factory and Provider Registry
 */

import { config } from '../config/env.ts';
import { OllamaProvider } from './ollamaProvider.ts';
import type { ILLMProvider } from './types.ts';

class LLMRegistry {
  private providers: Map<string, ILLMProvider> = new Map();
  private defaultProviderId = 'ollama';

  constructor() {
    // Register Ollama provider with validated environment settings
    const ollama = new OllamaProvider({
      baseUrl: config.ollama.baseUrl,
      model: config.ollama.model,
      fallbackModel: config.ollama.fallbackModel,
      numCtx: config.ollama.numCtx,
      numPredict: config.ollama.numPredict,
      temperature: config.ollama.temperature,
      timeoutMs: config.ollama.timeoutMs,
      keepAlive: config.ollama.keepAlive,
    });
    this.registerProvider(ollama);
  }

  registerProvider(provider: ILLMProvider) {
    this.providers.set(provider.id, provider);
  }

  getProvider(id?: string): ILLMProvider {
    const targetId = id || this.defaultProviderId;
    const provider = this.providers.get(targetId);
    if (!provider) {
      throw new Error(`LLM Provider "${targetId}" is not registered.`);
    }
    return provider;
  }
}

export const llmRegistry = new LLMRegistry();
export const defaultLLMProvider = llmRegistry.getProvider();
export * from './types.ts';
export * from './promptTemplates.ts';
export * from './ollamaProvider.ts';
