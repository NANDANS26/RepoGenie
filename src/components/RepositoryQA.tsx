import React, { useState } from 'react';
import { HelpCircle, Send, CheckCircle2, AlertTriangle, FileCode, ChevronDown, ChevronUp } from 'lucide-react';
import { askRepositoryQuestion, type QuestionResultUI } from '../services/llmApi';

interface RepositoryQAProps {
  analysisId?: string;
  repoName: string;
}

export const RepositoryQA: React.FC<RepositoryQAProps> = ({ analysisId, repoName }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QuestionResultUI | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedCitation, setExpandedCitation] = useState<string | null>(null);

  const sampleQuestions = [
    'Where are the main API routes defined?',
    'What database or ORM is configured?',
    'How is authentication handled?',
    'What are the primary architecture risks?',
  ];

  const handleAsk = async (qToAsk?: string) => {
    const q = (qToAsk || question).trim();
    if (!q) return;

    if (!analysisId) {
      setError('Please start or complete repository analysis before asking questions.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await askRepositoryQuestion(analysisId, q);
      setResult(res);
      setQuestion(q);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl text-slate-100 my-8">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
          <HelpCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Grounded Repository Q&A</h3>
          <p className="text-xs text-slate-400">
            Ask technical questions answered strictly from verified source code evidence in <span className="text-indigo-400 font-mono">{repoName}</span>
          </p>
        </div>
      </div>

      {/* Suggested Question Pills */}
      <div className="flex flex-wrap gap-2 mb-4">
        {sampleQuestions.map((sq, i) => (
          <button
            key={i}
            onClick={() => handleAsk(sq)}
            disabled={loading}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-full transition border border-slate-700 hover:border-slate-600 disabled:opacity-50"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Input bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="flex gap-2 mb-4"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about architecture, APIs, or files in ${repoName}...`}
          disabled={loading}
          className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 text-white font-medium px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 transition"
        >
          {loading ? (
            <span className="inline-block animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          Ask
        </button>
      </form>

      {loading && (
        <div className="p-3 bg-indigo-950/40 border border-indigo-800/50 rounded-lg text-indigo-200 text-xs flex items-center gap-2.5 mb-4">
          <span className="inline-block animate-spin w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full shrink-0" />
          <span>Retrieving repository evidence and synthesizing grounded response via local Ollama...</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-950/50 border border-red-800/60 rounded-lg text-red-300 text-xs flex items-center gap-2 mb-4">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Answer Area */}
      {result && (
        <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300">Answer</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 ${
                result.confidence === 'insufficient_evidence'
                  ? 'bg-amber-950/60 text-amber-400 border border-amber-800/50'
                  : result.confidence === 'inferred'
                    ? 'bg-sky-950/60 text-sky-300 border border-sky-800/50'
                    : 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/50'
              }`}
            >
              {result.confidence === 'insufficient_evidence' ? (
                <>
                  <AlertTriangle className="w-3 h-3" />
                  Insufficient Evidence
                </>
              ) : result.confidence === 'inferred' ? (
                <>
                  <AlertTriangle className="w-3 h-3" />
                  Inferred / Fallback ({result.confidence})
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  Grounded Citation ({result.confidence})
                </>
              )}
            </span>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap bg-slate-950/70 p-4 rounded-lg border border-slate-800/70">
            {result.answer}
          </p>

          {/* Citations list */}
          {result.citedEvidence && result.citedEvidence.length > 0 && (
            <div className="space-y-2 mt-3">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Verified Source Citations ({result.citedEvidence.length})
              </span>
              <div className="space-y-2">
                {result.citedEvidence.map((ev) => {
                  const isExpanded = expandedCitation === ev.id;
                  return (
                    <div
                      key={ev.id}
                      className="text-xs bg-slate-950 border border-slate-800 rounded-lg overflow-hidden transition"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedCitation(isExpanded ? null : ev.id)}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-900 transition"
                      >
                        <div className="flex items-center gap-2 text-indigo-400 font-mono">
                          <FileCode className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>{ev.filePath}:{ev.startLine}-{ev.endLine}</span>
                          <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-sans uppercase">
                            {ev.category}
                          </span>
                        </div>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                      </button>

                      {isExpanded && (
                        <div className="p-3 bg-black/40 border-t border-slate-800 space-y-2 font-mono text-[11px]">
                          <div className="text-slate-400 font-sans">{ev.description}</div>
                          <pre className="text-slate-300 bg-slate-900/90 p-2 rounded overflow-x-auto border border-slate-800/60">
                            {ev.sourceSnippet}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {result.limitations && (
            <p className="text-[11px] text-slate-400 italic mt-2">
              Note: {result.limitations}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
