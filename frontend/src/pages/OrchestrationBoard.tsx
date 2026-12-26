import { useEffect, useState } from 'react';
import { Bot, Lock, Workflow } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function OrchestrationBoard({ activeEnv }: Props) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [locks, setLocks] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    try {
      setErr(null);
      const [t, a, l] = await Promise.all([
        visionApi.tasks(),
        visionApi.agents(),
        visionApi.locks(),
      ]);
      setTasks(t.tasks || t.data || []);
      setAgents(a.agents || a.data || []);
      setLocks(l.locks || l.active_locks || l.data || []);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [activeEnv]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Workflow className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-semibold text-slate-100">Orchestration, Worker Agents & Locks</h1>
        </div>
        <button onClick={load} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">
          Refresh
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}

      {/* Worker Agents */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {agents.map((ag: any) => (
          <div key={ag.agent_id || ag.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono font-semibold text-slate-100">
                <Bot className="h-4 w-4 text-cyan-400" /> {ag.agent_id || ag.name}
              </span>
              <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${ag.health_status === 'HEALTHY' || ag.status === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                {ag.health_status || ag.status || 'UNKNOWN'}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">{ag.description || ag.role || 'Worker Agent'}</p>
          </div>
        ))}
      </div>

      {/* Tasks Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          Task Registry ({tasks.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5">Label</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Assigned</th>
                <th className="px-4 py-2.5">Fencing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {tasks.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">Tidak ada task di registry.</td></tr>
              ) : (
                tasks.slice(0, 50).map((t: any) => (
                  <tr key={t.task_id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2 font-mono text-slate-300">{t.project_code}</td>
                    <td className="px-4 py-2 text-slate-200">{t.label}</td>
                    <td className="px-4 py-2">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">{t.status}</span>
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-400">{t.assigned_agent || t.claimed_by || '—'}</td>
                    <td className="px-4 py-2 font-mono text-slate-400">{t.fencing_token ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active File Locks */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
          <Lock className="h-4 w-4 text-amber-400" />
          <span>Active File Locks ({locks.length})</span>
        </div>
        <div className="mt-2 space-y-1.5 text-xs">
          {locks.length === 0 ? (
            <div className="text-slate-500">Tidak ada file lock aktif.</div>
          ) : (
            locks.map((lk: any, idx: number) => (
              <div key={idx} className="flex justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2 font-mono">
                <span className="text-slate-200">{lk.file_path || lk.resource_path}</span>
                <span className="text-amber-300">{lk.holder_agent || lk.agent_id}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
