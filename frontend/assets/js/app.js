/* ==========================================================================
   ADL — Application shell, navigation and route wiring
   ========================================================================== */
import { t, setLang, getLang, toggleLang, onLangChange, applyDocumentLang } from "./i18n.js";
import { icon, h, qs, qsa, toast } from "./ui.js";
import { sessionUser, setSession, ROLES, KPI, orgName } from "./data.js";
import { route, setNotFound, start, navigate, currentPath, onAfterEach, match, resolve } from "./router.js";
import { ensureFor, invalidate, logout } from "./store.js";
import { setUnauthorizedHandler, hasTokens } from "./api.js";

import * as welcome from "./pages/welcome.js";
import * as auth from "./pages/auth.js";
import * as dashboard from "./pages/dashboard.js";
import * as households from "./pages/households.js";
import * as aid from "./pages/aid.js";
import * as distributions from "./pages/distributions.js";
import * as duplicates from "./pages/duplicates.js";
import * as priority from "./pages/priority.js";
import * as coverage from "./pages/coverage.js";
import * as notifications from "./pages/notifications.js";
import * as reports from "./pages/reports.js";
import * as admin from "./pages/admin.js";
import * as states from "./pages/states.js";

const root = qs("#app");

/* --------------------------------- Access -------------------------------- */
/* Mirrors the backend's route permissions (SRS §9.4); the API enforces them regardless. */
const ALL = Object.keys(ROLES);

const ACCESS = {
  "/dashboard": ALL,
  "/households": ["super_admin", "org_admin", "manager", "reviewer", "field_officer", "distribution_officer"],
  "/households/new": ["super_admin", "org_admin", "reviewer", "field_officer"],
  "/households/:id": ["super_admin", "org_admin", "manager", "reviewer", "field_officer", "distribution_officer"],
  "/aid": ["super_admin", "org_admin", "manager", "reviewer", "distribution_officer", "field_officer"],
  "/distributions": ["super_admin", "org_admin", "manager", "distribution_officer"],
  "/distributions/new": ["super_admin", "org_admin", "manager"],
  "/distributions/:id/schedule": ["super_admin", "org_admin", "manager"],
  "/distributions/:id/today": ["super_admin", "org_admin", "distribution_officer"],
  "/duplicates": ["super_admin", "reviewer"],
  "/duplicates/:id": ["super_admin", "reviewer"],
  "/priority": ["super_admin", "org_admin", "manager", "reviewer", "field_officer"],
  "/priority/:householdId": ["super_admin", "org_admin", "manager", "reviewer", "field_officer"],
  "/coverage": ["super_admin", "org_admin", "manager", "viewer", "reviewer", "field_officer"],
  "/notifications": ["super_admin", "org_admin", "manager"],
  "/reports": ["super_admin", "org_admin", "manager", "viewer", "reviewer"],
  "/admin/organizations": ["super_admin"],
  "/admin/users": ["super_admin", "org_admin"],
  "/admin/regions": ["super_admin"],
  "/admin/priority-weights": ["super_admin"],
  "/admin/audit-logs": ["super_admin", "org_admin"],   // org admins see their own organization's entries only (API-scoped)
  "/admin/settings": ["super_admin"],
};

function canAccess(path, role) {
  const entry = Object.keys(ACCESS).find((p) => {
    const pattern = new RegExp(`^${p.replace(/\/:[A-Za-z0-9_]+/g, "/[^/]+")}/?$`);
    return pattern.test(path);
  });
  if (!entry) return true;
  return ACCESS[entry].includes(role);
}

/* -------------------------------- Navigation ------------------------------ */
const NAV = [
  {
    group: "nav.gOperations",
    items: [
      { path: "/dashboard", key: "nav.dashboard", icon: "home", roles: ALL },
      { path: "/households", key: "nav.households", icon: "users", roles: ACCESS["/households"] },
      { path: "/households/new", key: "nav.register", icon: "user-plus", roles: ACCESS["/households/new"] },
      { path: "/aid", key: "nav.aid", icon: "package", roles: ACCESS["/aid"] },
      { path: "/distributions", key: "nav.distributions", icon: "truck", roles: ACCESS["/distributions"] },
    ],
  },
  {
    group: "nav.gReview",
    items: [
      { path: "/duplicates", key: "nav.duplicates", icon: "copy", roles: ACCESS["/duplicates"], badge: () => KPI.pendingDuplicates || "" },
      { path: "/priority", key: "nav.priority", icon: "gauge", roles: ACCESS["/priority"] },
      { path: "/coverage", key: "nav.coverage", icon: "map", roles: ACCESS["/coverage"] },
    ],
  },
  {
    group: "nav.gInsights",
    items: [
      { path: "/reports", key: "nav.reports", icon: "chart", roles: ACCESS["/reports"] },
      { path: "/notifications", key: "nav.notifications", icon: "bell", roles: ACCESS["/notifications"] },
    ],
  },
  {
    group: "nav.gAdmin",
    items: [
      { path: "/admin/organizations", key: "nav.organizations", icon: "building", roles: ACCESS["/admin/organizations"] },
      { path: "/admin/users", key: "nav.users", icon: "shield", roles: ACCESS["/admin/users"] },
      { path: "/admin/regions", key: "nav.regions", icon: "map-pin", roles: ACCESS["/admin/regions"] },
      { path: "/admin/priority-weights", key: "nav.weights", icon: "scale", roles: ACCESS["/admin/priority-weights"] },
      { path: "/admin/audit-logs", key: "nav.audit", icon: "history", roles: ACCESS["/admin/audit-logs"] },
      { path: "/admin/settings", key: "nav.settings", icon: "settings", roles: ACCESS["/admin/settings"] },
    ],
  },
];

/* The role always comes from the signed-in account (the backend decides what it may do). */
function currentRole() {
  return sessionUser()?.role || "viewer";
}

function navHtml(role) {
  return NAV.map((group) => {
    const items = group.items.filter((i) => i.roles.includes(role));
    if (!items.length) return "";
    return `<div class="nav-group">
      <p class="nav-group__title">${t(group.group)}</p>
      ${items
        .map(
          (i) => `<a class="nav-item" href="${i.path}" data-link data-nav="${i.path}">
            ${icon(i.icon)}
            <span>${t(i.key)}</span>
            ${i.badge && i.badge() ? `<span class="nav-item__badge">${i.badge()}</span>` : ""}
          </a>`
        )
        .join("")}
    </div>`;
  }).join("");
}

const GUEST = { name: "—", initials: "؟", email: "", org: null };

function userChipHtml() {
  const user = sessionUser() || GUEST;
  const role = currentRole();
  return `<button class="user-chip" data-user-menu aria-haspopup="menu">
    <span class="avatar">${user.initials}</span>
    <span class="user-chip__meta">
      <span class="user-chip__name">${user.name}</span>
      <span class="user-chip__role">${t(`role.${role}`)}</span>
    </span>
    ${icon("chevron-up", "u-muted")}
  </button>`;
}

/* --------------------------------- Shell ---------------------------------- */
function shellHtml(role) {
  const user = sessionUser() || GUEST;
  return `<div class="app">
    <div class="sidebar__scrim" data-close-nav></div>
    <aside class="sidebar" aria-label="${t("nav.menu")}">
      <div class="sidebar__brand">
        <span class="brand__mark"><img src="assets/img/logo.png" alt="ADL" /></span>
        <span class="brand__text">
          <span class="brand__name">${t("app.name")}</span>
          <span class="brand__sub">${t("app.tagline")}</span>
        </span>
      </div>
      <div class="sidebar__scroll" data-nav-list>${navHtml(role)}</div>
      <div class="sidebar__foot">
        ${userChipHtml()}
        <a class="nav-item" href="/login" data-logout style="margin-top:6px">
          ${icon("log-out")}<span>${t("nav.signOut")}</span>
        </a>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn" data-open-nav aria-label="${t("topbar.menu")}" style="display:none" id="navToggle">${icon("menu")}</button>
        <div>
          <div class="topbar__title" data-page-title>${t("nav.dashboard")}</div>
          <div class="topbar__crumb" data-page-crumb>${t("app.name")} · ${user.org === "org-adl" ? t("scope.platform") : t("scope.organization")}</div>
        </div>
        <div class="global-search">
          ${icon("search")}
          <input type="search" placeholder="${t("common.searchPlaceholder")}" aria-label="${t("common.search")}" data-global-search />
        </div>
        <div class="topbar__actions">
          <button class="icon-btn" data-lang-toggle title="${t("topbar.lang")}" aria-label="${t("topbar.lang")}">${icon("languages")}</button>
          <button class="icon-btn" data-notif-btn title="${t("topbar.notifications")}" aria-label="${t("topbar.notifications")}">
            ${icon("bell")}<span class="icon-btn__dot"></span>
          </button>
          <span class="avatar avatar--gold" title="${user.name}">${user.initials}</span>
        </div>
      </header>
      <main class="content" id="page"></main>
    </div>
  </div>`;
}

function renderShellChrome() {
  const role = currentRole();
  const nav = qs("[data-nav-list]");
  if (nav) nav.innerHTML = navHtml(role);
  const chip = qs(".sidebar__foot .user-chip");
  if (chip) chip.outerHTML = userChipHtml();
  highlightNav();
}

function highlightNav() {
  const path = currentPath();
  // Pick the single most specific nav target so a nested route such as
  // /households/new never highlights both it and /households.
  let best = "";
  qsa(".nav-item[data-nav]").forEach((a) => {
    const target = a.getAttribute("data-nav");
    const hit = target === path || (target !== "/dashboard" && path.startsWith(`${target}/`));
    if (hit && target.length > best.length) best = target;
  });
  qsa(".nav-item[data-nav]").forEach((a) => {
    const target = a.getAttribute("data-nav");
    const active = target === best;
    a.classList.toggle("is-active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

let shellMounted = false;

function ensureShell() {
  if (!shellMounted) {
    root.className = "";
    root.innerHTML = shellHtml(currentRole());
    bindShell();
    shellMounted = true;
  }
}

function bindShell() {
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-nav]")) {
      qs(".app").classList.add("is-nav-open");
    }
    if (e.target.closest("[data-close-nav]")) {
      qs(".app").classList.remove("is-nav-open");
    }
    if (e.target.closest("[data-lang-toggle]")) {
      toggleLang();
    }
    if (e.target.closest("[data-notif-btn]")) {
      navigate("/notifications");
    }
    if (e.target.closest("[data-user-menu]")) {
      openRoleMenu();
    }
  });

  // Sign-out works from the sidebar and from the user menu (which is outside #app).
  document.addEventListener("click", async (e) => {
    const out = e.target.closest("[data-logout]");
    if (!out) return;
    e.preventDefault();
    document.querySelector(".modal-scrim")?.remove();
    await logout();
    shellMounted = false;
    navigate("/login");
  });

  qsa(".nav-item").forEach((a) => a.addEventListener("click", () => qs(".app")?.classList.remove("is-nav-open")));

  const search = qs("[data-global-search]");
  if (search) {
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && search.value.trim()) {
        navigate(`/households?q=${encodeURIComponent(search.value.trim())}`);
        search.blur();
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      e.preventDefault();
      qs("[data-global-search]")?.focus();
    }
  });

  const mq = window.matchMedia("(max-width: 1023px)");
  const applyMq = () => {
    const btn = qs("#navToggle");
    if (btn) btn.style.display = mq.matches ? "grid" : "none";
  };
  mq.addEventListener("change", applyMq);
  applyMq();
}

function openRoleMenu() {
  const role = currentRole();
  const user = sessionUser() || GUEST;
  import("./ui.js").then(({ openModal }) => {
    openModal({
      title: user.name,
      sub: `${user.email} · ${t(`role.${role}`)}`,
      narrow: true,
      body: `<dl class="dl">
          <dt>${t("common.role")}</dt><dd>${t(`role.${role}`)}</dd>
          <dt>${t("common.organization")}</dt><dd>${orgName(user.org)}</dd>
          <dt>${t("topbar.scope")}</dt><dd>${t(`scope.${ROLES[role]?.scope || "organization"}`)}</dd>
        </dl>
        <span class="field__hint">${t("dash.roleNote")}</span>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.close")}</button>
        <a class="btn btn--outline" href="/login" data-logout>${t("nav.signOut")}</a>`,
    });
  });
}

/* -------------------------------- Rendering ------------------------------- */
let lastCtx = null;
let currentModule = null;

function renderPublicPage(module, ctx, layout = "public") {
  shellMounted = false;
  root.className = "";
  const html = module.render(ctx);
  root.innerHTML = html;
  if (module.mount) module.mount(root, ctx);
  applyDocumentLang();
  if (layout === "public") {
    const nav = qs(".public-nav");
    if (nav) {
      const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }
  }
}

function renderAppPage(module, ctx) {
  ensureShell();
  const page = qs("#page");
  page.innerHTML = module.render(ctx);
  if (module.mount) module.mount(page, ctx);
  const titleKey = ctx.meta.titleKey;
  if (titleKey) {
    const el = qs("[data-page-title]");
    if (el) el.textContent = t(titleKey);
    document.title = `${t(titleKey)} · ${t("app.name")}`;
  }
  highlightNav();
  qs(".app")?.classList.remove("is-nav-open");
  applyDocumentLang();
}

function rerender() {
  if (!lastCtx) return;
  const found = match(currentPath());
  if (!found) return;
  const mod = found.route.meta.module;
  const ctx = { ...lastCtx, params: found.params };
  if (found.route.meta.layout === "public") renderPublicPage(mod, ctx, found.route.meta.layout);
  else if (found.route.meta.layout === "auth") renderPublicPage(mod, ctx, "auth");
  else renderAppPage(mod, ctx);
}

let navSeq = 0;

function loadingHtml() {
  return `<div class="u-grid u-md-grid-2 u-lg-grid-4" aria-label="جارٍ تحميل البيانات" style="margin-top:8px">
    ${Array.from({ length: 4 }, () => `<div class="kpi"><div class="skeleton" style="height:12px;width:42%;margin-bottom:18px"></div><div class="skeleton" style="height:28px;width:58%;margin-bottom:12px"></div><div class="skeleton" style="height:10px;width:72%"></div></div>`).join("")}
    </div>
    <div class="u-grid u-lg-grid-3" style="margin-top:16px">
      <div class="card span-2"><div class="card__body" style="padding:22px"><div class="skeleton" style="height:16px;width:32%;margin-bottom:20px"></div><div class="skeleton" style="height:220px;width:100%"></div></div></div>
      <div class="card"><div class="card__body" style="padding:22px"><div class="skeleton" style="height:16px;width:48%;margin-bottom:20px"></div>${[1,2,3,4].map(() => `<div class="skeleton" style="height:12px;width:100%;margin:17px 0"></div>`).join("")}</div></div>
    </div>
    <p class="u-xs u-muted u-center" style="margin-top:14px">جارٍ تجهيز بيانات الصفحة…</p>`;
}

function errorHtml(message) {
  return `<div class="card" style="margin-top:16px"><div class="card__body u-center" style="padding:40px 24px">
    <span class="state-icon" style="color:var(--c-danger)">${icon("alert-triangle")}</span>
    <h2 class="state-title">تعذّر تحميل البيانات</h2>
    <p class="state-text">${message}</p>
    <div class="state-actions"><button class="btn btn--primary" data-retry-load>${icon("refresh")}${t("common.refresh")}</button></div>
  </div></div>`;
}

function guarded(module, titleKey, layout = "app") {
  return async (ctx) => {
    lastCtx = ctx;
    currentModule = module;
    if (layout !== "app") {
      if (ctx.path === "/login" && sessionUser() && hasTokens()) {
        navigate("/dashboard", { replace: true });
        return;
      }
      renderPublicPage(module, ctx, layout);
      return;
    }
    const user = sessionUser();
    if (!user || !hasTokens()) {
      setSession(null);
      navigate("/login");
      return;
    }
    const role = currentRole();
    ensureShell();
    if (!canAccess(ctx.path, role)) {
      qs("#page").innerHTML = states.render403Card();
      const titleEl = qs("[data-page-title]");
      if (titleEl) titleEl.textContent = t("state.403Title");
      document.title = `${t("state.403Title")} · ${t("app.name")}`;
      highlightNav();
      return;
    }

    const seq = ++navSeq;
    const page = qs("#page");
    page.innerHTML = loadingHtml();
    try {
      await ensureFor(ctx.path, ctx.params, ctx.query);
    } catch (e) {
      if (seq !== navSeq) return;
      if (e.status === 401) return;   // handled by the unauthorized hook
      page.innerHTML = errorHtml(e.message);
      qs("[data-retry-load]", page)?.addEventListener("click", () => resolve());
      return;
    }
    if (seq !== navSeq) return;   // the user navigated elsewhere meanwhile
    renderShellChrome();
    renderAppPage(module, { ...ctx, meta: { ...ctx.meta, titleKey } });
  };
}

/* Session expired and could not be refreshed. */
setUnauthorizedHandler(() => {
  setSession(null);
  shellMounted = false;
  if (!["/login", "/session-expired"].includes(currentPath())) navigate("/session-expired");
});

/* --------------------------------- Routes --------------------------------- */
route("/", guarded(welcome, null, "public"), { layout: "public", module: welcome });
route("/login", guarded(auth, null, "auth"), { layout: "auth", module: auth });
route("/access-request", guarded(auth, null, "auth"), { layout: "auth", module: auth });
route("/activate-account", guarded(auth, null, "auth"), { layout: "auth", module: auth });
route("/forgot-password", guarded(auth, null, "auth"), { layout: "auth", module: auth });
route("/reset-password", guarded(auth, null, "auth"), { layout: "auth", module: auth });

route("/dashboard", guarded(dashboard, "nav.dashboard"), { layout: "app", module: dashboard });
route("/households", guarded(households, "nav.households"), { layout: "app", module: households });
route("/households/new", guarded(households, "nav.register"), { layout: "app", module: households });
route("/households/:id", guarded(households, "profile.title"), { layout: "app", module: households });
route("/aid", guarded(aid, "nav.aid"), { layout: "app", module: aid });
route("/distributions", guarded(distributions, "nav.distributions"), { layout: "app", module: distributions });
route("/distributions/new", guarded(distributions, "dist.newTitle"), { layout: "app", module: distributions });
route("/distributions/:id/schedule", guarded(distributions, "sched.title"), { layout: "app", module: distributions });
route("/distributions/:id/today", guarded(distributions, "today.title"), { layout: "app", module: distributions });
route("/duplicates", guarded(duplicates, "nav.duplicates"), { layout: "app", module: duplicates });
route("/duplicates/:id", guarded(duplicates, "dup.compareTitle"), { layout: "app", module: duplicates });
route("/priority", guarded(priority, "nav.priority"), { layout: "app", module: priority });
route("/priority/:householdId", guarded(priority, "prio.detailTitle"), { layout: "app", module: priority });
route("/coverage", guarded(coverage, "nav.coverage"), { layout: "app", module: coverage });
route("/notifications", guarded(notifications, "nav.notifications"), { layout: "app", module: notifications });
route("/reports", guarded(reports, "nav.reports"), { layout: "app", module: reports });
route("/admin/organizations", guarded(admin, "nav.organizations"), { layout: "app", module: admin });
route("/admin/users", guarded(admin, "nav.users"), { layout: "app", module: admin });
route("/admin/regions", guarded(admin, "nav.regions"), { layout: "app", module: admin });
route("/admin/priority-weights", guarded(admin, "nav.weights"), { layout: "app", module: admin });
route("/admin/audit-logs", guarded(admin, "nav.audit"), { layout: "app", module: admin });
route("/admin/settings", guarded(admin, "nav.settings"), { layout: "app", module: admin });

route("/403", (ctx) => {
  lastCtx = ctx;
  shellMounted = false;
  root.className = "";
  root.innerHTML = states.render403();
}, { layout: "state", module: states });
route("/404", (ctx) => {
  shellMounted = false;
  root.className = "";
  root.innerHTML = states.render404();
}, { layout: "state", module: states });
route("/session-expired", (ctx) => {
  shellMounted = false;
  root.className = "";
  root.innerHTML = states.renderSession();
}, { layout: "state", module: states });

setNotFound(() => {
  shellMounted = false;
  root.className = "";
  root.innerHTML = states.render404();
  applyDocumentLang();
});

/* ---------------------------------- Boot ---------------------------------- */
onLangChange(() => {
  applyDocumentLang();
  rerender();
});

applyDocumentLang();
start();

/* Expose a tiny API for page modules.
   refresh(slices?) marks data stale and re-renders the current route with fresh data. */
window.ADL = {
  navigate, getLang, setLang, toast,
  refresh: (slices) => {
    invalidate(slices);
    resolve();
  },
};
