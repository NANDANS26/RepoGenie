import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HelpCircle, FolderGit2 } from 'lucide-react';
import { RepositoryQA } from '../components/RepositoryQA';
import { getAnalysisHistory, type AnalysisHistoryItem } from '../services/historyApi';
import { useAppStore } from '../store/useAppStore';

const RepositoryQAPage = () => {
  const [searchParams] = useSearchParams();
  const { selectedRepositories } = useAppStore();

  const [analysisId, setAnalysisId] = useState<string | null>(searchParams.get('analysisId'));
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);

  useEffect(() => {
    getAnalysisHistory().then((hist) => {
      setHistory(hist);
      if (!analysisId && hist.length > 0) {
        setAnalysisId(hist[0].analysisId);
      }
    });
  }, [analysisId]);

  const currentJob = history.find((h) => h.analysisId === analysisId);
  const repoName = currentJob?.repoFullName || selectedRepositories[0]?.full_name || 'NANDANS26/RepoGenie';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-amber-400 mb-1">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>GROUNDED REPOSITORY Q&A</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <span>Evidence-Backed Codebase Intelligence</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Answers are strictly synthesized by Qwen 3.5 over extracted AST facts and line-level code citations.
          </p>
        </div>

        {/* Repository / Analysis Selector */}
        {history.length > 1 && (
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-slate-400" />
            <select
              value={analysisId || ''}
              onChange={(e) => setAnalysisId(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-amber-500"
            >
              {history.map((h) => (
                <option key={h.analysisId} value={h.analysisId}>
                  {h.repoFullName} ({h.commitSha.slice(0, 7)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Grounded QA Component */}
      <RepositoryQA analysisId={analysisId || undefined} repoName={repoName} />
    </div>
  );
};

export default RepositoryQAPage;
