import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderGit2,
  Presentation,
  RefreshCw,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { getAnalysisHistory, type AnalysisHistoryItem } from '../services/historyApi';
import {
  buildCanonicalReport,
  downloadReportExport,
  getReportTemplates,
  type ReportCustomization,
  type ReportProfileInfo,
} from '../services/reportApi';

interface CanonicalReportUI {
  metadata: {
    title?: string;
    profile: string;
    repoFullName: string;
    modelUsed: string;
    defaultBranch: string;
    customization: ReportCustomization;
  };
  executiveSummary: {
    overview: string;
    riskPosture: string;
  };
  projectOverview: {
    purpose: string;
    measuredFilesCount: number;
    totalPhysicalLines: number;
    primaryLanguage: string;
  };
  architecture: {
    patternName: string;
    moduleBoundaries: string[];
  };
  apiSurface: {
    totalEndpoints: number;
    endpoints: Array<{ method: string; route: string; filePath: string; line: number }>;
  };
  evidenceAppendix: Array<{
    id: string;
    category: string;
    filePath: string;
    lineRange: string;
    description: string;
  }>;
}

type SectionKey =
  | 'includeExecutiveSummary'
  | 'includeArchitectureDiagram'
  | 'includeApiInventory'
  | 'includeSecurityReview'
  | 'includeMetricsCharts'
  | 'includeEvidenceAppendix';

const SECTIONS: Array<{ key: SectionKey; label: string }> = [
  { key: 'includeExecutiveSummary', label: 'Executive Summary & Posture' },
  { key: 'includeArchitectureDiagram', label: 'Architecture & Boundaries' },
  { key: 'includeApiInventory', label: 'Discovered API Surface' },
  { key: 'includeSecurityReview', label: 'Security & Reliability Findings' },
  { key: 'includeMetricsCharts', label: 'Metric Breakdown & Charts' },
  { key: 'includeEvidenceAppendix', label: 'Traceable Evidence Appendix' },
];

const ReportStudioPage = () => {
  const [searchParams] = useSearchParams();

  const [analysisId, setAnalysisId] = useState<string | null>(searchParams.get('analysisId'));
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [profiles, setProfiles] = useState<ReportProfileInfo[]>([]);
  const [themes, setThemes] = useState<Array<{ id: string; name: string; primaryColor: string; accentColor: string }>>([]);

  const [customization, setCustomization] = useState<ReportCustomization>({
    title: 'Repository Intelligence & Technical Audit Dossier',
    subtitle: 'Evidence-Backed Architectural Analysis & Engineering Evaluation',
    author: 'RepoGenie Intelligence Engine',
    organization: 'Engineering Team',
    profile: 'complete_dossier',
    theme: 'slate',
    accentColor: '#3b82f6',
    includeExecutiveSummary: true,
    includeTableOfContents: true,
    includeArchitectureDiagram: true,
    includeApiInventory: true,
    includeSecurityReview: true,
    includeMetricsCharts: true,
    includeEvidenceAppendix: true,
  });

  const [canonicalReport, setCanonicalReport] = useState<CanonicalReportUI | null>(null);
  const [building, setBuilding] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'structured' | 'markdown'>('structured');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Load initial templates and history
  useEffect(() => {
    Promise.all([getReportTemplates(), getAnalysisHistory()]).then(([templatesRes, hist]) => {
      if (templatesRes.profiles) setProfiles(templatesRes.profiles);
      if (templatesRes.themes) setThemes(templatesRes.themes);
      setHistory(hist);
      if (!analysisId && hist.length > 0) {
        setAnalysisId(hist[0].analysisId);
      }
    });
  }, [analysisId]);

  // Rebuild report when analysisId or profile changes
  const handleRebuild = useCallback(async (newCustom = customization) => {
    if (!analysisId) return;
    setBuilding(true);
    setStatusMsg(null);
    try {
      const res = await buildCanonicalReport({
        analysisId,
        customization: newCustom,
      });
      if (res.report) {
        setCanonicalReport(res.report as unknown as CanonicalReportUI);
      }
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      setStatusMsg(error || 'Failed to construct report.');
    } finally {
      setBuilding(false);
    }
  }, [analysisId, customization]);

  useEffect(() => {
    if (analysisId) {
      handleRebuild();
    }
  }, [analysisId, customization.profile, handleRebuild]);

  const handleProfileSelect = (prof: ReportProfileInfo) => {
    const updated: ReportCustomization = {
      ...customization,
      profile: prof.id as ReportCustomization['profile'],
      ...prof.defaultCustomization,
    };
    setCustomization(updated);
    handleRebuild(updated);
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'pptx' | 'json' | 'md') => {
    setExportingFormat(format);
    setStatusMsg(null);
    try {
      await downloadReportExport(format, {
        analysisId: analysisId || undefined,
        report: canonicalReport as unknown as Record<string, unknown>,
        customization,
      });
      setStatusMsg(`Successfully exported ${format.toUpperCase()} report.`);
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      setStatusMsg(error || `Failed to export ${format.toUpperCase()}`);
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <Sparkles className="h-3.5 w-3.5" />
            <span>REPORT STUDIO</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <span>Publication-Grade Document Automation</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Generate executive briefings, Word documents, PowerPoint slides, and technical dossiers backed by verified codebase evidence.
          </p>
        </div>

        {/* Repository Selector */}
        {history.length > 0 && (
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-slate-400" />
            <select
              value={analysisId || ''}
              onChange={(e) => setAnalysisId(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-emerald-500"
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

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/30 text-blue-300 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Top Template Profile Selector */}
      <div className="space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
          1. Choose Report Profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {profiles.map((prof) => {
            const isSelected = customization.profile === prof.id;
            return (
              <button
                key={prof.id}
                onClick={() => handleProfileSelect(prof)}
                className={`p-3.5 rounded-xl border text-left transition-all space-y-1.5 ${
                  isSelected
                    ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg shadow-blue-500/10'
                    : 'bg-slate-900/40 hover:bg-slate-900/80 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-white">{prof.name}</span>
                  {isSelected && <Check className="h-3 w-3 text-blue-400" />}
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2">{prof.description}</p>
                <div className="text-[10px] font-mono text-blue-400 truncate pt-1">{prof.targetAudience}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Studio Grid: Configuration on Left, Preview on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Customization Controls */}
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <h3 className="text-xs font-mono uppercase text-slate-400 font-bold flex items-center gap-2">
              <Settings2 className="h-3.5 w-3.5 text-blue-400" />
              <span>Report Options</span>
            </h3>

            {/* Custom Title */}
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 font-medium">Document Title</label>
              <input
                type="text"
                value={customization.title}
                onChange={(e) => setCustomization({ ...customization, title: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white font-mono"
              />
            </div>

            {/* Theme Selector */}
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 font-medium">Visual Theme</label>
              <div className="grid grid-cols-2 gap-2">
                {themes.map((th) => (
                  <button
                    key={th.id}
                    onClick={() => setCustomization({ ...customization, theme: th.id as ReportCustomization['theme'] })}
                    className={`px-3 py-1.5 rounded-lg border text-xs text-left font-mono truncate transition-colors ${
                      customization.theme === th.id
                        ? 'bg-slate-800 border-blue-500 text-blue-400 font-bold'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {th.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Section Inclusion Toggles */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <label className="text-[11px] text-slate-400 font-medium">Include Sections</label>

              {SECTIONS.map((sec) => (
                <label
                  key={sec.key}
                  className="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border border-slate-850 text-xs text-slate-300 cursor-pointer hover:bg-slate-950"
                >
                  <span>{sec.label}</span>
                  <input
                    type="checkbox"
                    checked={customization[sec.key]}
                    onChange={(e) =>
                      setCustomization({ ...customization, [sec.key]: e.target.checked })
                    }
                    className="rounded border-slate-700 text-blue-600 focus:ring-0 bg-slate-900 h-3.5 w-3.5"
                  />
                </label>
              ))}
            </div>

            <button
              onClick={() => handleRebuild(customization)}
              disabled={building}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
            >
              <RefreshCw className={`h-3 w-3 ${building ? 'animate-spin' : ''}`} />
              <span>Update Preview</span>
            </button>
          </div>

          {/* Export Action Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-950/40 to-slate-900 border border-blue-500/30 space-y-3">
            <h3 className="text-xs font-mono uppercase text-blue-400 font-bold flex items-center gap-2">
              <Download className="h-3.5 w-3.5" />
              <span>Publication Exporters</span>
            </h3>

            <div className="grid grid-cols-1 gap-2">
              <button
                onClick={() => handleExport('pdf')}
                disabled={!!exportingFormat}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 text-xs font-semibold transition-all"
              >
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  <span>Download Publication PDF</span>
                </div>
                <span className="text-[10px] font-mono text-red-400">A4 • Vectors</span>
              </button>

              <button
                onClick={() => handleExport('docx')}
                disabled={!!exportingFormat}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-semibold transition-all"
              >
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  <span>Download Microsoft Word (.docx)</span>
                </div>
                <span className="text-[10px] font-mono text-blue-400">Office Doc</span>
              </button>

              <button
                onClick={() => handleExport('pptx')}
                disabled={!!exportingFormat}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-all"
              >
                <div className="flex items-center gap-2">
                  <Presentation className="h-4 w-4" />
                  <span>Download PowerPoint (.pptx)</span>
                </div>
                <span className="text-[10px] font-mono text-amber-400">16:9 Deck</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => handleExport('md')}
                  disabled={!!exportingFormat}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono transition-colors"
                >
                  <FileCode className="h-3 w-3" />
                  <span>Markdown</span>
                </button>

                <button
                  onClick={() => handleExport('json')}
                  disabled={!!exportingFormat}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono transition-colors"
                >
                  <FileSpreadsheet className="h-3 w-3" />
                  <span>Raw JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Document Preview Panel */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-white flex items-center gap-2">
              <Eye className="h-4 w-4 text-emerald-400" />
              <span>Live Dossier Preview</span>
            </h3>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-850">
              <button
                onClick={() => setPreviewTab('structured')}
                className={`px-3 py-1 rounded text-xs font-mono transition-colors ${
                  previewTab === 'structured' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'
                }`}
              >
                Structured
              </button>
              <button
                onClick={() => setPreviewTab('markdown')}
                className={`px-3 py-1 rounded text-xs font-mono transition-colors ${
                  previewTab === 'markdown' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'
                }`}
              >
                Markdown
              </button>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 min-h-[500px] max-h-[800px] overflow-y-auto space-y-6">
            {building ? (
              <div className="py-24 text-center text-slate-400 text-xs font-mono">
                Assembling canonical document model...
              </div>
            ) : !canonicalReport ? (
              <div className="py-24 text-center text-slate-500 text-xs">
                Select an analysis to inspect its publication preview.
              </div>
            ) : previewTab === 'markdown' ? (
              <div className="prose prose-invert max-w-none text-xs font-mono whitespace-pre-wrap">
                {`# ${canonicalReport.metadata.customization.title}\n\n` +
                  `## Executive Summary\n${canonicalReport.executiveSummary.overview}\n\n` +
                  `## Project Overview\n${canonicalReport.projectOverview.purpose}\n\n` +
                  `## Architecture Pattern\n${canonicalReport.architecture.patternName}`}
              </div>
            ) : (
              <div className="space-y-6 text-slate-200">
                {/* Cover Header */}
                <div className="border-b border-slate-800 pb-4 space-y-2">
                  <div className="text-[10px] uppercase font-mono text-blue-400 font-bold">
                    Profile: {canonicalReport.metadata.profile.toUpperCase()}
                  </div>
                  <h2 className="text-2xl font-bold text-white">
                    {canonicalReport.metadata.customization.title}
                  </h2>
                  <p className="text-xs text-slate-400">{canonicalReport.metadata.customization.subtitle}</p>
                  <div className="flex flex-wrap gap-4 pt-2 text-[11px] font-mono text-slate-400">
                    <span>Repository: {canonicalReport.metadata.repoFullName}</span>
                    <span>•</span>
                    <span>Model: {canonicalReport.metadata.modelUsed}</span>
                    <span>•</span>
                    <span>Branch: {canonicalReport.metadata.defaultBranch}</span>
                  </div>
                </div>

                {/* Executive Summary */}
                {customization.includeExecutiveSummary && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400">
                      1. Executive Summary
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {canonicalReport.executiveSummary.overview}
                    </p>
                    <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-850 flex items-center justify-between text-xs">
                      <span className="text-slate-400">Evaluated Risk Posture:</span>
                      <span className="font-mono font-bold text-amber-400 uppercase">
                        {canonicalReport.executiveSummary.riskPosture}
                      </span>
                    </div>
                  </div>
                )}

                {/* Quantitative Metrics */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400">
                    2. Codebase Scope
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-850 text-center">
                      <div className="text-lg font-bold font-mono text-white">
                        {canonicalReport.projectOverview.measuredFilesCount}
                      </div>
                      <div className="text-[10px] text-slate-400">Analyzed Files</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-850 text-center">
                      <div className="text-lg font-bold font-mono text-white">
                        {canonicalReport.projectOverview.totalPhysicalLines.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400">Code Lines</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-850 text-center">
                      <div className="text-lg font-bold font-mono text-white">
                        {canonicalReport.projectOverview.primaryLanguage}
                      </div>
                      <div className="text-[10px] text-slate-400">Primary Tech</div>
                    </div>
                  </div>
                </div>

                {/* Architecture Topology */}
                {customization.includeArchitectureDiagram && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400">
                      3. Architecture Topology
                    </h3>
                    <p className="text-xs text-slate-300">
                      <span className="font-semibold text-white">Pattern:</span> {canonicalReport.architecture.patternName}
                    </p>
                    {canonicalReport.architecture.moduleBoundaries.length > 0 && (
                      <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside">
                        {canonicalReport.architecture.moduleBoundaries.map((b: string, i: number) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* API Surface */}
                {customization.includeApiInventory && canonicalReport.apiSurface.endpoints.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400">
                      4. API Surface ({canonicalReport.apiSurface.totalEndpoints} Endpoints)
                    </h3>
                    <div className="rounded-lg bg-slate-950 border border-slate-850 overflow-hidden">
                      <table className="w-full text-left text-[11px] font-mono">
                        <thead className="bg-slate-900 text-slate-400 border-b border-slate-850">
                          <tr>
                            <th className="p-2">Method</th>
                            <th className="p-2">Route</th>
                            <th className="p-2">File & Line</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-850 text-slate-300">
                          {canonicalReport.apiSurface.endpoints.slice(0, 5).map((ep, i: number) => (
                            <tr key={i}>
                              <td className="p-2 text-blue-400 font-bold">{ep.method}</td>
                              <td className="p-2">{ep.route}</td>
                              <td className="p-2 text-slate-500">{ep.filePath}:{ep.line}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Evidence Appendix Preview */}
                {customization.includeEvidenceAppendix && canonicalReport.evidenceAppendix.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400">
                      5. Traceable Evidence Proofs ({canonicalReport.evidenceAppendix.length} Extracted Items)
                    </h3>
                    <div className="space-y-1.5">
                      {canonicalReport.evidenceAppendix.slice(0, 3).map((ev) => (
                        <div key={ev.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-850 text-xs space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-purple-400">
                            <span>{ev.id} • {ev.category}</span>
                            <span>{ev.filePath}#L{ev.lineRange}</span>
                          </div>
                          <p className="text-slate-300 text-[11px]">{ev.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReportStudioPage;
