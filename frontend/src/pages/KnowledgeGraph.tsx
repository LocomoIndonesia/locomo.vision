import { useEffect, useState } from 'react';
import { BookOpen, Code2, Search } from 'lucide-react';
import { visionApi } from '../api';

interface Props {
  activeEnv: 'live' | 'dev';
}

export function KnowledgeGraph({ activeEnv }: Props) {
  const [skills, setSkills] = useState<any[]>([]);
  const [skillQuery, setSkillQuery] = useState('');
  const [projectCode, setProjectCode] = useState('locomo-factory');
  const [repoMap, setRepoMap] = useState<string>('');
  const [symbolQ, setSymbolQ] = useState('');
  const [symbolHits, setSymbolHits] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const loadSkills = async (q?: string) => {
    try {
      setErr(null);
      const res = await visionApi.skills(q);
      setSkills(res.skills || res.results || res.data || []);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const loadRepoMap = async () => {
    try {
      setErr(null);
      const res = await visionApi.repoMap(projectCode);
      setRepoMap(res.repo_map || '');
    } catch (e: any) {
      setRepoMap('');
      setErr(e.message);
    }
  };

  useEffect(() => {
    loadSkills();
    loadRepoMap();
  }, [activeEnv]);

  const handleSymbolLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symbolQ.trim()) return;
    try {
      setErr(null);
      const res = await visionApi.symbolLookup(projectCode, symbolQ.trim());
      setSymbolHits(res.matches || res.results || res.symbols || []);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-cyan-400" />
        <h1 className="text-xl font-semibold text-slate-100">WikiSkills & Code Graph Explorer</h1>
      </div>

      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{err}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* WikiSkills */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-sm font-medium text-slate-200">WikiSkills Catalog ({skills.length})</div>
          <div className="mt-2 flex gap-2">
            <input
              value={skillQuery}
              onChange={(e) => setSkillQuery(e.target.value)}
              placeholder="Cari skill..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              onClick={() => loadSkills(skillQuery)}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <Search className="h-3.5 w-3.5" /> Cari
            </button>
          </div>
          <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
            {skills.map((s: any) => (
              <div key={s.slug || s.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-mono font-medium text-cyan-300">{s.slug}</span>
                  <span className="text-[11px] text-slate-400">{s.category}</span>
                </div>
                <div className="mt-0.5 text-slate-200">{s.title}</div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{s.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Code Graph & Symbol Lookup */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Code2 className="h-4 w-4 text-cyan-400" />
              <span>Repo-Map & Symbol Lookup</span>
            </div>
            <div className="flex gap-2">
              <input
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-100"
              />
              <button onClick={loadRepoMap} className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800">
                Load Map
              </button>
            </div>
          </div>

          <form onSubmit={handleSymbolLookup} className="flex gap-2">
            <input
              value={symbolQ}
              onChange={(e) => setSymbolQ(e.target.value)}
              placeholder="Cari symbol (mis. update_cortex_state)..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100"
            />
            <button type="submit" className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500">
              Lookup
            </button>
          </form>

          {symbolHits.length > 0 && (
            <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2 text-[11px] font-mono">
              {symbolHits.map((h: any, idx: number) => (
                <div key={idx} className="text-cyan-300">
                  {h.file || h.path}:{h.line || '?'} — <span className="text-slate-200">{h.name || h.symbol}</span>
                </div>
              ))}
            </div>
          )}

          <pre className="max-h-64 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] text-slate-300">
            {repoMap || 'repo-map.txt belum tersedia untuk proyek ini.'}
          </pre>
        </div>
      </div>
    </div>
  );
}
