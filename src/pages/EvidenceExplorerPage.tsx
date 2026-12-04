import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Copy,
  FileCode,
  FolderGit2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { getAnalysisHistory, type AnalysisHistoryItem } from '../services/historyApi';

interface EvidenceRecordItem {
  id: string;
  category: string;
  filePath: string;
  startLine?: number;
  endLine?: number;
  lineRange?: string;
  description: string;
  sourceSnippet?: string;
  confidence: string;
}

const EvidenceExplorerPage = () => {
  const [searchParams] = useSearchParams();

  const [analysisId, setAnalysisId] = useState<string | null>(searchParams.get('analysisId'));
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [evidenceList, setEvidenceList] = useState<EvidenceRecordItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get('query') || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    getAnalysisHistory()
      .then((hist) => {
        setHistory(hist);
        if (!analysisId && hist.length > 0) {
          const completed = hist.find((h) => h.hasResult) || hist[0];
          setAnalysisId(completed.analysisId);
        }
      })
      .catch(() => {});
  }, [analysisId]);

  useEffect(() => {
    if (!analysisId) return;
    setLoading(true);
    apiRequest<{ success: boolean; evidence: EvidenceRecordItem[] | Record<string, EvidenceRecordItem> }>(
      `/api/v1/analysis/${analysisId}/evidence`
    )
      .then((res) => {
        let list: EvidenceRecordItem[] = [];
        if (Array.isArray(res.evidence)) {
          list = res.evidence;
        } else if (res.evidence && typeof res.evidence === 'object') {
          list = Object.values(res.evidence);
        }
        setEvidenceList(list);
      })
      .catch((err: unknown) => console.warn('Could not load evidence index:', err))
      .finally(() => setLoading(false));
  }, [analysisId]);

  // Dynamically derive categories present in the dataset
  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const item of evidenceList) {
      if (item.category) unique.add(item.category);
    }
    return ['ALL', ...Array.from(unique).sort()];
  }, [evidenceList]);

  const filteredEvidence = useMemo(() => {
    let result = evidenceList;

    if (selectedCategory !== 'ALL') {
      result = result.filter(
        (e) => e.category?.toUpperCase() === selectedCategory.toUpperCase()
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (e) =>
          e.filePath?.toLowerCase().includes(q) ||
          e.description?.toLowerCase().includes(q) ||
          e.id?.toLowerCase().includes(q) ||
          (e.sourceSnippet && e.sourceSnippet.toLowerCase().includes(q))
      );
    }

    return result;
  }, [evidenceList, selectedCategory, searchQuery]);

  const formatLineRange = (item: EvidenceRecordItem): string => {
    if (item.lineRange) return item.lineRange;
    if (item.startLine !== undefined && item.endLine !== undefined) {
      return item.startLine === item.endLine ? `${item.startLine}` : `${item.startLine}-${item.endLine}`;
    }
    return '1';
  };

  const handleCopyCitation = (item: EvidenceRecordItem) => {
    const range = formatLineRange(item);
    const text = `[Evidence ${item.id}: ${item.filePath}#L${range}]`;
    navigator.clipboard.writeText(text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-purple-400 mb-1">
            <Search className="h-3.5 w-3.5" />
            <span>EVIDENCE EXPLORER</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Traceable Codebase Evidence Index
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Every technical fact extracted by the deterministic parser is indexed with verifiable line numbers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {history.length > 0 && (
            <div className="flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-slate-400" />
              <select
                value={analysisId || ''}
                onChange={(e) => {
                  setSelectedCategory('ALL');
                  setAnalysisId(e.target.value);
                }}
                className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-purple-500"
              >
                {history.map((h) => (
                  <option key={h.analysisId} value={h.analysisId}>
                    {h.repoFullName} ({h.commitSha.slice(0, 7)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <span className="text-xs font-mono bg-purple-500/10 text-purple-300 border border-purple-500/20 px-3 py-1.5 rounded-lg">
            {filteredEvidence.length} of {evidenceList.length} Artifacts
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3">
        {/* Search Input */}
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by file path, keyword, snippet, or evidence ID..."
            className="w-full pl-10 pr-4 py-2 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-purple-500 font-mono"
          />
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-mono whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-purple-600 text-white font-semibold shadow-md shadow-purple-600/20'
                  : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Evidence Cards List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs font-mono">
          Loading evidence records from local index...
        </div>
      ) : filteredEvidence.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-slate-900/30 border border-slate-800 text-slate-400 text-xs">
          No evidence records matched your search filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredEvidence.map((item) => {
            const range = formatLineRange(item);
            return (
              <div
                key={item.id}
                className="p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800 hover:border-purple-500/40 transition-all space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 font-mono text-[10px] font-bold">
                      {item.id}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                      {item.category}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-mono">
                      <ShieldCheck className="h-3 w-3" />
                      {item.confidence || 'verified'}
                    </span>
                  </div>

                  <button
                    onClick={() => handleCopyCitation(item)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono transition-colors"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedId === item.id ? 'Copied Citation!' : 'Copy Citation'}</span>
                  </button>
                </div>

                {/* Description */}
                <p className="text-sm text-slate-200 font-medium leading-relaxed">
                  {item.description}
                </p>

                {/* File Location */}
                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                  <FileCode className="h-3.5 w-3.5 text-blue-400" />
                  <span className="text-blue-300">{item.filePath}</span>
                  <span className="text-slate-500">[L{range}]</span>
                </div>

                {/* Snippet Block (if available) */}
                {item.sourceSnippet && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-850 font-mono text-xs text-slate-300 overflow-x-auto">
                    <pre className="whitespace-pre-wrap">{item.sourceSnippet}</pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EvidenceExplorerPage;
