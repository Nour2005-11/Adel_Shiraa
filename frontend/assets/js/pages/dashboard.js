/* ==========================================================================
   S07 — Dashboard
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, kpi, card, pageHead, lineChart, progressBar, emptyState } from "../ui.js";
import { KPI, MONTHLY, REGIONS, DISTRIBUTIONS, coverageOf, coverageBand, fmtNum, AUDIT, fmtDateTime, sessionUser, ROLES, orgName } from "../data.js";

export function render(ctx) {
  const range = ctx?.query?.range || "30";
  const periodLabel = t({ "30": "common.last30", month: "common.thisMonth", year: "common.thisYear" }[range] || "common.last30");
  const user = sessionUser();
  const role = user?.role || "viewer";
  const running = DISTRIBUTIONS.find((d) => d.status === "in_progress") || DISTRIBUTIONS[0];
  const worst = [...REGIONS].sort((a, b) => coverageOf(a) - coverageOf(b))[0];
  const isViewer = role === "viewer";
  const orgLabel = orgName(user?.org) || t("app.name");
  const scopeLabel = t(`scope.${ROLES[role]?.scope || "organization"}`);

  const kpis = [
    kpi({ label: t("dash.kpiHouseholds"), value: fmtNum(KPI.households), iconName: "users", meta: `+${fmtNum(KPI.newThisMonth)} ${t("common.thisMonth")}`, delta: null }),
    kpi({ label: t("dash.kpiServed"), value: fmtNum(KPI.served), iconName: "package", tone: "success", meta: `${KPI.servedRate}% ${t("common.coverage")} · ${periodLabel}`, delta: null }),
    kpi({ label: t("dash.kpiDuplicates"), value: String(KPI.pendingDuplicates), iconName: "copy", tone: "warn", meta: t("dup.humanOnly"), delta: null }),
    kpi({ label: t("dash.kpiGaps"), value: String(KPI.gapRegions), iconName: "map-pin", tone: "danger", meta: `< 30% · ${periodLabel}`, delta: null }),
  ].join("");

  const coverageRows = [...REGIONS].sort((a, b) => coverageOf(a) - coverageOf(b))
    .map((r) => {
      const pct = coverageOf(r);
      const band = coverageBand(pct);
      const tone = band === "good" ? "success" : band === "medium" ? "warn" : "danger";
      return `<div class="bar-row">
        <div class="bar-row__head">
          <span class="bar-row__label">${r.name}</span>
          <span class="bar-row__value num">${pct}%</span>
        </div>
        ${progressBar(pct, tone)}
      </div>`;
    })
    .join("");

  const gaps = REGIONS.filter((r) => coverageOf(r) < 60);
  const gapItems = gaps
    .map(
      (r) => `<div class="u-row u-row--between" style="padding:10px 0;border-bottom:1px solid var(--c-border)">
        <div>
          <div class="u-sm u-bold">${r.name}</div>
          <div class="u-xs u-muted">${t("cov.servedOf", { s: fmtNum(r.served), t: fmtNum(r.households) })}</div>
        </div>
        <div class="u-row" style="gap:8px">
          <span class="badge badge--danger">${coverageOf(r)}%</span>
          <a class="btn btn--ghost btn--sm" href="/coverage?region=${r.id}" data-link>${icon("arrow-left")}</a>
        </div>
      </div>`
    )
    .join("");

  const activity = AUDIT.slice(0, isViewer ? 3 : 5)
    .map(
      (a) => `<div class="timeline__item">
        <div class="timeline__time">${fmtDateTime(a.at)}</div>
        <div class="timeline__title">${a.actionLabel}${isViewer ? "" : ` — ${esc(a.actor)}`}</div>
        <div class="timeline__desc">${esc(a.detail)}</div>
      </div>`
    )
    .join("");

  const tasks = [
    { label: t("dash.taskDuplicates"), href: "/duplicates", icon: "copy", count: KPI.pendingDuplicates },
    { label: t("dash.taskSchedule"), href: running ? `/distributions/${running.id}/today` : "/distributions", icon: "truck", count: DISTRIBUTIONS.filter((d) => d.status === "in_progress").length },
    { label: t("dash.taskCoverage"), href: `/coverage?region=${worst?.id || ""}`, icon: "map", count: KPI.gapRegions },
    { label: t("dash.taskNotifications"), href: "/notifications", icon: "bell", count: KPI.todayAppointments },
  ]
    .map(
      (task) => `<a class="u-row" href="${task.href}" data-link style="padding:10px 0;border-bottom:1px solid var(--c-border);gap:12px;color:inherit">
        <span class="kpi__icon" style="width:32px;height:32px;border-radius:8px">${icon(task.icon)}</span>
        <span class="u-grow u-sm" style="font-weight:500">${task.label}</span>
        <span class="badge badge--neutral">${task.count}</span>
        ${icon("chevron-left", "u-muted")}
      </a>`
    )
    .join("");

  return `${pageHead({
    title: t("dash.title"),
    desc: t("dash.sub", { org: orgLabel, scope: scopeLabel }),
    actions: `<div class="segmented" data-range>
        <button class="${range === "30" ? "is-active" : ""}" data-range-value="30">${t("common.last30")}</button>
        <button class="${range === "month" ? "is-active" : ""}" data-range-value="month">${t("common.thisMonth")}</button>
        <button class="${range === "year" ? "is-active" : ""}" data-range-value="year">${t("common.thisYear")}</button>
      </div>
      <button class="btn btn--outline btn--sm" data-refresh>${icon("refresh")}${t("common.refresh")}</button>`,
  })}

  <div class="u-grid u-md-grid-2 u-lg-grid-4" style="margin-bottom:16px">${kpis}</div>

  <div class="u-grid u-lg-grid-3" style="margin-bottom:16px">
    <div class="span-2">
      ${card({
        title: t("dash.trendTitle"),
        sub: t("dash.trendSub"),
        iconName: "activity",
        headActions: `<div class="legend">
          <span class="legend__item"><span class="legend__swatch" style="background:#035966"></span>${t("dash.registered")}</span>
          <span class="legend__item"><span class="legend__swatch" style="background:#d5b177"></span>${t("dash.served")}</span>
        </div>`,
        body: lineChart({
          data: MONTHLY,
          keys: ["reg", "served"],
          colors: ["#035966", "#d5b177"],
          labels: [t("dash.registered"), t("dash.served")],
          height: 260,
        }),
        flush: false,
      })}
    </div>
    <div>
      ${card({
        title: t("dash.coverageTitle"),
        sub: t("dash.coverageSub"),
        iconName: "target",
        body: `<div class="u-col" style="gap:14px">${coverageRows}</div>`,
        footer: `<a class="btn btn--ghost btn--sm" href="/coverage" data-link>${t("nav.coverage")}${icon("arrow-left")}</a>
          <span class="u-xs u-muted">${t("common.avg")} ${KPI.servedRate}%</span>`,
      })}
    </div>
  </div>

  <div class="u-grid u-lg-grid-3">
    <div>
      ${card({
        title: t("dash.gapTitle"),
        iconName: "alert-triangle",
        body: gapItems || emptyState({ title: t("common.noData"), iconName: "check-circle" }),
        footer: `<span class="u-xs u-muted">${t("cov.aggregated")}</span>`,
      })}
    </div>
    <div>
      ${card({
        title: t("dash.activityTitle"),
        iconName: "history",
        body: `<div class="timeline">${activity}</div>`,
        footer: `<a class="btn btn--ghost btn--sm" href="/admin/audit-logs" data-link>${t("common.viewAll")}${icon("arrow-left")}</a>`,
      })}
    </div>
    <div>
      ${card({
        title: t("dash.queueTitle"),
        iconName: "clipboard",
        body: `<div class="u-col" style="gap:0">${tasks}</div>`,
        footer: `<a class="btn btn--primary btn--sm" href="/households/new" data-link>${icon("user-plus")}${t("dash.register")}</a>`,
      })}
    </div>
  </div>

  <div class="alert alert--neutral u-mt-5">${icon("shield")}<div>${t("dash.roleNote")}</div></div>`;
}

export function mount(root, ctx) {
  root.querySelector("[data-refresh]")?.addEventListener("click", () => window.ADL.refresh());
  // The period is part of the URL (?range=30|month|year); navigating reloads the figures from the API.
  root.querySelectorAll("[data-range] button").forEach((b) => {
    b.addEventListener("click", () => {
      const range = b.getAttribute("data-range-value");
      if (range === (ctx?.query?.range || "30")) return;
      window.ADL.navigate(range === "30" ? "/dashboard" : `/dashboard?range=${range}`);
    });
  });
}
