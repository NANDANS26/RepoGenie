/**
 * LLM Provider Interfaces and Generation Schemas
 * Standardized across local Ollama and hosted providers.
 */

export interface LLMProviderStatus {
  provider: 'ollama' | 'openai-compatible' | 'mock';
  available: boolean;
  configuredModel: string;
  fallbackModel?: string;
  modelInstalled: boolean;
  installedModels: string[];
  contextSize: number;
  error?: string;
  errorCode?: string;
}

export interface LLMGenerationOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  jsonSchema?: Record<string, unknown>;
  systemPrompt?: string;
}

export interface LLMGenerationResult {
  text: string;
  json?: Record<string, unknown>;
  modelUsed: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  durationMs: number;
}

export interface ILLMProvider {
  id: string;
  name: string;
  getStatus(): Promise<LLMProviderStatus>;
  generateText(prompt: string, options?: LLMGenerationOptions): Promise<LLMGenerationResult>;
  generateStructured<T = Record<string, unknown>>(
    prompt: string,
    schemaDescription: string,
    options?: LLMGenerationOptions
  ): Promise<{ data: T; result: LLMGenerationResult }>;
}

export interface RepoAnalysisRequest {
  repositoryName: string;
  fullName: string;
  description?: string;
  language?: string;
  topics?: string[];
  manifests?: Record<string, unknown>;
  detectedFrameworks?: string[];
  sourceMetrics?: {
    totalFiles: number;
    totalLines: number;
    languages: Record<string, number>;
  };
  sampleFiles?: Array<{ path: string; content: string }>;
  tone?: string;
  sections?: string[];
}

export interface RepoAnalysisOutput {
  summary: {
    tagline: string;
    executiveSummary: string;
    targetAudience: string;
    problemSolved: string;
  };
  architecture: {
    architecturalPattern: string;
    frontendArchitecture?: string;
    backendArchitecture?: string;
    dataLayer?: string;
    keyDesignDecisions: string[];
  };
  features: Array<{
    name: string;
    description: string;
    evidencePath?: string;
  }>;
  swotAnalysis: {
    strengths: string[];
    weaknesses: string[];
    opportunities: string[];
    threats: string[];
  };
  recommendations: Array<{
    category: 'quality' | 'security' | 'testing' | 'documentation' | 'performance';
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
    rationale: string;
  }>;
}
