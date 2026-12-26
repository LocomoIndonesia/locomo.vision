import { useEffect, useState } from 'react';
import { KeyRound, Plug, Settings, UserCheck } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function SettingsIntegrations({ activeEnv }: Props) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [rotating, setRotating] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  const load = async () => {
    try {
      setErr(null);
      const res = await visionApi.settingsOverview();
      setData(res);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [activeEnv]);

  const handleActivatePersona = async (code: string) => {
    try {
      setErr(null);
      await visionApi.activatePersona(code);
      setMsg(`Persona '${code}' diaktifkan.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleRotatePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rotating) return;
    try {
      setRotating(true);
      setErr(null);
      setMsg(null);
      await visionApi.rotatePassphrase(curPass, newPass);
      setCurPass('');
      setNewPass('');
      setMsg('Passphrase operator berhasil dirotasi.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setRotating(false);
    }
  };

  const handleSaveConfig = async (key: string) => {
    if (savingCfg) return;
    try {
      setSavingCfg(true);
      setErr(null);
      setMsg(null);
      await visionApi.updateConfig(key, editVal);
      setEditingKey(null);
      setMsg(`Config '${key}' disimpan.`);
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSavingCfg(false);
    }
  };

  const configs = data?.configs?.configs || data?.configs?.data || [];
  const personas = data?.personas?.personas || (data?.personas?.persona ? [data.personas.persona] : []);
  const integrations = data?.integrations?.integrations || data?.integrations?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-semibold text-slate-100">Settings, Personas & Integrations</h1>
        </div>
        <button onClick={load} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">
          Refresh
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">{msg}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Global Configs */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-sm font-medium text-slate-200">Global Configs</div>
          <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
            {Array.isArray(configs) ? (
              configs.map((c: any) => {
                const key = c.key || c.config_key;
                const rawVal = c.value ?? c.config_value ?? '';
                const strVal = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
                const isEditing = editingKey === key;
                return (
                  <div key={key} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-cyan-300">{key}</span>
                      {!isEditing && (
                        <button
                          onClick={() => {
                            setEditingKey(key);
                            setEditVal(strVal);
                          }}
                          className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="mt-2 flex gap-2">
                        <input
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-100"
                        />
                        <button
                          onClick={() => handleSaveConfig(key)}
                          disabled={savingCfg}
                          className="rounded bg-cyan-600 px-2.5 py-1 text-[11px] text-white hover:bg-cyan-500 disabled:opacity-40"
                        >
                          Simpan
                        </button>
                        <button
                          onClick={() => setEditingKey(null)}
                          className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="mt-0.5 font-mono text-slate-300 break-words">{strVal}</div>
                    )}
                  </div>
                );
              })
            ) : (
              <pre className="text-xs text-slate-300">{JSON.stringify(data?.configs, null, 2)}</pre>
            )}
          </div>
        </div>

        {/* Personas & Integrations */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <UserCheck className="h-4 w-4 text-cyan-400" />
              <span>Agent Personas</span>
            </div>
            <div className="mt-3 space-y-2">
              {personas.map((p: any) => (
                <div key={p.code || p.persona_code} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                  <div>
                    <div className="font-mono text-slate-100">{p.code || p.persona_code}</div>
                    <div className="text-[11px] text-slate-400">{p.name || p.description}</div>
                  </div>
                  <button
                    onClick={() => handleActivatePersona(p.code || p.persona_code)}
                    className="rounded border border-cyan-500/40 px-2.5 py-1 text-[11px] text-cyan-300 hover:bg-cyan-500/10"
                  >
                    {p.is_active ? 'ACTIVE' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Plug className="h-4 w-4 text-amber-400" />
              <span>Integrations Hub ({integrations.length})</span>
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              {integrations.length === 0 ? (
                <div className="text-slate-500">Belum ada webhook/integrasi eksternal terdaftar.</div>
              ) : (
                integrations.map((ig: any) => (
                  <div key={ig.id || ig.service_name} className="flex justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2 font-mono">
                    <span className="text-slate-200">{ig.service_name || ig.name}</span>
                    <span className="text-emerald-300">{ig.status || 'ACTIVE'}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <form onSubmit={handleRotatePassphrase} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <KeyRound className="h-4 w-4 text-cyan-400" />
              <span>Rotasi Passphrase Operator</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="password"
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
                required
                placeholder="Passphrase saat ini"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
              <input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                required
                minLength={10}
                placeholder="Passphrase baru (min 10 char)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={rotating}
              className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 disabled:opacity-40"
            >
              {rotating ? 'Menyimpan...' : 'Simpan Passphrase Baru'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
