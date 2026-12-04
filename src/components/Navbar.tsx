import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  Cpu,
  FileText,
  FolderGit2,
  Github,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { getSystemHealth, type HealthResponse } from '../services/historyApi';

const Navbar = () => {
  const location = useLocation();
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        const h = await getSystemHealth();
        if (mounted) setHealth(h);
      } catch {
        if (mounted) setHealth(null);
      }
    };
    check();
    const interval = setInterval(check, 15000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const navLinks = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/repos', label: 'Repositories', icon: FolderGit2 },
    { path: '/workspace', label: 'Workspace', icon: Layers },
    { path: '/architecture', label: 'Architecture', icon: Activity },
    { path: '/evidence', label: 'Evidence', icon: Search },
    { path: '/qa', label: 'Grounded Q&A', icon: HelpCircle },
    { path: '/reports', label: 'Report Studio', icon: FileText },
    { path: '/settings', label: 'Settings', icon: Settings },
  ];

  const isModelOnline = health?.llm?.isHealthy;
  const activeModel = health?.llm?.activeModel || 'qwen3.5:4b';
  const ctx = health?.llm?.contextWindow || 8192;

  return (
    <nav className="sticky top-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800 text-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand */}
          <Link to="/" className="flex items-center space-x-2.5">
            <div className="relative p-1.5 bg-blue-600/20 border border-blue-500/30 rounded-lg">
              <Sparkles className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <span className="text-lg font-bold text-white tracking-tight flex items-center gap-1.5">
                RepoGenie
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  v1.0
                </span>
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <div className="hidden lg:flex items-center space-x-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === '/'
                  ? location.pathname === '/' || location.pathname === '/dashboard'
                  : location.pathname.startsWith(item.path);

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* System Status Badges */}
          <div className="flex items-center space-x-2.5">
            {/* Ollama Status Pill */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                isModelOnline
                  ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60'
                  : 'bg-amber-950/40 text-amber-400 border-amber-800/60'
              }`}
            >
              <div
                className={`h-1.5 w-1.5 rounded-full ${
                  isModelOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{isModelOnline ? 'Ollama: Online' : 'Ollama: Offline'}</span>
            </div>

            {/* Model Badge */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-slate-900 text-slate-300 border border-slate-800">
              <Cpu className="h-3 w-3 text-blue-400" />
              <span>{activeModel}</span>
              <span className="text-[10px] text-slate-500">({ctx} ctx)</span>
            </div>

            {/* GitHub Repo */}
            <a
              href="https://github.com/NANDANS26/RepoGenie"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub Repository"
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-md transition-colors"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
