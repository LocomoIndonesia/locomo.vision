import { useEffect, useState } from 'react';
import { Archive, Database, Play, RotateCcw, Search, Square, Sparkles } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function MemoryConsole({ activeEnv }: Props) {
  const [status, setStatus] = useState<any>(null);
  const [archive, setArchive] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Backfill form
  const [bfProject, setBfProject] = useState('');
  const [bfBatch, setBfBatch] = useState(16);
  const [bfMaxRows, setBfMaxRows] = useState(64);

  // Semantic debugger
  const [qProject, setQProject] = useState('locomo-factory');
  const [qText, setQText] = useState('');
  const [qResult, setQResult] = useState<any>(null);
  const [qLoading, setQLoading] = useState(false);

  const load = async () => {
    try {
      setErr(null);
      const [st, arc] = await Promise.all([
        visionApi.memoryStatus(),
        visionApi.memoryArchive(),
      ]);
      setStatus(st);
      setArchive(arc.items || []);
    } catch (e: any) {
      setErr(e.message || 'Gagal memuat status memori');
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [activeEnv]);

  const handleStartBackfill = async () => {
    try {
      setErr(null);
      setMsg(null);
      await visionApi.backfillStart({
        project_code: bfProject.trim() || null,
        batch_size: bfBatch,
        max_rows: bfMaxRows,
        sleep_ms: 50,
      });
      setMsg('Batch backfill dimulai.');
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleCancelBackfill = async () => {
    try {
      await visionApi.backfillCancel();
      setMsg('Permintaan cancel backfill dikirim.');
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleDedup = async (projectCode: string) => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      const res = await visionApi.memoryResolve({
        action: 'deduplicate',
        project_code: projectCode,
        note: 'Deduplicated via locomo.vision',
      });
      setMsg(`Dedup ${projectCode}: ${res.archived_count} baris dipindah ke arsip (batch ${res.restore_batch_id}).`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBatch = async (batchId: string) => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      const res = await visionApi.memoryRestore({ batch_id: batchId, reembed: true });
      setMsg(`Restore batch ${batchId}: ${res.restored_count} baris dipulihkan.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBuildHnsw = async () => {
    if (busy) return;
    try {
      setBusy(true);
      setErr(null);
      const res = await visionApi.buildHnswV2();
      setMsg(`HNSW v2 status: ${res.status}`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) return;
    try {
      setQLoading(true);
      setErr(null);
      const res = await visionApi.memoryQuery({ project_code: qProject, query: qText, top_k: 5 });
      setQResult(res);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setQLoading(false);
    }
  };

  const cm = status?.cognitive_memories;
  const bf = status?.backfill;
  const hnsw = status?.hnsw;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Cognitive Memory & Backfill Console</h1>
          <p className="text-xs text-slate-400">
            Cakupan `AD-015` ({status?.embedding_spec?.model || 'qwen3-embedding:0.6b'}, {status?.embedding_spec?.dim || 1024}-dim) · Rollback-Safe Soft-Delete Archive
          </p>
        </div>
        <button
          onClick={handleBuildHnsw}
          disabled={busy || hnsw?.hnsw_v2_ready}
          className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-40"
        >
          {hnsw?.hnsw_v2_ready ? 'HNSW v2 READY' : 'Build HNSW v2 Index'}
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">{msg}</div>}

      {/* Coverage Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Total Cognitive Memories</div>
          <div className="mt-1 text-2xl font-semibold text-slate-100">{cm?.total_rows?.toLocaleString() ?? '—'}</div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-cyan-400" style={{ width: `${Math.min(cm?.pct_v2 || 0, 100)}%` }} />
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{cm?.pct_v2 ?? 0}% terindeks `embedding_v2`</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">v2 vs Legacy-Only</div>
          <div className="mt-1 text-lg font-semibold text-emerald-300">{cm?.v2_rows?.toLocaleString() ?? '—'} v2</div>
          <div className="text-xs text-amber-300">{cm?.legacy_only_rows?.toLocaleString() ?? '—'} legacy (1536-dim)</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Duplikat & Soft-Delete Arsip</div>
          <div className="mt-1 text-lg font-semibold text-slate-100">{cm?.duplicate_extra_rows ?? 0} duplikat</div>
          <div className="text-xs text-slate-400">{cm?.archive_rows ?? 0} baris di `cognitive_memories_archive`</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">HNSW v2 & WikiSkills</div>
          <div className="mt-1 text-lg font-semibold text-slate-100">
            HNSW v2:{' '}
            <span className={hnsw?.hnsw_v2_ready ? 'text-emerald-400' : 'text-amber-400'}>
              {hnsw?.hnsw_v2_ready ? 'READY' : 'MISSING'}
            </span>
          </div>
          <div className="text-xs text-slate-400">
            WikiSkills: {status?.wiki_skill_embeddings?.v2_rows ?? 0}/{status?.wiki_skill_embeddings?.total_rows ?? 0}
          </div>
        </div>
      </div>

      {/* Backfill Worker Controller */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Database className="h-4 w-4 text-cyan-400" />
            <span>Single-Flight Backfill Worker</span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
              {bf?.status || 'IDLE'}
            </span>
          </div>
          {bf?.status === 'RUNNING' && (
            <div className="text-xs font-mono text-slate-300">
              {bf.processed_rows}/{bf.target_rows} ({bf.rate_rows_s} rows/s · ETA {bf.eta_s ?? '?'}s)
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] text-slate-400">Project (kosong = semua)</label>
            <input
              value={bfProject}
              onChange={(e) => setBfProject(e.target.value)}
              placeholder="locomo-factory"
              className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400">Batch Size</label>
            <input
              type="number"
              value={bfBatch}
              onChange={(e) => setBfBatch(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400">Max Rows (0=all)</label>
            <input
              type="number"
              value={bfMaxRows}
              onChange={(e) => setBfMaxRows(Number(e.target.value))}
              className="mt-1 w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
          <button
            onClick={handleStartBackfill}
            disabled={bf?.status === 'RUNNING'}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" /> Start Batch
          </button>
          <button
            onClick={handleCancelBackfill}
            disabled={bf?.status !== 'RUNNING'}
            className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" /> Cancel
          </button>
        </div>
        {bf?.last_error && <div className="mt-2 text-xs text-rose-400">Last error: {bf.last_error}</div>}
      </div>

      {/* Per-Project Breakdown */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          Breakdown Cakupan per Proyek
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5">Total</th>
                <th className="px-4 py-2.5">v2 (1024)</th>
                <th className="px-4 py-2.5">Legacy (1536)</th>
                <th className="px-4 py-2.5">% v2</th>
                <th className="px-4 py-2.5">Query Mode</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(status?.projects || []).map((p: any) => (
                <tr key={p.project_code} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2 font-mono text-slate-200">{p.project_code}</td>
                  <td className="px-4 py-2 font-mono">{p.total_rows}</td>
                  <td className="px-4 py-2 font-mono text-emerald-300">{p.v2_rows}</td>
                  <td className="px-4 py-2 font-mono text-amber-300">{p.legacy_only_rows}</td>
                  <td className="px-4 py-2 font-mono">{p.pct_v2}%</td>
                  <td className="px-4 py-2">
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${p.query_mode === 'v2' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                      {p.query_mode}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right space-x-2">
                    <button
                      onClick={() => {
                        setBfProject(p.project_code);
                        setQProject(p.project_code);
                      }}
                      className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
                    >
                      Pilih
                    </button>
                    <button
                      onClick={() => handleDedup(p.project_code)}
                      disabled={busy}
                      className="rounded border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/10 disabled:opacity-40"
                    >
                      Dedup
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Semantic Query Debugger & Soft-Delete Archive */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            <span>Semantic Query Debugger</span>
          </div>
          <form onSubmit={handleQuery} className="mt-3 flex gap-2">
            <input
              value={qProject}
              onChange={(e) => setQProject(e.target.value)}
              className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              placeholder="project_code"
            />
            <input
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              placeholder="Cari memori semantik..."
            />
            <button
              type="submit"
              disabled={qLoading}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              <Search className="h-3.5 w-3.5" /> {qLoading ? '...' : 'Cari'}
            </button>
          </form>
          {qResult && (
            <div className="mt-3 space-y-2">
              <div className="text-[11px] font-mono text-cyan-300">Mode: {qResult.embedding_mode}</div>
              {(qResult.data || []).map((hit: any, idx: number) => (
                <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Score: {Number(hit.score).toFixed(4)}</span>
                    <span className="font-mono">{hit.metadata?.agent_name || '—'}</span>
                  </div>
                  <p className="mt-1 line-clamp-3 text-slate-200">{hit.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Archive className="h-4 w-4 text-amber-400" />
            <span>Soft-Delete Archive (Rollback-Safe)</span>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {archive.length === 0 ? (
              <div className="text-xs text-slate-500">Arsip kosong.</div>
            ) : (
              archive.map((item) => (
                <div key={item.archive_id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-amber-300">
                      <span>{item.archive_reason}</span>
                      <span className="text-slate-400">{item.project_code}</span>
                    </div>
                    <p className="truncate text-slate-300">{item.content_preview}</p>
                  </div>
                  <button
                    onClick={() => handleRestoreBatch(item.restore_batch_id)}
                    disabled={busy}
                    className="flex shrink-0 items-center gap-1 rounded border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3" /> Restore Batch
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
