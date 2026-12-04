/**
 * Multi-Stage Repository Intelligence Orchestrator
 * Coordinates Stages 1 through 8: Snapshot, Extraction, Indexing, Domain Reasoning, Synthesis, Citation Validation, Final Report.
 */

import { createHash } from 'crypto';
import { StaticAnalyzer } from '../analysis/staticAnalyzer.ts';
import { config } from '../config/env.ts';
import { EvidenceExtractor } from '../evidence/evidenceExtractor.ts';
import { evidenceStore } from '../evidence/evidenceStore.ts';
import { snapshotService } from '../github/snapshotService.ts';
import { defaultLLMProvider } from '../llm/index.ts';
import { CitationValidator } from './citationValidator.ts';
import { jobManager } from './jobManager.ts';
import { ADVANCED_SYSTEM_PROMPT, buildDomainIntelligencePrompt } from './prompts.ts';
import type { RepositoryIntelligenceReport } from './types.ts';

type SynthesizedDomains = Omit<
  RepositoryIntelligenceReport,
  | 'analysisId'
  | 'repository'
  | 'commitSha'
  | 'snapshotId'
  | 'modelUsed'
  | 'promptVersion'
  | 'analyzedAt'
  | 'status'
  | 'allCitedEvidence'
  | 'unsupportedOrUnavailableMetrics'
  | 'citationAudit'
>;

export class IntelligenceOrchestrator {
  /**
   * Run the complete multi-stage intelligence pipeline.
   */
  static async runAnalysis(params: {
    owner: string;
    repo: string;
    ref?: string;
    forceRefresh?: boolean;
  }): Promise<{ analysisId: string; report: RepositoryIntelligenceReport }> {
    // 1. Stage 1: Snapshot Validation
    const snapshot = await snapshotService.createSnapshot(
      params.owner,
      params.repo,
      params.ref,
      { forceRefresh: params.forceRefresh }
    );

    const repoFullName = snapshot.identity.fullName;
    const commitSha = snapshot.commitSha;
    const snapshotId = `${repoFullName}@${commitSha}`;
    const analysisId = `an_${createHash('sha256').update(`${snapshotId}:${Date.now()}`).digest('hex').slice(0, 14)}`;

    const job = jobManager.createJob({
      analysisId,
      snapshotId,
      repoFullName,
      commitSha,
    });

    try {
      // 2. Stage 2: Deterministic Profile Extraction
      jobManager.updateStage(analysisId, 'DETERMINISTIC_EXTRACTION', 15);
      const profile = StaticAnalyzer.analyze(snapshot);

      // 3. Stage 3: Evidence Indexing
      jobManager.updateStage(analysisId, 'EVIDENCE_INDEXING', 30);
      let index = evidenceStore.getIndex(snapshotId);
      if (!index || params.forceRefresh) {
        index = EvidenceExtractor.extractIndex(snapshot, profile);
        evidenceStore.saveIndex(index);
      }

      // 4. Stage 4: Analysis Planning
      jobManager.updateStage(analysisId, 'ANALYSIS_PLANNING', 45);
      const allEvidenceRecords = Object.values(index.records);
      const technologies = profile.frameworks.map((f) => f.name);

      // 5. Stage 5: Focused Domain Reasoning
      jobManager.updateStage(analysisId, 'DOMAIN_REASONING', 60);

      const prompt = buildDomainIntelligencePrompt({
        repoFullName,
        commitSha,
        technologies,
        evidenceRecords: allEvidenceRecords.slice(0, 30),
        sourceChunks: index.chunks.slice(0, 8),
        focusDomain: 'Full Architecture, API Surface, Security, and Code Quality',
      });

      let modelOutput: Partial<SynthesizedDomains> | null = null;
      let modelUsed = config.ollama.model;

      try {
        const { data, result } = await defaultLLMProvider.generateStructured<Partial<SynthesizedDomains>>(
          prompt,
          'Comprehensive valid JSON matching the 11 intelligence domains',
          {
            systemPrompt: ADVANCED_SYSTEM_PROMPT,
            temperature: 0.3,
            timeoutMs: 120000,
          }
        );
        modelOutput = data;
        modelUsed = result.modelUsed;
      } catch (err: unknown) {
        console.warn(`[Orchestrator] LLM inference unavailable or timed out:`, err);
        // Fallback to deterministic synthesis without failing the entire analysis
      }

      // 6. Stage 6: Synthesis
      jobManager.updateStage(analysisId, 'SYNTHESIS', 80);

      const fallbackSummary = `Repository ${repoFullName} implements a ${technologies.join(', ') || 'software'} project. Contains ${profile.sourceMetrics.physicalLines} physical lines across ${profile.sourceMetrics.totalFilesMeasured} measured source files.`;

      const rawReport: SynthesizedDomains = {
        projectUnderstanding: {
          purpose: modelOutput?.projectUnderstanding?.purpose || fallbackSummary,
          capabilities: modelOutput?.projectUnderstanding?.capabilities || ['Code analysis', 'Deterministic metrics'],
          implementedFeatures: modelOutput?.projectUnderstanding?.implementedFeatures || profile.routes.map((r) => `${r.httpMethod} ${r.path}`),
          readmePromisesVersusReality: modelOutput?.projectUnderstanding?.readmePromisesVersusReality || 'Features are validated against parsed package manifests and source code.',
          evidenceIds: modelOutput?.projectUnderstanding?.evidenceIds || allEvidenceRecords.slice(0, 3).map((e) => e.id),
        },
        architecture: {
          pattern: modelOutput?.architecture?.pattern || (profile.routes.length > 0 ? 'Layered API Server' : 'Modular Application'),
          frontendArchitecture: modelOutput?.architecture?.frontendArchitecture || (technologies.includes('React') ? 'React Component Hierarchy' : undefined),
          backendArchitecture: modelOutput?.architecture?.backendArchitecture || (technologies.includes('Express') ? 'Express REST API' : undefined),
          moduleBoundaries: modelOutput?.architecture?.moduleBoundaries || ['src', 'server'],
          couplingPoints: modelOutput?.architecture?.couplingPoints || ['HTTP Endpoints', 'Data Models'],
          evidenceIds: modelOutput?.architecture?.evidenceIds || allEvidenceRecords.slice(0, 2).map((e) => e.id),
        },
        components: modelOutput?.components || snapshot.selectedFiles.slice(0, 5).map((f) => ({
          name: f.path.split('/').pop() || f.path,
          responsibility: `Core module for ${f.category}`,
          filePath: f.path,
          exports: [],
          evidenceIds: allEvidenceRecords.filter((e) => e.filePath === f.path).map((e) => e.id),
        })),
        dataFlows: modelOutput?.dataFlows || [
          {
            flowName: 'Primary Request Processing',
            entryPoint: profile.routes[0] ? `${profile.routes[0].httpMethod} ${profile.routes[0].path}` : 'Application entrypoint',
            processingSteps: ['Request ingestion', 'Validation', 'Business logic execution'],
            evidenceIds: allEvidenceRecords.filter((e) => e.category === 'ROUTE_FACT').map((e) => e.id),
          },
        ],
        apiSurface: modelOutput?.apiSurface || profile.routes.map((r) => ({
          method: r.httpMethod,
          route: r.path,
          handlerFile: r.sourceFile,
          hasAuth: false,
          evidenceIds: allEvidenceRecords.filter((e) => e.filePath === r.sourceFile && e.category === 'ROUTE_FACT').map((e) => e.id),
        })),
        dataLayer: {
          technologies: profile.dataLayer.databasesDetected.concat(profile.dataLayer.ormsDetected),
          models: modelOutput?.dataLayer?.models || [],
          schemas: profile.dataLayer.schemaFiles,
          migrationsPresent: profile.dataLayer.migrationFiles.length > 0,
          evidenceIds: allEvidenceRecords.filter((e) => e.category === 'DATABASE_FACT').map((e) => e.id),
        },
        dependencyAnalysis: {
          coreLibraries: profile.manifests.flatMap((m) => m.directDependencies.slice(0, 8).map((d) => d.name)),
          frameworks: profile.frameworks.map((f) => f.name),
          externalIntegrations: profile.cicd.providers,
          evidenceIds: allEvidenceRecords.filter((e) => e.category === 'MANIFEST_FACT').slice(0, 10).map((e) => e.id),
        },
        engineeringPractices: {
          testFrameworks: profile.testing.testFrameworks,
          ciPipelines: profile.cicd.providers,
          typeChecking: snapshot.selectedFiles.some((f) => f.path.endsWith('.ts') || f.path.endsWith('.tsx')),
          testFileCount: profile.testing.testFileCount,
          testCoverageStatus: 'UNAVAILABLE_WITHOUT_EXECUTION',
          evidenceIds: allEvidenceRecords.filter((e) => e.category === 'TESTING_FACT' || e.category === 'DEPLOYMENT_FACT').map((e) => e.id),
        },
        securityReview: modelOutput?.securityReview || profile.riskIndicators.map((r) => ({
          id: r.id,
          title: r.title,
          classification: 'CONFIRMED_STATIC_OBSERVATION',
          severity: r.severity === 'high' ? 'high' : r.severity === 'medium' ? 'medium' : 'low',
          description: r.description,
          evidenceIds: allEvidenceRecords.filter((e) => e.sourceSnippet === r.title).map((e) => e.id),
        })),
        maintainabilityDebt: modelOutput?.maintainabilityDebt || [
          {
            title: 'Static Analysis Observations',
            issue: `Measured ${profile.sourceMetrics.physicalLines} physical lines with ${profile.totalUniqueDependencies} declared dependencies.`,
            evidenceIds: allEvidenceRecords.slice(0, 2).map((e) => e.id),
          },
        ],
        improvementRoadmap: modelOutput?.improvementRoadmap || [
          {
            id: 'REC_1',
            category: 'testing',
            priority: profile.testing.testFileCount === 0 ? 'high' : 'low',
            problem: profile.testing.testFileCount === 0 ? 'No automated test files detected' : 'Maintain and expand test coverage',
            rationale: 'Automated regression testing prevents regressions during refactoring.',
            suggestedImprovement: 'Add Vitest or Jest test suite.',
            evidenceIds: allEvidenceRecords.filter((e) => e.category === 'TESTING_FACT').map((e) => e.id),
          },
        ],
      };

      // 7. Stage 7: Citation Validation
      jobManager.updateStage(analysisId, 'CITATION_VALIDATION', 90);

      const citationAudit = CitationValidator.auditReportCitations(rawReport, index, {
        repoFullName,
        commitSha,
      });

      // 8. Stage 8: Final Report Compilation
      const finalReport: RepositoryIntelligenceReport = {
        analysisId,
        repository: snapshot.identity,
        commitSha,
        snapshotId,
        modelUsed,
        promptVersion: '2.0.0',
        analyzedAt: new Date().toISOString(),
        status: modelOutput ? 'COMPLETED' : 'PARTIAL',
        ...rawReport,
        allCitedEvidence: citationAudit.resolvedEvidence,
        unsupportedOrUnavailableMetrics: profile.unsupportedOrUnavailableMetrics,
        citationAudit: {
          totalClaims: citationAudit.totalClaimsChecked,
          totalCitations: citationAudit.totalCitationsChecked,
          validCitations: citationAudit.validCitationsCount,
          rejectedCitations: citationAudit.rejectedCitationsCount,
          rejectionReasons: citationAudit.rejectionReasons,
        },
      };

      jobManager.completeJob(analysisId, finalReport);
      return { analysisId, report: finalReport };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      jobManager.failJob(job.analysisId, errorMsg);
      throw err;
    }
  }
}
