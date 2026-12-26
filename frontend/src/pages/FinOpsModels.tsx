import { useEffect, useState } from 'react';
import { Coins, Cpu, FlaskConical } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function FinOpsModels({ activeEnv }: Props) {
  const [finops, setFinops] = useState<any>(null);
  const [models, setModels] = useState<any>(null);
  const [testResult, setTestResult] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    try {
      setErr(null);
      const [fn, md] = await Promise.all([
        visionApi.finopsOverview(30),
        visionApi.models(),
      ]);
      setFinops(fn);
      setModels(md);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [activeEnv]);

  const handleTestModels = async () => {
    try {
      setTesting(true);
      setErr(null);
      const res = await visionApi.modelsTest();
      setTestResult(res);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setTesting(false);
    }
  };

  const summary = finops?.summary;
  const ledger = finops?.ledger?.entries || finops?.ledger?.ledger || finops?.ledger?.data || [];
  const modelList = models?.models || models?.available_models || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Coins className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-semibold text-slate-100">AI FinOps & Model Lab</h1>
        </div>
        <button
          onClick={handleTestModels}
          disabled={testing}
          className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-40"
        >
          <FlaskConical className="h-3.5 w-3.5" /> {testing ? 'Testing...' : 'Run Model Diagnostic'}
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}

      {/* FinOps Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Total Cost (Today / Window)</div>
          <div className="mt-1 text-2xl font-semibold text-slate-100">
            ${Number(summary?.total_cost_usd ?? summary?.today_cost_usd ?? 0).toFixed(4)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Total Tokens</div>
          <div className="mt-1 text-2xl font-semibold text-cyan-300">
            {(summary?.total_tokens ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Daily Budget Cap</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-300">
            {summary?.daily_budget_usd ? `$${summary.daily_budget_usd}` : 'Unbounded'}
          </div>
        </div>
      </div>

      {testResult && (
        <div className="rounded-xl border border-cyan-500/30 bg-slate-900 p-4 text-xs">
          <div className="font-semibold text-cyan-300">Model Diagnostic Result</div>
          <pre className="mt-2 max-h-48 overflow-auto text-[11px] text-slate-300">
            {JSON.stringify(testResult, null, 2)}
          </pre>
        </div>
      )}

      {/* Model Inventory */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
          <Cpu className="h-4 w-4 text-cyan-400" />
          <span>Model Engine Inventory</span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.isArray(modelList) ? (
            modelList.map((m: any, idx: number) => (
              <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs font-mono text-slate-200">
                {typeof m === 'string' ? m : `${m.provider || ''} · ${m.name || m.model || JSON.stringify(m)}`}
              </div>
            ))
          ) : (
            <pre className="text-xs text-slate-300">{JSON.stringify(models, null, 2)}</pre>
          )}
        </div>
      </div>

      {/* FinOps Ledger */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-200">
          FinOps Ledger ({ledger.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-2">Project</th>
                <th className="px-4 py-2">Provider / Model</th>
                <th className="px-4 py-2">Tokens</th>
                <th className="px-4 py-2">Cost (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {ledger.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">Belum ada catatan biaya FinOps.</td></tr>
              ) : (
                ledger.map((row: any, idx: number) => (
                  <tr key={row.id || idx}>
                    <td className="px-4 py-2 font-mono text-slate-300">{row.project_code || '—'}</td>
                    <td className="px-4 py-2 font-mono text-cyan-300">{row.provider}/{row.model}</td>
                    <td className="px-4 py-2 font-mono">{row.total_tokens ?? 0}</td>
                    <td className="px-4 py-2 font-mono">${Number(row.estimated_cost_usd || 0).toFixed(5)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
