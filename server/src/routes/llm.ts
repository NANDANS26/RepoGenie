/**
 * LLM Provider Routes
 * Provides model inspection, smoke tests, and structured repository intelligence generation.
 */

import { Router } from 'express';
import { defaultLLMProvider } from '../llm/index.ts';
import { buildRepoAnalysisPrompt } from '../llm/promptTemplates.ts';
import type { RepoAnalysisOutput, RepoAnalysisRequest } from '../llm/types.ts';

export const llmRouter = Router();

/**
 * GET /api/v1/llm/status
 * Check whether Ollama is reachable and whether the target model is installed.
 */
llmRouter.get('/status', async (_req, res, next) => {
  try {
    const status = await defaultLLMProvider.getStatus();
    res.status(200).json({ success: true, status });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/llm/test
 * Perform a controlled small inference smoke test.
 */
llmRouter.post('/test', async (req, res, next) => {
  try {
    const prompt = (req.body?.prompt as string) || 'Briefly explain what RepoGenie is in one sentence.';
    const result = await defaultLLMProvider.generateText(prompt, {
      maxTokens: 512,
      timeoutMs: 60000,
    });
    res.status(200).json({ success: true, result });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/llm/generate
 * Generate structured repository analysis using the active provider.
 */
llmRouter.post('/generate', async (req, res, next) => {
  try {
    const body = req.body as RepoAnalysisRequest;
    if (!body || !body.fullName) {
      res.status(400).json({
        success: false,
        error: 'Missing required field: fullName (e.g. "owner/repo")',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const prompt = buildRepoAnalysisPrompt(body);
    const schemaDesc =
      'A valid JSON object matching RepoAnalysisOutput containing summary, architecture, features, swotAnalysis, recommendations.';

    const { data, result } = await defaultLLMProvider.generateStructured<RepoAnalysisOutput>(
      prompt,
      schemaDesc,
      {
        timeoutMs: 120000,
      }
    );

    res.status(200).json({
      success: true,
      analysis: data,
      metadata: {
        modelUsed: result.modelUsed,
        durationMs: result.durationMs,
        totalTokens: result.totalTokens,
      },
    });
  } catch (err) {
    next(err);
  }
});
