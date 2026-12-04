import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Boxes,
  Code2,
  ExternalLink,
  FolderGit2,
  Layers,
  Network,
  Search,
  Workflow,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { getAnalysisHistory, type AnalysisHistoryItem } from '../services/historyApi';
import { buildCanonicalReport } from '../services/reportApi';

interface ArchitectureNode {
  id: string;
  label: string;
  type: string;
  details?: string;
  filePath?: string;
  evidenceIds?: string[];
}

interface ArchitectureReport {
  repository?: { fullName?: string };
  architecture?: {
    pattern?: string;
    frontendArchitecture?: string;
    backendArchitecture?: string;
    moduleBoundaries?: string[];
    couplingPoints?: string[];
  };
  components?: Array<{
    name: string;
    responsibility: string;
    filePath: string;
    evidenceIds?: string[];
  }>;
  apiSurface?: Array<{
    method: string;
    route: string;
    handlerFile: string;
  }>;
}

interface CanonicalDiagramResponse {
  architecture?: {
    diagram?: {
      nodes?: ArchitectureNode[];
      edges?: Array<{ from: string; to: string; label: string; observed: boolean }>;
      mermaidDefinition?: string;
    };
  };
}

const ArchitectureExplorerPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [analysisId, setAnalysisId] = useState<string | null>(searchParams.get('analysisId'));
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [report, setReport] = useState<ArchitectureReport | null>(null);
  const [canonicalDiagram, setCanonicalDiagram] = useState<CanonicalDiagramResponse['architecture'] | null>(null);
  const [selectedNode, setSelectedNode] = useState<ArchitectureNode | null>(null);
  const [loading, setLoading] = useState(false);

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
    setSelectedNode(null);

    Promise.all([
      apiRequest<{ success: boolean; report: ArchitectureReport }>(`/api/v1/analysis/${analysisId}/result`).catch(() => null),
      buildCanonicalReport({ analysisId }).catch(() => null),
    ])
      .then(([archRes, canonicalRes]) => {
        if (archRes?.report) {
          setReport(archRes.report);
        }
        const canReport = canonicalRes?.report as CanonicalDiagramResponse | undefined;
        if (canReport?.architecture) {
          setCanonicalDiagram(canReport.architecture);
        }
      })
      .finally(() => setLoading(false));
  }, [analysisId]);

  const arch = report?.architecture;
  const patternName = arch?.pattern || 'Not yet analyzed';
  const boundaries = arch?.moduleBoundaries || [];
  const couplingPoints = arch?.couplingPoints || [];

  // Derive real structural nodes from both discovered components and canonical diagram tiers
  const diagramNodes: ArchitectureNode[] = canonicalDiagram?.diagram?.nodes || [];
  const componentNodes: ArchitectureNode[] = (report?.components || []).map((comp, idx) => ({
    id: `comp_${idx}`,
    label: comp.name,
    type: 'Module',
    details: comp.responsibility,
    filePath: comp.filePath,
    evidenceIds: comp.evidenceIds,
  }));

  const allNodes = [...diagramNodes, ...componentNodes];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-blue-400 mb-1">
            <Network className="h-3.5 w-3.5" />
            <span>ARCHITECTURE EXPLORER</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Topology & Component Boundaries</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Repository: <span className="font-mono text-slate-200">{report?.repository?.fullName || '—'}</span> • Analysis ID:{' '}
            <span className="font-mono text-slate-300">{analysisId || 'none'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {history.length > 0 && (
            <div className="flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-slate-400" />
              <select
                value={analysisId || ''}
                onChange={(e) => setAnalysisId(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-blue-500"
              >
                {history.map((h) => (
                  <option key={h.analysisId} value={h.analysisId}>
                    {h.repoFullName} ({h.commitSha.slice(0, 7)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {analysisId && (
            <button
              onClick={() => navigate(`/evidence?analysisId=${analysisId}`)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-all"
            >
              <Search className="h-3.5 w-3.5 text-purple-400" />
              <span>Search Supporting Evidence</span>
            </button>
          )}
        </div>
      </div>

      {!analysisId ? (
        <div className="p-12 text-center rounded-2xl bg-slate-900/40 border border-slate-800 space-y-3">
          <Boxes className="h-10 w-10 mx-auto text-slate-600" />
          <p className="text-sm text-slate-300 font-medium">No repository analysis selected.</p>
          <p className="text-xs text-slate-500">Launch an analysis from the Dashboard or Workspace to inspect topology.</p>
        </div>
      ) : loading ? (
        <div className="p-12 text-center text-slate-400 text-xs font-mono">
          Loading verified architectural topology...
        </div>
      ) : (
        <>
          {/* Pattern Banner */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-950/40 via-slate-900 to-slate-950 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-mono tracking-wider text-blue-400 font-bold">
                Identified Architectural Pattern
              </span>
              <h2 className="text-xl font-bold text-white">{patternName}</h2>
              <p className="text-xs text-slate-400">
                {[arch?.frontendArchitecture, arch?.backendArchitecture].filter(Boolean).join(' • ') ||
                  'Derived from static AST dependency graph and directory topology.'}
              </p>
            </div>
            <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 px-3.5 py-1.5 rounded-xl text-blue-400 text-xs font-mono shrink-0">
              <Workflow className="h-4 w-4" />
              <span>{allNodes.length} Discovered Nodes</span>
            </div>
          </div>

          {/* Visual Component Topology Graph */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Component Topology Cards (Interactive) */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm text-white flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-blue-400" />
                  <span>Structural Components & Tiers</span>
                </h3>
                <span className="text-xs text-slate-500">Click any node to inspect anchors</span>
              </div>

              {allNodes.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800 text-xs text-slate-400">
                  No structural components extracted for this snapshot.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {allNodes.map((comp) => {
                    const isSelected = selectedNode?.id === comp.id;
                    return (
                      <div
                        key={comp.id}
                        onClick={() => setSelectedNode(comp)}
                        className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-950/50 border-blue-500/70 shadow-lg shadow-blue-500/10'
                            : 'bg-slate-900/40 hover:bg-slate-900/80 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                            {comp.type}
                          </span>
                          <ArrowRight className={`h-3 w-3 ${isSelected ? 'text-blue-400' : 'text-slate-600'}`} />
                        </div>
                        <h4 className="font-semibold text-white text-sm mb-1">{comp.label}</h4>
                        <p className="text-xs text-slate-400 mb-3 line-clamp-2">{comp.details || 'Observed component tier'}</p>
                        {comp.filePath && (
                          <div className="text-[11px] font-mono text-slate-500 truncate flex items-center gap-1">
                            <Code2 className="h-3 w-3" />
                            <span>{comp.filePath}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Module Boundaries & Coupling Points */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-3">
                  <h3 className="font-semibold text-sm text-white flex items-center gap-2">
                    <Layers className="h-4 w-4 text-purple-400" />
                    <span>Module Boundaries</span>
                  </h3>
                  {boundaries.length === 0 ? (
                    <p className="text-xs text-slate-500">No explicit boundaries recorded.</p>
                  ) : (
                    <ul className="space-y-2">
                      {boundaries.map((b, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs text-slate-300 p-2 rounded-lg bg-slate-950/60 border border-slate-850"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-400 mt-1.5 shrink-0" />
                          <span className="leading-relaxed">{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-5 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-3">
                  <h3 className="font-semibold text-sm text-white flex items-center gap-2">
                    <Network className="h-4 w-4 text-amber-400" />
                    <span>Coupling & Integration Points</span>
                  </h3>
                  {couplingPoints.length === 0 ? (
                    <p className="text-xs text-slate-500">No coupling points recorded.</p>
                  ) : (
                    <ul className="space-y-2">
                      {couplingPoints.map((c, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs text-slate-300 p-2 rounded-lg bg-slate-950/60 border border-slate-850"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                          <span className="leading-relaxed">{c}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Selected Component Inspector Panel */}
            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400" />
                <span>Component Inspector</span>
              </h3>

              <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                {selectedNode ? (
                  <div className="space-y-4">
                    <div>
                      <span className="text-[10px] uppercase font-mono text-blue-400 font-bold">
                        {selectedNode.type} Tier
                      </span>
                      <h4 className="text-lg font-bold text-white mt-1">{selectedNode.label}</h4>
                      <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                        {selectedNode.details || 'Observed component'}
                      </p>
                    </div>

                    {selectedNode.filePath && (
                      <div className="pt-3 border-t border-slate-800 space-y-2">
                        <span className="text-[10px] uppercase font-mono text-slate-400">Implementation Anchor</span>
                        <div className="p-2.5 rounded-lg bg-slate-950 font-mono text-xs text-blue-300 border border-slate-800 break-all">
                          {selectedNode.filePath}
                        </div>
                      </div>
                    )}

                    <div className="pt-2">
                      <button
                        onClick={() =>
                          navigate(
                            `/evidence?analysisId=${analysisId}&query=${encodeURIComponent(
                              selectedNode.filePath || selectedNode.label
                            )}`
                          )
                        }
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs transition-colors"
                      >
                        <span>View Supporting Evidence</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-slate-500 space-y-2">
                    <Boxes className="h-8 w-8 mx-auto text-slate-600" />
                    <p className="text-xs">Select any structural component on the left to inspect its file path and supporting evidence.</p>
                  </div>
                )}
              </div>

              {/* Mermaid Definition Preview if available */}
              {canonicalDiagram?.diagram?.mermaidDefinition && (
                <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 space-y-2">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Graph Topology (Mermaid)</span>
                  <pre className="p-3 rounded-lg bg-slate-950 text-[11px] font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                    {canonicalDiagram.diagram.mermaidDefinition}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ArchitectureExplorerPage;
