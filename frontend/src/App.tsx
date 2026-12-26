import { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Clock,
  Coins,
  Command,
  Database,
  ExternalLink,
  FolderGit2,
  KeyRound,
  LogOut,
  Server,
  Settings,
  Shield,
  Workflow,
} from 'lucide-react';
import { setCsrfToken, visionApi } from './api';
import { CommandCenter } from './pages/CommandCenter';
import { MemoryConsole } from './pages/MemoryConsole';
import { ProjectsWorkspace } from './pages/ProjectsWorkspace';
import { OrchestrationBoard } from './pages/OrchestrationBoard';
import { RegistryAudit } from './pages/RegistryAudit';
import { SchedulerOps } from './pages/SchedulerOps';
import { FinOpsModels } from './pages/FinOpsModels';
import { KnowledgeGraph } from './pages/KnowledgeGraph';
import { SettingsIntegrations } from './pages/SettingsIntegrations';

const NAV_ITEMS = [
  { id: 'overview', label: 'Command Center', icon: Activity },
  { id: 'memory', label: 'Memory & Backfill', icon: Database },
  { id: 'projects', label: 'Projects & Cortex', icon: FolderGit2 },
  { id: 'tasks', label: 'Orchestration', icon: Workflow },
  { id: 'registry', label: 'Registry & Audit', icon: Server },
  { id: 'scheduler', label: 'Scheduler & DLQ', icon: Clock },
  { id: 'finops', label: 'FinOps & Models', icon: Coins },
  { id: 'knowledge', label: 'WikiSkills & Graph', icon: BookOpen },
  { id: 'settings', label: 'Settings & Hub', icon: Settings },
] as const;

export default function App() {
  const [auth, setAuth] = useState<{
    loading: boolean;
    initialized: boolean;
    authenticated: boolean;
    active_env: 'live' | 'dev';
    keylocker_url: string;
  }>({
    loading: true,
    initialized: true,
    authenticated: false,
    active_env: 'live',
    keylocker_url: 'http://locomo-keylocker.localhost',
  });

  const [passphrase, setPassphrase] = useState('');
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [tab, setTab] = useState<string>('overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');

  const refreshAuth = async () => {
    try {
      const st = await visionApi.authStatus();
      setCsrfToken(st.csrf_token);
      setAuth({
        loading: false,
        initialized: st.initialized,
        authenticated: st.authenticated,
        active_env: st.active_env,
        keylocker_url: st.keylocker_url,
      });
    } catch {
      setAuth((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    refreshAuth();
    const onUnauth = () => {
      setCsrfToken(null);
      setAuth((prev) => ({ ...prev, authenticated: false }));
    };
    window.addEventListener('locomo-vision:unauthorized', onUnauth);
    return () => window.removeEventListener('locomo-vision:unauthorized', onUnauth);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery('');
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setAuthErr(null);
      const res: any = auth.initialized
        ? await visionApi.login(passphrase)
        : await visionApi.setup(passphrase);
      setCsrfToken(res.csrf_token);
      setPassphrase('');
      await refreshAuth();
    } catch (err: any) {
      setAuthErr(err.message || 'Autentikasi gagal');
    }
  };

  const handleSwitchEnv = async (env: 'live' | 'dev') => {
    try {
      const res = await visionApi.switchEnv(env);
      setAuth((prev) => ({ ...prev, active_env: res.active_env }));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleLogout = async () => {
    await visionApi.logout();
    setCsrfToken(null);
    await refreshAuth();
  };

  if (auth.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs text-slate-400">
        Memuat locomo.vision...
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <form
          onSubmit={handleAuthSubmit}
          className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-100">locomo.vision</h1>
              <p className="text-[11px] text-slate-400">OS Control Center · L3 Plane</p>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-300">
            {auth.initialized
              ? 'Masukkan passphrase operator lokal untuk membuka Control Center.'
              : 'Setup awal: buat passphrase operator lokal (minimal 10 karakter).'}
          </p>

          <div className="mt-3">
            <label className="block text-[11px] text-slate-400">Passphrase</label>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              autoFocus
              required
              minLength={10}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              placeholder="••••••••••••"
            />
          </div>

          {authErr && (
            <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-xs text-rose-200">
              {authErr}
            </div>
          )}

          <button
            type="submit"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
          >
            <KeyRound className="h-4 w-4" />
            {auth.initialized ? 'Masuk Control Center' : 'Simpan Passphrase & Masuk'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-900/60 md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-100">locomo.vision</div>
            <div className="text-[10px] font-mono text-slate-400">v1.0.0 · id.locomo.vision</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 space-y-2">
          <a
            href={auth.keylocker_url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300 hover:border-cyan-500/40"
          >
            <span>locomo.keylocker</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </a>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" /> Kunci Sesi
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Status Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/40 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-400 hover:border-slate-600"
            >
              <Command className="h-3.5 w-3.5" />
              <span>Quick Jump</span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">Target Kernel:</span>
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px] font-mono">
              <button
                onClick={() => handleSwitchEnv('live')}
                className={`rounded-md px-2.5 py-1 transition ${
                  auth.active_env === 'live'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                LIVE :8000
              </button>
              <button
                onClick={() => handleSwitchEnv('dev')}
                className={`rounded-md px-2.5 py-1 transition ${
                  auth.active_env === 'dev'
                    ? 'bg-amber-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                DEV :8100
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-800 px-3 py-2 md:hidden">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs ${
                tab === item.id ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 md:p-6">
          {tab === 'overview' && <CommandCenter activeEnv={auth.active_env} onNavigate={setTab} />}
          {tab === 'memory' && <MemoryConsole activeEnv={auth.active_env} />}
          {tab === 'projects' && <ProjectsWorkspace activeEnv={auth.active_env} />}
          {tab === 'tasks' && <OrchestrationBoard activeEnv={auth.active_env} />}
          {tab === 'registry' && <RegistryAudit activeEnv={auth.active_env} />}
          {tab === 'scheduler' && <SchedulerOps activeEnv={auth.active_env} />}
          {tab === 'finops' && <FinOpsModels activeEnv={auth.active_env} />}
          {tab === 'knowledge' && <KnowledgeGraph activeEnv={auth.active_env} />}
          {tab === 'settings' && <SettingsIntegrations activeEnv={auth.active_env} />}
        </main>
      </div>

      {/* Ctrl+K Command Palette */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 p-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              autoFocus
              placeholder="Lompat ke layar atau ganti environment..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
            <div className="mt-2 space-y-1">
              {NAV_ITEMS.filter((n) => n.label.toLowerCase().includes(paletteQuery.toLowerCase())).map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setTab(n.id);
                    setPaletteOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800"
                >
                  <n.icon className="h-4 w-4 text-cyan-400" />
                  <span>{n.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
