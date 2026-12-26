import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FolderGit2, History, RotateCcw } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
  initialProject?: string;
}

export function ProjectsWorkspace({ activeEnv, initialProject = 'locomo-factory' }: Props) {
  const [projects, setProjects] = useState<any[]>([]);
  const [selected, setSelected] = useState(initialProject);
  const [cortex, setCortex] = useState<any>(null);
  const [changelog, setChangelog] = useState<any[]>([]);
  const [errors, setErrors] = useState<any>(null);
  const [backups, setBackups] = useState<any[]>([]);
  const [verifyStatus, setVerifyStatus] = useState<string>('ROADMAP');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadProjects = async () => {
    try {
      const res = await visionApi.projects();
      setProjects(res.projects || res.data || []);
    } catch {
      // handled per-project
    }
  };

  const loadWorkspace = async (code: string) => {
    if (!code) return;
    try {
      setErr(null);
      const [cx, cl, er, bk, sv] = await Promise.all([
        visionApi.projectCortex(code).catch(() => null),
        visionApi.projectChangelog(code, 25).catch(() => ({ entries: [] })),
        visionApi.projectErrors(code, 'ALL').catch(() => null),
        visionApi.projectBackups(code).catch(() => ({ backups: [] })),
        visionApi.registryServices().catch(() => ({ services: [] })),
      ]);
      setCortex(cx);
      setChangelog(cl?.entries || []);
      setErrors(er);
      setBackups(bk?.backups || []);
      const servicesList = sv?.services || sv?.data || [];
      const verifySvc = servicesList.find((s: any) => s.slug === 'verify' || s.service_id === 'id.locomo.verify');
      setVerifyStatus(verifySvc ? verifySvc.status : 'ROADMAP');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [activeEnv]);

  useEffect(() => {
    loadWorkspace(selected);
  }, [selected, activeEnv]);

  const handleResolveTask = async (taskId: string) => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      await visionApi.resolveCortexTask(selected, {
        task_id: taskId,
        action: 'remove',
        note: 'Resolved via locomo.vision',
      });
      setMsg(`Task ${taskId} dihapus dari active_tasks.`);
      await loadWorkspace(selected);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePhaseChange = async (phase: string) => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      await visionApi.projectCortexTransition(selected, { phase, status: cortex?.status || 'IDLE' });
      setMsg(`Fase diperbarui ke ${phase}.`);
      await loadWorkspace(selected);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResolveErrors = async () => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      const res = await visionApi.resolveProjectErrors(selected, 'Marked resolved via locomo.vision');
      setMsg(`Resolved ${res.resolved_db_count} open error trace.`);
      await loadWorkspace(selected);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (filename: string) => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      await visionApi.rollbackCortex(selected, filename);
      setMsg(`Rollback cortex.json dari ${filename} berhasil.`);
      await loadWorkspace(selected);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FolderGit2 className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-semibold text-slate-100">Project & Cortex Workspace</h1>
        </div>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-100"
        >
          {projects.length === 0 && <option value="locomo-factory">locomo-factory</option>}
          {projects.map((p: any) => (
            <option key={p.project_code} value={p.project_code}>
              {p.project_code}
            </option>
          ))}
        </select>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">{msg}</div>}

      {/* Traceability Chain Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-[11px] font-mono">
        <span className="text-slate-400">Traceability:</span>
        <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">{selected}</span>
        <span className="text-slate-600">→</span>
        <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-cyan-300">{cortex?.current_phase || '—'}</span>
        <span className="text-slate-600">→</span>
        <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">{cortex?.active_tasks?.length || 0} active_tasks</span>
        <span className="text-slate-600">→</span>
        <span className={`rounded px-2 py-0.5 ${verifyStatus === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
          locomo.verify: {verifyStatus}
        </span>
      </div>

      {/* Cortex Header & Phase Controls */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-400">Active Phase · Version {cortex?.version || '—'}</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-sm font-semibold text-cyan-300">
                {cortex?.current_phase || 'UNKNOWN'}
              </span>
              <span className="text-xs text-slate-400">
                Status: {cortex?.status || '—'} · Last agent: <span className="font-mono">{cortex?.last_agent || '—'}</span>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['TRIAGE', 'THINK', 'SYNC', 'ACT', 'REFLECT'].map((ph) => (
              <button
                key={ph}
                onClick={() => handlePhaseChange(ph)}
                disabled={busy}
                className={`rounded px-2.5 py-1 font-mono text-[11px] disabled:opacity-40 ${
                  cortex?.current_phase === ph
                    ? 'bg-cyan-600 text-white'
                    : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {ph}
              </button>
            ))}
          </div>
        </div>

        {/* Active Tasks */}
        <div className="mt-4 space-y-2">
          <div className="text-xs font-medium text-slate-300">Active Tasks ({cortex?.active_tasks?.length || 0})</div>
          {(cortex?.active_tasks || []).length === 0 ? (
            <div className="text-xs text-slate-500">Tidak ada active_tasks pada `cortex.json`.</div>
          ) : (
            (cortex?.active_tasks || []).map((t: any) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
                <div>
                  <span className="mr-2 font-mono text-cyan-300">{t.id}</span>
                  <span className="text-slate-200">{t.title}</span>
                  <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                    {t.status}
                  </span>
                </div>
                <button
                  onClick={() => handleResolveTask(t.id)}
                  disabled={busy}
                  className="flex shrink-0 items-center gap-1 rounded border border-emerald-500/40 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Errors & Backups */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <AlertCircle className="h-4 w-4 text-rose-400" />
              <span>Error Traces (Open: {errors?.open_count ?? 0})</span>
            </div>
            <button
              onClick={handleResolveErrors}
              disabled={busy}
              className="rounded border border-emerald-500/40 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-40"
            >
              Resolve All Open
            </button>
          </div>
          <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto font-mono text-[11px] text-slate-300">
            {(errors?.log_tail || []).slice(-10).reverse().map((line: string, i: number) => (
              <div key={i} className="rounded border border-slate-800/70 bg-slate-950 p-2 break-words">
                {line}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <History className="h-4 w-4 text-amber-400" />
            <span>Cortex Snapshots ({backups.length})</span>
          </div>
          <div className="mt-3 max-h-56 space-y-2 overflow-y-auto">
            {backups.map((b) => (
              <div key={b.filename} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                <span className="font-mono text-slate-300">{b.filename}</span>
                <button
                  onClick={() => handleRollback(b.filename)}
                  disabled={busy}
                  className="flex items-center gap-1 rounded border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-300 hover:bg-amber-500/10 disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" /> Rollback
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Changelog */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-sm font-medium text-slate-200">Changelog Terstruktur (`{selected}`)</div>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {changelog.map((c) => (
            <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span className="font-mono text-cyan-300">[{c.agent_name}]</span>
                <span>{c.created_at}</span>
              </div>
              <p className="mt-1 text-slate-200">{c.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
