import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  HardDrive,
  RefreshCw,
  Server,
  Shield,
  Trash2,
} from 'lucide-react';
import { getSystemHealth, purgeLocalCache, type HealthResponse } from '../services/historyApi';

const SettingsPage = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    try {
      const h = await getSystemHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  const handlePurgeCache = async () => {
    if (!window.confirm('Are you sure you want to purge all local cached analyses and snapshots?')) {
      return;
    }
    setPurging(true);
    setMessage(null);
    try {
      const res = await purgeLocalCache();
      setMessage(res.message);
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      setMessage(error || 'Failed to purge cache.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between pb-6 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">System & Engine Settings</h1>
          <p className="text-xs text-slate-400 mt-1">
            Local Ollama runtime configuration, memory allocations, and disk cache management.
          </p>
        </div>
        <button
          onClick={fetchHealth}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono transition-colors"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Status</span>
        </button>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-500/30 text-blue-300 text-xs">
          {message}
        </div>
      )}

      {/* Grid: Ollama Status & Model Configuration */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Ollama Engine Status */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Server className="h-5 w-5 text-blue-400" />
              <h2 className="font-semibold text-white text-sm">Ollama Inference Runtime</h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border ${
                health?.llm?.isHealthy
                  ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60'
                  : 'bg-amber-950/40 text-amber-400 border-amber-800/60'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${health?.llm?.isHealthy ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {health?.llm?.isHealthy ? 'Connected (127.0.0.1:11434)' : 'Offline / Unreachable'}
            </span>
          </div>

          <div className="space-y-3 pt-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-800/80">
              <span className="text-slate-400">Endpoint Binding:</span>
              <span className="font-mono text-slate-200">http://127.0.0.1:11434</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/80">
              <span className="text-slate-400">LLM Provider:</span>
              <span className="font-mono text-slate-200">{health?.llm?.provider || 'ollama'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/80">
              <span className="text-slate-400">Active Model:</span>
              <span className="font-mono text-blue-400 font-bold">{health?.llm?.activeModel || 'qwen3.5:4b'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Allocated Context Window:</span>
              <span className="font-mono text-emerald-400 font-bold">
                {health?.llm?.contextWindow || 8192} tokens
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Privacy & Sandbox Boundaries */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-emerald-400" />
            <h2 className="font-semibold text-white text-sm">Security & Privacy Guardrails</h2>
          </div>

          <div className="space-y-3 pt-2 text-xs text-slate-300">
            <div className="flex items-start gap-2 p-2 rounded-lg bg-slate-950/60 border border-slate-850">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Zero External Egress:</span> All repository reasoning and synthesis run locally on your machine via Ollama.
              </div>
            </div>

            <div className="flex items-start gap-2 p-2 rounded-lg bg-slate-950/60 border border-slate-850">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Reasoning Token Privacy:</span> Internal chain-of-thought tokens (<code className="text-blue-400">message.thinking</code>) are stripped and never persisted.
              </div>
            </div>

            <div className="flex items-start gap-2 p-2 rounded-lg bg-slate-950/60 border border-slate-850">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Secret Scanner & Redactor:</span> API keys, JWT tokens, and private keys are redacted before AST indexing.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Disk Cache Management */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-purple-400" />
            <div>
              <h2 className="font-semibold text-white text-sm">Local Storage & Evidence Cache</h2>
              <p className="text-xs text-slate-400">Directory: <code className="text-slate-300 font-mono">.repogenie_cache/</code></p>
            </div>
          </div>

          <button
            onClick={handlePurgeCache}
            disabled={purging}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-xs font-semibold transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{purging ? 'Purging...' : 'Purge All Local Cache'}</span>
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          RepoGenie stores immutable repository snapshots, AST fact indexes, and analysis job summaries in your local workspace. Purging clears cached runs safely without affecting your source files.
        </p>
      </div>
    </div>
  );
};

export default SettingsPage;
