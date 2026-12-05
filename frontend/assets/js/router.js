/* ==========================================================================
   ADL — Minimal history router (supports :params, query strings, guards)
   ========================================================================== */

const routes = [];
let notFoundHandler = null;
let afterEach = null;
// GitHub Pages does not support server rewrites. Use hash URLs there while
// retaining clean History API routes on Vercel and local servers.
const HASH_ROUTING = window.location.hostname.endsWith(".github.io");

function routeLocation() {
  if (HASH_ROUTING) {
    if (window.location.hash.startsWith("#/")) return window.location.hash.slice(1);
    return "/";
  }
  return window.location.pathname + window.location.search;
}

export function route(path, handler, meta = {}) {
  const keys = [];
  const pattern = path
    .replace(/\/:([A-Za-z0-9_]+)/g, (_, key) => {
      keys.push(key);
      return "/([^/]+)";
    })
    .replace(/\/$/, "");
  routes.push({ path, regex: new RegExp(`^${pattern || "/"}/?$`), keys, handler, meta });
}

export function setNotFound(handler) {
  notFoundHandler = handler;
}

export function onAfterEach(fn) {
  afterEach = fn;
}

export function currentPath() {
  const raw = routeLocation();
  return raw.split("?")[0].replace(/\/+$/, "") || "/";
}

export function match(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  for (const r of routes) {
    const m = clean.match(r.regex);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      return { route: r, params };
    }
  }
  return null;
}

export function navigate(to, { replace = false, scroll = true } = {}) {
  const url = new URL(to, window.location.origin);
  const next = url.pathname + url.search;
  if (HASH_ROUTING) {
    const hash = `#${next}`;
    if (window.location.hash === hash) return;
    if (replace) window.location.replace(`${window.location.pathname}${window.location.search}${hash}`);
    else window.location.hash = next;
  } else {
    if (next === window.location.pathname + window.location.search) return;
    if (replace) window.history.replaceState({}, "", next);
    else window.history.pushState({}, "", next);
    resolve();
  }
  if (scroll) window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
}

export function resolve() {
  const locationValue = routeLocation();
  const pathname = currentPath();
  const found = match(pathname);
  const queryString = locationValue.includes("?") ? locationValue.slice(locationValue.indexOf("?") + 1) : "";
  const query = Object.fromEntries(new URLSearchParams(queryString));
  const ctx = {
    path: pathname,
    query,
    params: found ? found.params : {},
    meta: found ? found.route.meta : {},
    navigate,
  };
  if (!found) {
    if (notFoundHandler) notFoundHandler(ctx);
  } else {
    found.route.handler(ctx);
  }
  if (afterEach) afterEach(ctx);
}

export function start() {
  window.addEventListener("popstate", resolve);
  if (HASH_ROUTING) window.addEventListener("hashchange", resolve);
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-link]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href || href.startsWith("http") || href.startsWith("mailto") || href.startsWith("#")) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    navigate(href);
  });
  resolve();
}

export const routeList = () => routes;
