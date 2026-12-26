import { useEffect, useState } from 'react';
import { Clock, Play, Power } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function SchedulerOps({ activeEnv }: Props) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      setErr(null);
      const res = await visionApi.schedulerOverview(30);
      setData(res);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [activeEnv]);

  const handleRun = async (jobKey: string) => {
    try {
      setErr(null);
      await visionApi.schedulerRun(jobKey);
      setMsg(`Job '${jobKey}' dieksekusi.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleToggle = async (jobKey: string) => {
    try {
      setErr(null);
      await visionApi.schedulerToggle(jobKey);
      setMsg(`Status job '${jobKey}' diubah.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const jobs = data?.jobs?.jobs || data?.jobs?.data || [];
  const runs = data?.runs?.runs || data?.runs?.data || [];
  const daemon = data?.status;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-cyan-400" />
          <div>
            <h1 className="text-xl font-semibold text-slate-100">Scheduler & DLQ Operations</h1>
            <p className="text-xs text-slate-400">
              Daemon: <span className={daemon?.running ? 'text-emerald-400' : 'text-rose-400'}>{daemon?.running ? 'RUNNING' : 'STOPPED'}</span> · Ticks: {daemon?.ticks ?? 0}
            </p>
          </div>
        </div>
        <button onClick={load} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">
          Refresh
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">{msg}</div>}

      {/* Jobs Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          Scheduled Jobs ({jobs.length})
        </div>
        <div className="divide-y divide-slate-800/70">
          {jobs.map((j: any) => (
            <div key={j.job_key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-100">{j.job_key}</span>
                  <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${j.is_enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {j.is_enabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                  {j.last_run_status === 'DEAD_LETTER' && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">DLQ</span>
                  )}
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">
                  {j.trigger_type} ({j.cron_expr || (j.interval_seconds ? `${j.interval_seconds}s` : 'event')}) → {j.target_ref} · Last: {j.last_run_status || '—'}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleToggle(j.job_key)}
                  className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  <Power className="h-3 w-3" /> {j.is_enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  onClick={() => handleRun(j.job_key)}
                  className="flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Play className="h-3 w-3" /> Trigger Now
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Runs */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          Riwayat Eksekusi Terbaru ({runs.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-2">Job</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Started</th>
                <th className="px-4 py-2">Output / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {runs.map((r: any, idx: number) => (
                <tr key={r.id || idx} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2 font-mono text-slate-200">{r.job_key}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${r.status === 'SUCCESS' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-mono text-slate-400">{String(r.started_at || '').slice(0, 19)}</td>
                  <td className="max-w-md truncate px-4 py-2 text-slate-300">{r.error_message || r.output_summary || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
