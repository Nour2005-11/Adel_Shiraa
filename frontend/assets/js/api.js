/* ==========================================================================
   ADL — HTTP client for the Laravel backend (/api/v1)
   - Bearer access token (15 min) + refresh token (7 days), refreshed automatically on 401
   - Every response is { data, meta, error }; errors are thrown as ApiError
   Base URL: <meta name="adl-api" content="..."> in index.html, or window.ADL_API_URL.
   ========================================================================== */

const configuredBase = (
  window.ADL_API_URL ||
  document.querySelector('meta[name="adl-api"]')?.content ||
  ""
).trim();
const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
// Never send production users to their own computer. The API URL must be
// explicitly configured for hosted deployments.
const BASE = (configuredBase || (isLocal ? "http://127.0.0.1:8000/api/v1" : "")).replace(/\/+$/, "");

const TOKENS_KEY = "adl.tokens";

export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || (status === 0 ? (BASE ? "تعذّر الاتصال بالخادم. قد يكون الخادم نائمًا أو غير متاح مؤقتًا." : "لم يتم ضبط رابط خادم API للإنتاج. أضيفي رابط Laravel في إعدادات النشر.") : `HTTP ${status}`));
    this.status = status;
    this.code = error?.code || (status === 0 ? "NETWORK" : `HTTP_${status}`);
    this.details = error?.details || {};
  }
}

let tokens = readTokens();
let refreshing = null;
let onUnauthorized = () => {};

function readTokens() {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) || "null");
  } catch {
    return null;
  }
}

export function setTokens(next) {
  tokens = next;
  if (next) localStorage.setItem(TOKENS_KEY, JSON.stringify(next));
  else localStorage.removeItem(TOKENS_KEY);
}

export const hasTokens = () => !!tokens?.accessToken;
export const apiBase = () => BASE;
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

async function send(method, path, body, { auth = true, raw = false } = {}) {
  if (!BASE) return { ok: false, status: 0, json: async () => null, blob: async () => null };
  const headers = { Accept: "application/json" };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (auth && tokens?.accessToken) headers.Authorization = `Bearer ${tokens.accessToken}`;
  try {
    const res = await fetch(BASE + path, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    return res;
  } catch {
    return { ok: false, status: 0, json: async () => null, blob: async () => null };
  }
}

async function refreshTokens() {
  if (!tokens?.refreshToken && !tokens?.accessToken) return false;
  refreshing ||= (async () => {
    const res = await send("POST", "/auth/refresh", tokens?.refreshToken ? { refreshToken: tokens.refreshToken } : {}, { auth: false });
    if (!res.ok) return false;
    const json = await res.json();
    setTokens({ accessToken: json.data.accessToken, refreshToken: json.data.refreshToken || tokens?.refreshToken || null });
    return true;
  })().finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

export async function request(method, path, body, opts = {}) {
  let res = await send(method, path, body, opts);
  if (res.status === 401 && opts.auth !== false && path !== "/auth/login") {
    if (await refreshTokens()) res = await send(method, path, body, opts);
    else {
      setTokens(null);
      onUnauthorized();
    }
  }
  if (opts.raw) {
    if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.error);
    return res;
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) throw new ApiError(res.status, json?.error);
  return json;
}

export const api = {
  get: (p) => request("GET", p),
  post: (p, b = {}) => request("POST", p, b),
  put: (p, b = {}) => request("PUT", p, b),
  patch: (p, b = {}) => request("PATCH", p, b),
  del: (p, b) => request("DELETE", p, b),
  /** Download a file endpoint (e.g. CSV export) with the auth header. */
  async download(path, filename) {
    const res = await request("GET", path, undefined, { raw: true });
    const blob = await res.blob();
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

/** GET every page of a paginated list endpoint. */
export async function getAll(path, pageSize = 500) {
  const sep = path.includes("?") ? "&" : "?";
  const first = await api.get(`${path}${sep}pageSize=${pageSize}&page=1`);
  const lastPage = Math.max(1, Number(first.meta?.lastPage) || 1);
  const rows = [...(first.data || [])];
  // Fetch subsequent pages in small parallel batches rather than waiting for
  // every request sequentially. Keep concurrency bounded for the free API host.
  for (let start = 2; start <= lastPage; start += 3) {
    const pages = Array.from({ length: Math.min(3, lastPage - start + 1) }, (_, i) => start + i);
    const results = await Promise.all(pages.map((page) => api.get(`${path}${sep}pageSize=${pageSize}&page=${page}`)));
    results.forEach((result) => rows.push(...(result.data || [])));
  }
  return { rows, meta: first.meta };
}
