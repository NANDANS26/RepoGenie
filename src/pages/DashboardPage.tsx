import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  FolderGit2,
  GitBranch,
  HelpCircle,
  Play,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react';
import { getAnalysisHistory, getSystemHealth, type AnalysisHistoryItem, type HealthResponse } from '../services/historyApi';
import { useAppStore } from '../store/useAppStore';

const DashboardPage = () => {
  const navigate = useNavigate();
  const { setSelectedRepositories } = useAppStore();

  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [quickRepo, setQuickRepo] = useState('NANDANS26/RepoGenie');

  const loadData = async () => {
    setLoading(true);
    try {
      const [hist, h] = await Promise.all([
        getAnalysisHistory(),
        getSystemHealth(),
      ]);
      setHistory(hist);
      setHealth(h);
    } catch (err) {
      console.warn('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStartAnalysis = (repoName: string) => {
    const [owner, name] = repoName.split('/');
    if (owner && name) {
      setSelectedRepositories([
        {
          id: 1,
          name: name,
          full_name: repoName,
          description: 'Selected repository',
          stargazers_count: 0,
          forks_count: 0,
          language: 'TypeScript',
          updated_at: new Date().toISOString(),
          default_branch: 'main',
          html_url: `https://github.com/${repoName}`,
          created_at: new Date().toISOString(),
          size: 1024,
          open_issues_count: 0,
          topics: [],
          license: null,
          has_wiki: false,
          archived: false,
          pushed_at: new Date(),
          watchers_count: 0,
        },
      ]);
      navigate('/workspace');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero / Quick Action Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-950/60 via-slate-900 to-slate-950 border border-blue-500/20 p-8">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Deterministic Intelligence Engine v1.0</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Repository Intelligence & Verification Platform
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Extract verified architectural topology, API inventories, security postures, and traceable evidence from any codebase. Driven by local Ollama reasoning and deterministic AST static analysis.
          </p>

          {/* Quick Analyze Form */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <FolderGit2 className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={quickRepo}
                onChange={(e) => setQuickRepo(e.target.value)}
                placeholder="owner/repository (e.g. NANDANS26/RepoGenie)"
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-mono"
              />
            </div>
            <button
              onClick={() => handleStartAnalysis(quickRepo)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm transition-all shadow-lg shadow-blue-600/20"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Launch Analysis</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metrics & System Health Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase tracking-wider">Analyses Performed</span>
            <Activity className="h-4 w-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">{history.length}</div>
          <div className="text-xs text-slate-400">Stored in local cache</div>
        </div>

        {/* Metric 2 */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase tracking-wider">Active LLM Model</span>
            <Cpu className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-lg font-bold text-white font-mono truncate">
            {health?.llm?.activeModel || 'qwen3.5:4b'}
          </div>
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Local Ollama Resident ({health?.llm?.contextWindow || 8192} ctx)</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase tracking-wider">Publication Exporters</span>
            <FileText className="h-4 w-4 text-purple-400" />
          </div>
          <div className="text-lg font-bold text-white font-mono">PDF • Word • Slides</div>
          <div className="text-xs text-slate-400">Native jsPDF, docx, pptxgenjs</div>
        </div>

        {/* Metric 4 */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase tracking-wider">Privacy & Egress</span>
            <Shield className="h-4 w-4 text-blue-400" />
          </div>
          <div className="text-lg font-bold text-white font-mono">Zero Egress</div>
          <div className="text-xs text-slate-400">100% local reasoning & redaction</div>
        </div>
      </div>

      {/* Workspaces Quick-Access Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <button
          onClick={() => navigate('/architecture')}
          className="text-left p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-blue-500/40 transition-all space-y-2 group"
        >
          <div className="flex items-center justify-between">
            <Activity className="h-5 w-5 text-blue-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-blue-400 transition-colors" />
          </div>
          <h2 className="font-semibold text-white text-sm">Architecture Explorer</h2>
          <p className="text-xs text-slate-400">Interactive topology diagram and structural module boundaries.</p>
        </button>

        <button
          onClick={() => navigate('/evidence')}
          className="text-left p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-blue-500/40 transition-all space-y-2 group"
        >
          <div className="flex items-center justify-between">
            <Search className="h-5 w-5 text-purple-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-purple-400 transition-colors" />
          </div>
          <h2 className="font-semibold text-white text-sm">Evidence Explorer</h2>
          <p className="text-xs text-slate-400">Search and audit line-level code artifacts and citations.</p>
        </button>

        <button
          onClick={() => navigate('/qa')}
          className="text-left p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-blue-500/40 transition-all space-y-2 group"
        >
          <div className="flex items-center justify-between">
            <HelpCircle className="h-5 w-5 text-amber-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-amber-400 transition-colors" />
          </div>
          <h2 className="font-semibold text-white text-sm">Grounded Q&A</h2>
          <p className="text-xs text-slate-400">Ask deep architectural questions with verifiable citations.</p>
        </button>

        <button
          onClick={() => navigate('/reports')}
          className="text-left p-5 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-blue-500/40 transition-all space-y-2 group"
        >
          <div className="flex items-center justify-between">
            <FileText className="h-5 w-5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
          </div>
          <h2 className="font-semibold text-white text-sm">Report Studio</h2>
          <p className="text-xs text-slate-400">Build and export PDF, Word, PowerPoint and Markdown dossiers.</p>
        </button>
      </div>

      {/* Historical Analyses Table */}
      <div className="rounded-xl bg-slate-900/40 border border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <h2 className="font-semibold text-sm text-white">Recent Repository Analyses</h2>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded bg-slate-800/60 hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {history.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            No analyses recorded yet. Use the launcher above to analyze your first repository.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/60 text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-6 py-3">Repository</th>
                  <th className="px-6 py-3">Commit SHA</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Stage</th>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {history.slice(0, 8).map((item) => (
                  <tr key={item.analysisId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-white flex items-center gap-2">
                      <FolderGit2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                      <span className="font-mono">{item.repoFullName}</span>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-slate-400">
                      <span className="flex items-center gap-1">
                        <GitBranch className="h-3 w-3 text-slate-500" />
                        {item.commitSha.slice(0, 8)}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono ${
                          item.status === 'completed'
                            ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-800/40'
                            : item.status === 'partial'
                              ? 'bg-amber-950/50 text-amber-400 border border-amber-800/40'
                              : 'bg-blue-950/50 text-blue-400 border border-blue-800/40'
                        }`}
                      >
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {item.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-slate-400">{item.currentStage}</td>
                    <td className="px-6 py-3.5 text-slate-400">
                      {new Date(item.updatedAt || item.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right space-x-2">
                      <button
                        onClick={() => navigate(`/workspace?analysisId=${item.analysisId}`)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-[11px]"
                      >
                        Workspace
                      </button>
                      <button
                        onClick={() => navigate(`/reports?analysisId=${item.analysisId}`)}
                        className="px-2.5 py-1 rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 transition-colors text-[11px]"
                      >
                        Export Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
