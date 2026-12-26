import { useEffect, useState } from 'react';
import { Check, RefreshCw, Server, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function RegistryAudit({ activeEnv }: Props) {
  const [services, setServices] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [audit, setAudit] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      setErr(null);
      const [sv, mf, au] = await Promise.all([
        visionApi.registryServices(),
        visionApi.mcpManifest(),
        visionApi.registryAudit(),
      ]);
      setServices(sv.services || sv.data || []);
      setTools(mf.tools || []);
      setAudit(au);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [activeEnv]);

  const handleAction = async (slug: string, kind: 'approve' | 'sync' | 'health') => {
    try {
      setErr(null);
      if (kind === 'approve') await visionApi.registryApprove(slug);
      if (kind === 'sync') await visionApi.registrySync(slug);
      if (kind === 'health') await visionApi.registryHealth(slug);
      setMsg(`Aksi '${kind}' untuk ${slug} selesai.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const auditOk = audit?.verify?.valid;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Server className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-semibold text-slate-100">Service & MCP Registry + Audit Chain</h1>
        </div>
        <button onClick={load} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">
          Refresh
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">{msg}</div>}

      {/* Registered Services */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          OS Service Registry ({services.length})
        </div>
        <div className="divide-y divide-slate-800/70">
          {services.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">Belum ada service eksternal terdaftar.</div>
          ) : (
            services.map((s: any) => (
              <div key={s.slug} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-100">{s.slug}</span>
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${s.status === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-300' : s.status === 'QUARANTINED' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/15 text-amber-300'}`}>
                      {s.status}
                    </span>
                    <span className="text-slate-400">{s.service_kind}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    {s.base_url} · sha256: {(s.schema_sha256 || '—').slice(0, 12)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleAction(s.slug, 'health')} className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800">
                    Health
                  </button>
                  <button onClick={() => handleAction(s.slug, 'sync')} className="flex items-center gap-1 rounded border border-cyan-500/40 px-2 py-1 text-[11px] text-cyan-300 hover:bg-cyan-500/10">
                    <RefreshCw className="h-3 w-3" /> Sync
                  </button>
                  <button onClick={() => handleAction(s.slug, 'approve')} className="flex items-center gap-1 rounded border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10">
                    <Check className="h-3 w-3" /> Approve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Audit Chain & MCP Tools */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              {auditOk ? <ShieldCheck className="h-4 w-4 text-emerald-400" /> : <ShieldAlert className="h-4 w-4 text-rose-400" />}
              <span>Hash-Chained Audit (`os_audit_chain`)</span>
            </div>
            <span className={`font-mono text-xs ${auditOk ? 'text-emerald-400' : 'text-rose-400'}`}>
              {auditOk ? `VALID (${audit?.verify?.checked || 0})` : 'INVALID'}
            </span>
          </div>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
            {(audit?.audit?.events || audit?.audit?.entries || []).slice(0, 20).map((ev: any, idx: number) => (
              <div key={ev.id || idx} className="rounded border border-slate-800 bg-slate-950 p-2 text-[11px]">
                <div className="flex justify-between font-mono text-cyan-300">
                  <span>{ev.action}</span>
                  <span className="text-slate-400">{ev.actor}</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-slate-500">hash: {ev.entry_hash}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Wrench className="h-4 w-4 text-cyan-400" />
            <span>Core MCP Tools ({tools.length})</span>
          </div>
          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto">
            {tools.map((t: any) => (
              <div key={t.name} className="rounded border border-slate-800 bg-slate-950 p-2 text-xs">
                <div className="font-mono font-medium text-cyan-300">{t.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{t.description}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
