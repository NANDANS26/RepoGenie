import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileCode,
  FileText,
  FolderGit2,
  GitBranch,
  Layers,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { getAnalysisHistory, type AnalysisHistoryItem } from '../services/historyApi';
import { buildCanonicalReport } from '../services/reportApi';
import { useAppStore } from '../store/useAppStore';

const STAGES = [
  { id: 'SNAPSHOT_VALIDATION', label: '1. Ingestion', desc: 'Pin commit SHA & redact secrets' },
  { id: 'DETERMINISTIC_EXTRACTION', label: '2. Static AST', desc: 'Parse AST & structural facts' },
  { id: 'EVIDENCE_INDEXING', label: '3. Evidence Index', desc: 'Build multi-tier evidence graph' },
  { id: 'ANALYSIS_PLANNING', label: '4. Planner', desc: 'Formulate domain reasoning slice' },
  { id: 'DOMAIN_REASONING', label: '5. Qwen Reasoning', desc: 'Local LLM architectural reasoning' },
  { id: 'CROSS_SYNTHESIS', label: '6. Synthesis', desc: 'Reconcile findings with facts' },
  { id: 'CITATION_VALIDATION', label: '7. Citation Audit', desc: 'Strict line-level verification' },
  { id: 'COMPLETED', label: '8. Intelligence Report', desc: 'Deterministic report ready' },
];

interface IntelligenceReportData {
  analysisId: string;
  repository?: { fullName?: string };
  commitSha?: string;
  status?: string;
  modelUsed?: string;
  projectUnderstanding?: { purpose?: string };
  architecture?: { pattern?: string; moduleBoundaries?: string[] };
  apiSurface?: Array<{ method: string; route: string }>;
  securityReview?: Array<{ id: string; title: string; severity: string; description: string }>;
  citationAudit?: { totalClaims: number; validCitations: number; rejectedCitations: number };
}

interface CanonicalSummaryData {
  executiveSummary?: { riskPosture?: string };
  projectOverview?: {
    measuredFilesCount?: number;
    totalDiscoveredFiles?: number;
    isPartialScan?: boolean;
    totalPhysicalLines?: number;
    primaryLanguage?: string;
  };
  architecture?: { patternName?: string };
  apiSurface?: { totalEndpoints?: number };
  risksAndSecurity?: { totalFindings?: number };
}

const WorkspacePage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { selectedRepositories } = useAppStore();

  const [analysisId, setAnalysisId] = useState<string | null>(searchParams.get('analysisId'));
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [reportData, setReportData] = useState<IntelligenceReportData | null>(null);
  const [canonicalData, setCanonicalData] = useState<CanonicalSummaryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeStage, setActiveStage] = useState('SNAPSHOT_VALIDATION');
  const [progressPercent, setProgressPercent] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load history and select latest analysis if none provided
  useEffect(() => {
    getAnalysisHistory()
      .then((hist) => {
        setHistory(hist);
        if (!analysisId && hist.length > 0) {
          const completed = hist.find((h) => h.hasResult) || hist[0];
          setAnalysisId(completed.analysisId);
        }
      })
      .catch(() => {
        // Ignore history fetch errors when backend is starting
      });
  }, [analysisId]);

  useEffect(() => {
    if (!analysisId) return;

    let isSubscribed = true;
    const fetchStatusAndResult = async () => {
      try {
        setLoading(true);
        const res = await apiRequest<{
          success: boolean;
          job?: AnalysisHistoryItem;
        }>(`/api/v1/analysis/${analysisId}`);

        if (!isSubscribed) return;

        if (res.job) {
          setActiveStage(res.job.currentStage);
          setProgressPercent(res.job.percentComplete);
        }

        // Fetch full intelligence report + canonical quantitative summary
        try {
          const [reportRes, canonicalRes] = await Promise.all([
            apiRequest<{ success: boolean; report: IntelligenceReportData }>(
              `/api/v1/analysis/${analysisId}/result`
            ),
            buildCanonicalReport({ analysisId }).catch(() => null),
          ]);
          if (isSubscribed) {
            if (reportRes.report) setReportData(reportRes.report);
            if (canonicalRes?.report) setCanonicalData(canonicalRes.report as unknown as CanonicalSummaryData);
          }
        } catch {
          // Job may still be running
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (isSubscribed) setErrorMsg(msg || 'Failed to fetch analysis state.');
      } finally {
        if (isSubscribed) setLoading(false);
      }
    };

    fetchStatusAndResult();
    const interval = setInterval(() => {
      if (progressPercent < 100) {
        fetchStatusAndResult();
      }
    }, 5000);
    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [analysisId, progressPercent]);

  const handleLaunchScan = async () => {
    const targetFullName =
      reportData?.repository?.fullName ||
      selectedRepositories[0]?.full_name ||
      'NANDANS26/RepoGenie';
    const [owner, repo] = targetFullName.split('/');
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await apiRequest<{ success: boolean; analysisId: string }>('/api/v1/analysis', {
        method: 'POST',
        body: JSON.stringify({ owner, repo }),
      });
      if (res.analysisId) {
        setAnalysisId(res.analysisId);
        navigate(`/workspace?analysisId=${res.analysisId}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg || 'Failed to initiate analysis pipeline.');
    } finally {
      setLoading(false);
    }
  };

  const currentJob = history.find((h) => h.analysisId === analysisId);
  const repoName =
    reportData?.repository?.fullName ||
    currentJob?.repoFullName ||
    selectedRepositories[0]?.full_name ||
    'No Repository Selected';
  const commitSha = reportData?.commitSha || currentJob?.commitSha || '—';

  const currentStageIndex = STAGES.findIndex((s) => s.id === activeStage);
  const physicalLines = canonicalData?.projectOverview?.totalPhysicalLines;
  const selectedFilesCount = canonicalData?.projectOverview?.measuredFilesCount;
  const totalDiscoveredFiles = canonicalData?.projectOverview?.totalDiscoveredFiles;
  const isPartialScan = canonicalData?.projectOverview?.isPartialScan;
  const archPattern =
    reportData?.architecture?.pattern ||
    canonicalData?.architecture?.patternName;
  const riskPosture = canonicalData?.executiveSummary?.riskPosture;
  const totalFindings = canonicalData?.risksAndSecurity?.totalFindings ?? reportData?.securityReview?.length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-blue-400 mb-1">
            <Layers className="h-3.5 w-3.5" />
            <span>ANALYSIS WORKSPACE</span>
          </div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <FolderGit2 className="h-6 w-6 text-blue-400" />
            <span className="font-mono">{repoName}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 mt-2 font-mono">
            <span className="flex items-center gap-1">
              <GitBranch className="h-3 w-3" />
              commit: {commitSha.length > 8 ? commitSha.slice(0, 8) : commitSha}
            </span>
            <span>•</span>
            <span className="text-slate-300">Analysis ID: {analysisId || 'none'}</span>
            {reportData?.modelUsed && (
              <>
                <span>•</span>
                <span className="text-blue-400">Model: {reportData.modelUsed}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {history.length > 0 && (
            <select
              value={analysisId || ''}
              onChange={(e) => {
                setAnalysisId(e.target.value);
                navigate(`/workspace?analysisId=${e.target.value}`);
              }}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-blue-500"
            >
              {history.map((h) => (
                <option key={h.analysisId} value={h.analysisId}>
                  {h.repoFullName} ({h.commitSha.slice(0, 7)})
                </option>
              ))}
            </select>
          )}

          <button
            onClick={handleLaunchScan}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium text-xs transition-all shadow-md shadow-blue-600/20"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{loading ? 'Analyzing...' : analysisId ? 'Re-run Analysis' : 'Start Analysis'}</span>
          </button>

          {analysisId && (
            <button
              onClick={() => navigate(`/reports?analysisId=${analysisId}`)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium text-xs transition-all"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-400" />
              <span>Export Report</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-300 text-xs flex items-center gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 8-Stage Execution Pipeline Progress Tracker */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            <h2 className="font-semibold text-sm text-white">8-Stage Intelligence Pipeline</h2>
          </div>
          <span className="font-mono text-xs text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-full border border-blue-500/20">
            {progressPercent}% Complete
          </span>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-500 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Stages Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2">
          {STAGES.map((st, idx) => {
            const isDone =
              progressPercent === 100 ||
              activeStage === 'COMPLETED' ||
              (currentStageIndex >= 0 && idx < currentStageIndex);
            const isCurrent = activeStage === st.id && progressPercent < 100;
            return (
              <div
                key={st.id}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  isCurrent
                    ? 'bg-blue-950/40 border-blue-500/50 text-white'
                    : isDone
                      ? 'bg-slate-950/40 border-slate-800/80 text-slate-300'
                      : 'bg-slate-950/20 border-slate-900 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <CheckCircle2
                    className={`h-3 w-3 ${
                      isDone ? 'text-emerald-400' : isCurrent ? 'text-blue-400 animate-pulse' : 'text-slate-600'
                    }`}
                  />
                  <span className="text-[11px] font-bold truncate">{st.label}</span>
                </div>
                <p className="text-[10px] text-slate-400 line-clamp-1">{st.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Codebase Key Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs uppercase font-medium">Indexed Code Lines</span>
            <Code2 className="h-4 w-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">
            {physicalLines !== undefined ? physicalLines.toLocaleString() : '—'}
          </div>
          <div className="text-[11px] text-slate-400">
            {physicalLines !== undefined ? 'Measured from snapshot' : 'Run or select analysis'}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs uppercase font-medium">Analyzed Files</span>
            <FileCode className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">
            {selectedFilesCount !== undefined ? selectedFilesCount : '—'}
          </div>
          <div className="text-[11px] text-slate-400">
            {isPartialScan && totalDiscoveredFiles
              ? `Partial scan: ${selectedFilesCount} of ${totalDiscoveredFiles} discovered files`
              : 'Source, route & config files'}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs uppercase font-medium">Architecture Pattern</span>
            <Activity className="h-4 w-4 text-purple-400" />
          </div>
          <div className="text-lg font-bold text-white font-mono truncate">
            {archPattern || '—'}
          </div>
          <div className="text-[11px] text-purple-400">
            {reportData?.citationAudit
              ? `${reportData.citationAudit.validCitations} verified citations`
              : 'Evidence-grounded synthesis'}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs uppercase font-medium">Risk Posture</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 font-mono">
            {riskPosture ? riskPosture.toUpperCase() : '—'}
          </div>
          <div className="text-[11px] text-slate-400">
            {totalFindings !== undefined
              ? `${totalFindings} static/security findings`
              : 'Awaiting static security audit'}
          </div>
        </div>
      </div>

      {/* Purpose Synthesis Banner */}
      {reportData?.projectUnderstanding?.purpose && (
        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 space-y-2">
          <span className="text-[10px] font-mono uppercase text-blue-400 font-bold">
            Synthesized Repository Purpose
          </span>
          <p className="text-xs text-slate-300 leading-relaxed">
            {reportData.projectUnderstanding.purpose}
          </p>
        </div>
      )}

      {/* Navigation to Specialized Explorers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => navigate(`/architecture${analysisId ? `?analysisId=${analysisId}` : ''}`)}
          className="p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800 hover:border-blue-500/40 text-left space-y-2 group transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-blue-400 uppercase">Architecture Explorer</span>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-blue-400" />
          </div>
          <h2 className="text-base font-semibold text-white">Interactive Topology Map</h2>
          <p className="text-xs text-slate-400">
            Inspect frontend components, backend endpoints, module boundaries, and coupling points.
          </p>
        </button>

        <button
          onClick={() => navigate(`/evidence${analysisId ? `?analysisId=${analysisId}` : ''}`)}
          className="p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 text-left space-y-2 group transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-purple-400 uppercase">Evidence Explorer</span>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-purple-400" />
          </div>
          <h2 className="text-base font-semibold text-white">Line-Level Evidence Index</h2>
          <p className="text-xs text-slate-400">
            Audit extracted facts, exact line numbers, source snippets, and validation confidence.
          </p>
        </button>

        <button
          onClick={() => navigate(`/qa${analysisId ? `?analysisId=${analysisId}` : ''}`)}
          className="p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 text-left space-y-2 group transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-amber-400 uppercase">Grounded Q&A</span>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-amber-400" />
          </div>
          <h2 className="text-base font-semibold text-white">Codebase Intelligence Assistant</h2>
          <p className="text-xs text-slate-400">
            Query the repository with deterministic answers backed strictly by verified citations.
          </p>
        </button>
      </div>
    </div>
  );
};

export default WorkspacePage;
