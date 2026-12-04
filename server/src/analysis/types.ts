/**
 * Canonical Repository Profile and Deterministic Analysis Types
 */

import type { RepositoryIdentity } from '../github/types.ts';

export type FindingConfidence = 'verified' | 'high' | 'inferred' | 'unknown';

export interface AnalysisEvidence {
  filePath: string;
  findingType: string;
  description: string;
  confidence: FindingConfidence;
  lineStart?: number;
  lineEnd?: number;
  snippet?: string;
}

export interface SourceMetrics {
  totalFilesMeasured: number;
  totalSourceBytes: number;
  physicalLines: number;
  nonEmptyLines: number;
  blankLines: number;
  commentLinesEstimated?: number;
  filesByLanguage: Record<string, number>;
  linesByLanguage: Record<string, number>;
  measurementMethodology: string;
}

export interface DependencyEntry {
  name: string;
  version?: string;
  isDev: boolean;
  ecosystem: 'npm' | 'pypi' | 'go' | 'cargo' | 'maven' | 'composer' | 'other';
  sourceManifest: string;
}

export interface ManifestAnalysis {
  manifestPath: string;
  ecosystem: string;
  directDependencies: DependencyEntry[];
  devDependencies: DependencyEntry[];
  totalDependencies: number;
  lockfilePresent: boolean;
  lockfilePath?: string;
  scriptsConfigured?: Record<string, string>;
}

export interface DetectedFramework {
  name: string;
  category: 'frontend' | 'backend' | 'fullstack' | 'testing' | 'mobile' | 'cli' | 'desktop';
  confidence: FindingConfidence;
  evidence: AnalysisEvidence[];
}

export interface DiscoveredRoute {
  httpMethod: string;
  path: string;
  sourceFile: string;
  handlerName?: string;
  lineStart?: number;
  extractionMethod: 'framework_ast' | 'pattern_match' | 'manifest_route';
  confidence: FindingConfidence;
}

export interface DataLayerFindings {
  databasesDetected: string[];
  ormsDetected: string[];
  schemaFiles: string[];
  migrationFiles: string[];
  evidence: AnalysisEvidence[];
}

export interface TestingFindings {
  testFrameworks: string[];
  testFileCount: number;
  testDirectories: string[];
  testScriptsConfigured: string[];
  testScriptsDetailed?: Array<{ script: string; manifestPath: string }>;
  testConfigDiscovered: boolean;
  // Explicitly note that test coverage requires test execution, not static inspection
  testCoverage: null;
  coverageStatus: 'UNAVAILABLE_WITHOUT_EXECUTION';
  evidence: AnalysisEvidence[];
}

export interface CICDFindings {
  providers: string[];
  workflowFiles: string[];
  hasDockerfile: boolean;
  hasDockerCompose: boolean;
  hasFirebase: boolean;
  hasVercel: boolean;
  evidence: AnalysisEvidence[];
}

export interface RiskIndicator {
  id: string;
  category: 'security' | 'quality' | 'testing' | 'maintenance' | 'architecture';
  severity: 'high' | 'medium' | 'low' | 'info';
  title: string;
  description: string;
  evidenceSource?: string;
  confidence: FindingConfidence;
}

export interface CanonicalRepositoryProfile {
  identity: RepositoryIdentity;
  commitSha: string;
  analyzedAt: string;
  sourceMetrics: SourceMetrics;
  manifests: ManifestAnalysis[];
  totalUniqueDependencies: number;
  frameworks: DetectedFramework[];
  routes: DiscoveredRoute[];
  dataLayer: DataLayerFindings;
  testing: TestingFindings;
  cicd: CICDFindings;
  riskIndicators: RiskIndicator[];
  evidenceReferences: AnalysisEvidence[];
  unsupportedOrUnavailableMetrics: string[];
}
