import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Cpu, Database, Radio, ShieldCheck } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
  onNavigate: (tab: string) => void;
}

export function CommandCenter({ activeEnv, onNavigate }: Props) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

  const load = async () => {
    try {
      setErr(null);
      const res = await visionApi.overview();
      setData(res);
    } catch (e: any) {
      setErr(e.message || 'Gagal memuat overview');
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [activeEnv]);

  useEffect(() => {
    setEvents([]);
    setSseConnected(false);
    const es = new EventSource('/api/gateway/events/sse?project_code=__global__');
    es.onopen = () => setSseConnected(true);
    const pushEv = (e: MessageEvent) => {
      try {
        const parsed = JSON.parse(e.data);
        setEvents((prev) => [parsed, ...prev].slice(0, 40));
      } catch {
        // ignore non-json heartbeat
      }
    };
    es.onmessage = pushEv;
    for (const type of ['TOOL_CALL', 'REGISTRY', 'GRAPH_UPDATED', 'SCHEDULER_NOTIFY', 'TASK_UPDATE', 'CORTEX']) {
      es.addEventListener(type, pushEv as EventListener);
    }
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [activeEnv]);

  const ov = data?.overview;
  const kernel = ov?.kernel;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Command Center</h1>
          <p className="text-xs text-slate-400">
            Snapshot real-time kernel <span className="font-mono text-cyan-300">{kernel?.gateway_version || 'v12.5.0'}</span> ({activeEnv.toUpperCase()})
          </p>
        </div>
        <button
          onClick={load}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          Refresh Snapshot
        </button>
      </div>

      {err && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
          {err}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Kernel & Embedding (AD-015)</span>
            <Cpu className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100">
            {kernel?.embedding_model || '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Dimensi: <span className="font-mono text-cyan-300">{kernel?.embedding_dim ?? '—'}</span> · Projects:{' '}
            <span className="font-mono text-slate-200">{ov?.projects?.total ?? '—'}</span>
          </div>
        </div>

        <button
          onClick={() => onNavigate('tasks')}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-cyan-500/40"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tasks & Orchestration</span>
            <Activity className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100">
            {ov?.tasks?.active ?? '—'} Aktif
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Blocked:{' '}
            <span className={ov?.tasks?.blocked > 0 ? 'font-semibold text-rose-400' : 'text-emerald-400'}>
              {ov?.tasks?.blocked ?? 0}
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('registry')}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-cyan-500/40"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Service Registry & Audit</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100">
            {ov?.registry?.services_active ?? 0} / {ov?.registry?.services_total ?? 0} Active
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Quarantined:{' '}
            <span className={ov?.registry?.services_quarantined > 0 ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
              {ov?.registry?.services_quarantined ?? 0}
            </span>{' '}
            · Audit:{' '}
            <span className={ov?.audit?.valid ? 'text-emerald-400' : 'text-rose-400'}>
              {ov?.audit?.valid ? 'VALID' : 'CHECK'}
            </span>
          </div>
        </button>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Scheduler & FinOps Today</span>
            <Database className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100">
            ${Number(ov?.finops?.estimated_cost_today_usd || 0).toFixed(4)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Scheduler:{' '}
            <span className={ov?.scheduler?.daemon?.running ? 'text-emerald-400' : 'text-rose-400'}>
              {ov?.scheduler?.daemon?.running ? 'RUNNING' : 'STOPPED'}
            </span>{' '}
            · DLQ: <span className="font-mono">{ov?.scheduler?.jobs_dead_letter ?? 0}</span>
          </div>
        </div>
      </div>

      {/* Alert Banner if quarantined or DLQ */}
      {(ov?.registry?.services_quarantined > 0 || ov?.scheduler?.jobs_dead_letter > 0 || ov?.tasks?.blocked > 0) && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Perhatian: terdeteksi{' '}
            {ov?.registry?.services_quarantined || 0} service quarantined,{' '}
            {ov?.scheduler?.jobs_dead_letter || 0} scheduler DLQ,{' '}
            {ov?.tasks?.blocked || 0} blocked task.
          </span>
        </div>
      )}

      {/* Live SSE Stream */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Radio className={`h-4 w-4 ${sseConnected ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
            <span>Live Global Event Stream (`__global__`)</span>
          </div>
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-mono text-slate-300">
            {sseConnected ? 'SSE CONNECTED' : 'RECONNECTING...'}
          </span>
        </div>
        <div className="max-h-96 divide-y divide-slate-800/70 overflow-y-auto">
          {events.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Menunggu event masuk dari kernel `locomo.agent`...
            </div>
          ) : (
            events.map((ev, idx) => (
              <div key={ev.id || idx} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">
                    {ev.event_type}
                  </span>
                  <span className="font-mono text-slate-200">{ev.action}</span>
                  <span className="text-slate-400">· {ev.project_code}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="font-mono">{ev.source_agent}</span>
                  <span>{String(ev.created_at || '').slice(11, 19)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
