/**
 * GitHub Ingestion and Snapshot Type Definitions
 */

export interface RepositoryIdentity {
  owner: string;
  repo: string;
  fullName: string;
  defaultBranch: string;
  resolvedRef: string;
  commitSha: string;
  isPrivate: boolean;
  description?: string;
  license?: string;
  updatedAt: string;
}

export type FileCategory =
  | 'manifest'
  | 'config'
  | 'source'
  | 'route'
  | 'model'
  | 'test'
  | 'documentation'
  | 'ci_cd'
  | 'binary_asset'
  | 'vendor_generated'
  | 'sensitive_secret'
  | 'other';

export interface DiscoveredTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
  category?: FileCategory;
  selectedForAnalysis?: boolean;
  exclusionReason?: string;
}

export interface SelectedSourceFile {
  path: string;
  sha: string;
  size: number;
  category: FileCategory;
  content: string;
  isTruncated: boolean;
  redactionsCount: number;
}

export interface IngestionStatistics {
  totalDiscoveredItems: number;
  totalFiles: number;
  totalDirectories: number;
  selectedFilesCount: number;
  selectedBytesCount: number;
  skippedFilesCount: number;
  truncatedTree: boolean;
  durationMs: number;
  isPartialScan: boolean;
}

export interface RepositorySnapshot {
  identity: RepositoryIdentity;
  commitSha: string;
  ingestedAt: string;
  tree: DiscoveredTreeItem[];
  selectedFiles: SelectedSourceFile[];
  manifests: Record<string, string>; // path -> content
  languages: Record<string, number>;
  statistics: IngestionStatistics;
  warnings: string[];
}
