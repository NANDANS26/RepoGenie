/**
 * Advanced Repository Intelligence Data Models & Result Schemas
 */

import type { EvidenceRecord } from '../evidence/types.ts';
import type { RepositoryIdentity } from '../github/types.ts';

export type ClaimType = 'FACT' | 'INFERENCE' | 'RECOMMENDATION' | 'UNKNOWN' | 'NOT_ASSESSED';

export interface VerifiedFinding {
  id: string;
  domain: string;
  claimType: ClaimType;
  title: string;
  description: string;
  evidenceIds: string[];
  citedEvidence?: EvidenceRecord[];
  confidence: 'verified' | 'high' | 'inferred' | 'unknown';
  limitations?: string;
}

export interface SecurityObservation {
  id: string;
  title: string;
  classification:
    | 'CONFIRMED_STATIC_OBSERVATION'
    | 'POTENTIAL_RISK'
    | 'REQUIRES_DYNAMIC_VERIFICATION'
    | 'NOT_ASSESSED';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  description: string;
  evidenceIds: string[];
  affectedFile?: string;
  remediation?: string;
}

export interface TechnicalRecommendation {
  id: string;
  category: 'security' | 'architecture' | 'testing' | 'quality' | 'performance';
  priority: 'high' | 'medium' | 'low';
  problem: string;
  rationale: string;
  suggestedImprovement: string;
  evidenceIds: string[];
}

export interface RepositoryIntelligenceReport {
  analysisId: string;
  repository: RepositoryIdentity;
  commitSha: string;
  snapshotId: string;
  modelUsed: string;
  promptVersion: string;
  analyzedAt: string;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';

  // 11 Analysis Domains
  projectUnderstanding: {
    purpose: string;
    capabilities: string[];
    implementedFeatures: string[];
    readmePromisesVersusReality: string;
    evidenceIds: string[];
  };
  architecture: {
    pattern: string;
    frontendArchitecture?: string;
    backendArchitecture?: string;
    moduleBoundaries: string[];
    couplingPoints: string[];
    evidenceIds: string[];
  };
  components: Array<{
    name: string;
    responsibility: string;
    filePath: string;
    exports: string[];
    evidenceIds: string[];
  }>;
  dataFlows: Array<{
    flowName: string;
    entryPoint: string;
    processingSteps: string[];
    destination?: string;
    evidenceIds: string[];
  }>;
  apiSurface: Array<{
    method: string;
    route: string;
    handlerFile: string;
    hasAuth: boolean;
    evidenceIds: string[];
  }>;
  dataLayer: {
    technologies: string[];
    models: string[];
    schemas: string[];
    migrationsPresent: boolean;
    evidenceIds: string[];
  };
  dependencyAnalysis: {
    coreLibraries: string[];
    frameworks: string[];
    externalIntegrations: string[];
    evidenceIds: string[];
  };
  engineeringPractices: {
    testFrameworks: string[];
    ciPipelines: string[];
    typeChecking: boolean;
    testFileCount: number;
    testCoverageStatus: 'UNAVAILABLE_WITHOUT_EXECUTION';
    evidenceIds: string[];
  };
  securityReview: SecurityObservation[];
  maintainabilityDebt: Array<{
    title: string;
    issue: string;
    filePath?: string;
    evidenceIds: string[];
  }>;
  improvementRoadmap: TechnicalRecommendation[];

  // Citations & Provenance
  allCitedEvidence: Record<string, EvidenceRecord>;
  unsupportedOrUnavailableMetrics: string[];
  citationAudit: {
    totalClaims: number;
    totalCitations: number;
    validCitations: number;
    rejectedCitations: number;
    rejectionReasons: string[];
  };
}

export type JobStage =
  | 'SNAPSHOT_VALIDATION'
  | 'DETERMINISTIC_EXTRACTION'
  | 'EVIDENCE_INDEXING'
  | 'ANALYSIS_PLANNING'
  | 'DOMAIN_REASONING'
  | 'SYNTHESIS'
  | 'CITATION_VALIDATION'
  | 'COMPLETED'
  | 'FAILED';

export interface AnalysisJob {
  analysisId: string;
  snapshotId: string;
  repoFullName: string;
  commitSha: string;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed';
  currentStage: JobStage;
  percentComplete: number;
  createdAt: string;
  updatedAt: string;
  error?: string;
  result?: RepositoryIntelligenceReport;
}

export interface QuestionResult {
  questionId: string;
  analysisId: string;
  snapshotId: string;
  question: string;
  answer: string;
  confidence: 'verified' | 'high' | 'inferred' | 'insufficient_evidence';
  citedEvidence: EvidenceRecord[];
  limitations?: string;
  createdAt: string;
}
