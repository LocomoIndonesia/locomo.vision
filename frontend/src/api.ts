// In-memory CSRF token only (zero localStorage/sessionStorage auth persistence)
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }
  const resp = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  });
  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!resp.ok) {
    if (resp.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('locomo-vision:unauthorized'));
    }
    const msg =
      typeof data?.detail === 'string'
        ? data.detail
        : JSON.stringify(data?.detail || data || resp.statusText);
    throw new Error(msg || `HTTP ${resp.status}`);
  }
  return data as T;
}

export const visionApi = {
  authStatus: () => apiFetch<{
    initialized: boolean;
    authenticated: boolean;
    active_env: 'live' | 'dev';
    csrf_token: string | null;
    keylocker_url: string;
  }>('/api/auth/status'),
  setup: (passphrase: string) =>
    apiFetch('/api/auth/setup', { method: 'POST', body: JSON.stringify({ passphrase }) }),
  login: (passphrase: string) =>
    apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ passphrase }) }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  rotatePassphrase: (current_passphrase: string, new_passphrase: string) =>
    apiFetch('/api/auth/rotate', {
      method: 'POST',
      body: JSON.stringify({ current_passphrase, new_passphrase }),
    }),
  switchEnv: (env: 'live' | 'dev') =>
    apiFetch<{ status: string; active_env: 'live' | 'dev' }>('/api/env', {
      method: 'POST',
      body: JSON.stringify({ env }),
    }),

  overview: () => apiFetch('/api/gateway/overview'),

  memoryStatus: (projectCode?: string) =>
    apiFetch(
      projectCode
        ? `/api/gateway/memory/status?project_code=${encodeURIComponent(projectCode)}`
        : '/api/gateway/memory/status',
    ),
  backfillStatus: () => apiFetch('/api/gateway/memory/backfill/status'),
  backfillStart: (payload: {
    project_code?: string | null;
    batch_size: number;
    max_rows: number;
    sleep_ms: number;
  }) => apiFetch('/api/gateway/memory/backfill/start', { method: 'POST', body: JSON.stringify(payload) }),
  backfillCancel: () => apiFetch('/api/gateway/memory/backfill/cancel', { method: 'POST' }),
  memoryResolve: (payload: {
    action: 'deduplicate' | 'archive' | 'reembed';
    project_code?: string;
    ids?: string[];
    reason?: string;
    note?: string;
    max_rows?: number;
  }) => apiFetch('/api/gateway/memory/resolve', { method: 'POST', body: JSON.stringify(payload) }),
  memoryArchive: (projectCode?: string) =>
    apiFetch(
      projectCode
        ? `/api/gateway/memory/archive?project_code=${encodeURIComponent(projectCode)}`
        : '/api/gateway/memory/archive',
    ),
  memoryRestore: (payload: { original_ids?: string[]; batch_id?: string; reembed?: boolean }) =>
    apiFetch('/api/gateway/memory/archive/restore', { method: 'POST', body: JSON.stringify(payload) }),
  memoryQuery: (payload: { project_code: string; query: string; top_k?: number }) =>
    apiFetch('/api/gateway/memory/query', { method: 'POST', body: JSON.stringify(payload) }),
  buildHnswV2: () => apiFetch('/api/gateway/memory/index/build-hnsw-v2', { method: 'POST', body: '{}' }),

  projects: () => apiFetch('/api/gateway/projects'),
  projectCortex: (code: string) => apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/cortex`),
  projectCortexTransition: (code: string, payload: { phase: string; status?: string }) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/cortex/transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resolveCortexTask: (code: string, payload: { task_id: string; action: 'remove' | 'complete'; note?: string }) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/cortex/tasks/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  projectChangelog: (code: string, limit = 30) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/changelog?limit=${limit}`),
  projectErrors: (code: string, status = 'ALL') =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/errors?status=${encodeURIComponent(status)}`),
  resolveProjectErrors: (code: string, resolution_note: string) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/errors/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution_note }),
    }),
  projectBackups: (code: string) => apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/backups`),
  rollbackCortex: (code: string, filename: string) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/cortex/rollback`, {
      method: 'POST',
      body: JSON.stringify({ filename }),
    }),

  tasks: (projectCode?: string) =>
    apiFetch(projectCode ? `/api/gateway/tasks?project_code=${encodeURIComponent(projectCode)}` : '/api/gateway/tasks'),
  agents: () => apiFetch('/api/gateway/agents'),
  locks: () => apiFetch('/api/gateway/locks'),

  registryServices: () => apiFetch('/api/gateway/registry/services'),
  registryApprove: (slug: string) =>
    apiFetch(`/api/gateway/registry/services/${encodeURIComponent(slug)}/approve`, { method: 'POST' }),
  registrySync: (slug: string) =>
    apiFetch(`/api/gateway/registry/services/${encodeURIComponent(slug)}/sync`, { method: 'POST' }),
  registryHealth: (slug: string) =>
    apiFetch(`/api/gateway/registry/services/${encodeURIComponent(slug)}/health`, { method: 'POST' }),
  registryAudit: () => apiFetch('/api/gateway/registry/audit'),
  mcpManifest: () => apiFetch('/api/gateway/mcp/manifest'),

  schedulerOverview: (limit = 30) => apiFetch(`/api/gateway/scheduler/overview?limit=${limit}`),
  schedulerRun: (jobKey: string) =>
    apiFetch(`/api/gateway/scheduler/jobs/${encodeURIComponent(jobKey)}/run`, { method: 'POST' }),
  schedulerToggle: (jobKey: string) =>
    apiFetch(`/api/gateway/scheduler/jobs/${encodeURIComponent(jobKey)}/toggle`, { method: 'POST' }),

  finopsOverview: (limit = 40) => apiFetch(`/api/gateway/finops/overview?limit=${limit}`),
  models: () => apiFetch('/api/gateway/models'),
  modelsTest: () => apiFetch('/api/gateway/models/test', { method: 'POST' }),

  skills: (q?: string) =>
    apiFetch(q ? `/api/gateway/skills?q=${encodeURIComponent(q)}` : '/api/gateway/skills'),
  repoMap: (code: string) => apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/repo-map`),
  symbolLookup: (code: string, query: string) =>
    apiFetch(`/api/gateway/projects/${encodeURIComponent(code)}/symbol-lookup`, {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  settingsOverview: () => apiFetch('/api/gateway/settings/overview'),
  updateConfig: (key: string, config_value: string) =>
    apiFetch(`/api/gateway/configs/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ config_value }),
    }),
  activatePersona: (code: string) =>
    apiFetch(`/api/gateway/personas/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: true }),
    }),
};
