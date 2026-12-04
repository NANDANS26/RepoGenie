/**
 * History & System Health API Client
 */

import { apiRequest } from './apiClient';

export interface AnalysisHistoryItem {
  analysisId: string;
  snapshotId: string;
  repoFullName: string;
  commitSha: string;
  status: string;
  currentStage: string;
  percentComplete: number;
  createdAt: string;
  updatedAt: string;
  hasResult: boolean;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  llm: {
    provider: string;
    configuredModel: string;
    activeModel: string;
    fallbackModel?: string;
    isHealthy: boolean;
    installedModels: string[];
    contextWindow: number;
  };
}

export async function getAnalysisHistory(): Promise<AnalysisHistoryItem[]> {
  const res = await apiRequest<{ success: boolean; analyses: AnalysisHistoryItem[] }>('/api/v1/history/analyses');
  return res.analyses || [];
}

export async function getSystemHealth(): Promise<HealthResponse> {
  return await apiRequest<HealthResponse>('/api/v1/health');
}

export async function purgeLocalCache(): Promise<{ success: boolean; message: string; deletedCount: number }> {
  return await apiRequest<{ success: boolean; message: string; deletedCount: number }>('/api/v1/history/cache', {
    method: 'DELETE',
  });
}
