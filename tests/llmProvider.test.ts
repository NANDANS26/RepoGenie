import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OllamaProvider } from '../server/src/llm/ollamaProvider.ts';

describe('OllamaProvider', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('reports status correctly when Ollama is running and model is installed', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        models: [
          { name: 'qwen3.5:9b-q4_K_M' },
          { name: 'llama3:latest' },
        ],
      }),
    } as unknown as Response);

    const provider = new OllamaProvider({
      model: 'qwen3.5:9b-q4_K_M',
      numCtx: 8192,
    });

    const status = await provider.getStatus();
    expect(status.available).toBe(true);
    expect(status.modelInstalled).toBe(true);
    expect(status.configuredModel).toBe('qwen3.5:9b-q4_K_M');
    expect(status.contextSize).toBe(8192);
    expect(status.installedModels).toContain('qwen3.5:9b-q4_K_M');
  });

  it('reports modelInstalled = false when target model is not pulled', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        models: [{ name: 'mistral:latest' }],
      }),
    } as unknown as Response);

    const provider = new OllamaProvider({
      model: 'qwen3.5:9b-q4_K_M',
    });

    const status = await provider.getStatus();
    expect(status.available).toBe(true);
    expect(status.modelInstalled).toBe(false);
  });

  it('reports available = false with OLLAMA_UNAVAILABLE when server is unreachable', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:11434'));

    const provider = new OllamaProvider({
      baseUrl: 'http://127.0.0.1:11434',
    });

    const status = await provider.getStatus();
    expect(status.available).toBe(false);
    expect(status.errorCode).toBe('OLLAMA_UNAVAILABLE');
    expect(status.error).toContain('ECONNREFUSED');
  });

  it('handles structured JSON generation successfully', async () => {
    const mockOutput = {
      summary: {
        tagline: 'A fast repository analysis platform',
        executiveSummary: 'RepoGenie analyzes codebase repositories.',
        targetAudience: 'Engineers',
        problemSolved: 'Code understanding',
      },
      architecture: {
        architecturalPattern: 'Client-Server',
        keyDesignDecisions: ['Local inference'],
      },
      features: [{ name: 'Static Analysis', description: 'Deterministic facts' }],
      swotAnalysis: { strengths: ['Fast'], weaknesses: [], opportunities: [], threats: [] },
      recommendations: [],
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: { content: JSON.stringify(mockOutput) },
        prompt_eval_count: 120,
        eval_count: 85,
      }),
    } as unknown as Response);

    const provider = new OllamaProvider({ model: 'qwen3.5:9b-q4_K_M' });
    const { data, result } = await provider.generateStructured(
      'Analyze repo',
      'Valid JSON matching schema'
    );

    expect(data).toEqual(mockOutput);
    expect(result.promptTokens).toBe(120);
    expect(result.completionTokens).toBe(85);
    expect(result.totalTokens).toBe(205);
  });

  it('throws MODEL_RESPONSE_INVALID when model returns non-JSON text', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: { content: 'Sorry, I am not able to generate JSON right now.' },
      }),
    } as unknown as Response);

    const provider = new OllamaProvider();
    await expect(
      provider.generateStructured('Analyze repo', 'Valid JSON')
    ).rejects.toThrow(/Failed to parse model output as JSON/);
  });

  it('throws MODEL_NOT_INSTALLED when Ollama returns HTTP 404 for model', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      text: async () => 'model "qwen3.5:9b-q4_K_M" not found',
    } as unknown as Response);

    const provider = new OllamaProvider({ model: 'qwen3.5:9b-q4_K_M' });
    await expect(provider.generateText('Hello')).rejects.toThrow(
      /Model "qwen3.5:9b-q4_K_M" not found in Ollama/
    );
  });
});
