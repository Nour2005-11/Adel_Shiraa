/* ==========================================================================
   S20 — Coverage map (schematic SVG map + accessible region list)
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, badge, card, pageHead, qs, qsa, progressBar, donut, toast } from "../ui.js";
import { REGIONS, MAP_SHAPES, coverageOf, coverageBand, fmtNum, AID_TYPES, ORGS, REPORT_ROWS, AID_MIX } from "../data.js";

const BAND_FILL = { good: "#2E7D32", medium: "#ED8C00", critical: "#C62828" };
const BAND_PATTERN = { good: "pat-dots", medium: "pat-lines", critical: "pat-cross" };

function mapSvg(selected) {
  return `<svg class="map-svg" viewBox="0 0 460 500" role="img" aria-label="${t("cov.mapTitle")}">
    <defs>
      <pattern id="pat-dots" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.2" fill="#ffffff" opacity="0.5" />
      </pattern>
      <pattern id="pat-lines" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="#ffffff" stroke-width="1.6" opacity="0.45" />
      </pattern>
      <pattern id="pat-cross" width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M0 0 L9 9 M9 0 L0 9" stroke="#ffffff" stroke-width="1.3" opacity="0.55" />
      </pattern>
      <filter id="mapShadow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="#0b2c33" flood-opacity="0.18" />
      </filter>
    </defs>
    <rect width="460" height="500" fill="none" />
    ${REGIONS.map((r) => {
      const pct = coverageOf(r);
      const band = coverageBand(pct);
      const path = MAP_SHAPES[r.id];
      if (!path) return "";
      return `<g class="map-region ${r.id === selected ? "is-selected" : ""}" data-region="${r.id}" tabindex="0" role="button"
          aria-label="${r.name} — ${pct}%">
        <path d="${path}" fill="${BAND_FILL[band]}" filter="url(#mapShadow)" />
        <path d="${path}" fill="url(#${BAND_PATTERN[band]})" />
        <title>${r.name} — ${pct}% (${fmtNum(r.served)}/${fmtNum(r.households)})</title>
      </g>`;
    }).join("")}
    ${REGIONS.filter((r) => MAP_SHAPES[r.id])
      .map((r) => {
        const path = MAP_SHAPES[r.id];
        const nums = path.match(/-?\d+(\.\d+)?/g).map(Number);
        const cx = nums.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / (nums.length / 2);
        const cy = nums.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / (nums.length / 2);
        return `<text class="map-label" x="${cx.toFixed(0)}" y="${cy.toFixed(0)}" text-anchor="middle" fill="#fff" style="fill:#fff;font-size:13px;font-weight:700;paint-order:stroke;stroke:rgba(0,0,0,.25);stroke-width:3px">${r.name}</text>`;
      })
      .join("")}
  </svg>`;
}

function regionPanel(r) {
  if (!r) return `<p class="u-sm u-muted">${t("cov.selectHint")}</p>`;
  const pct = coverageOf(r);
  const band = coverageBand(pct);
  const gap = r.target - pct;
  const report = REPORT_ROWS.find((x) => x.region === r.name);

  return `<div>
    <div class="u-row u-row--between u-mb-4">
      <div>
        <div style="font-size:var(--fs-xl);font-weight:700;color:var(--c-primary-ink)">${r.name}</div>
        <div class="u-xs u-muted">${r.nameEn}</div>
      </div>
      ${badge(`${pct}%`, band === "good" ? "success" : band === "medium" ? "warn" : "danger", true)}
    </div>
    ${progressBar(pct, band === "good" ? "success" : band === "medium" ? "warn" : "danger")}
    <div class="u-row u-row--between u-mt-2 u-xs u-muted">
      <span>${t("cov.servedOf", { s: fmtNum(r.served), t: fmtNum(r.households) })}</span>
      <span>${t("cov.target")}: ${r.target}%</span>
    </div>

    <div class="kv-strip u-mt-4">
      <div class="kv-strip__item"><span class="kv-strip__label">${t("common.gap")}</span><span class="kv-strip__value num" style="color:${gap > 0 ? "var(--c-danger)" : "var(--c-success)"}">${gap > 0 ? `-${gap}` : `+${Math.abs(gap)}`}%</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("cov.programs")}</span><span class="kv-strip__value num">${report?.programs ?? 0}</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("cov.lastDistribution")}</span><span class="kv-strip__value">${report?.lastAid ?? "—"}</span></div>
    </div>

    ${!r.boundary ? `<div class="alert alert--warn u-mt-4">${icon("alert-triangle")}<div>${t("cov.noBoundary")}</div></div>` : ""}
    ${r.insufficient ? `<div class="alert alert--neutral u-mt-4">${icon("shield")}<div>بيانات غير كافية — أقل من 5 أسر، تُخفى الأرقام حفاظًا على الخصوصية.</div></div>` : ""}

    <div class="u-divider"></div>
    <p class="u-sm u-bold u-mb-2">${t("cov.aidMix")}</p>
    <div class="u-row" style="gap:12px;align-items:center">
      ${donut({ data: AID_MIX, size: 120, thickness: 16 })}
      <div class="u-col" style="gap:6px;flex:1">
        ${AID_MIX.map(
          (a) => `<div class="u-row u-row--between u-xs">
            <span class="u-row" style="gap:6px"><span style="width:8px;height:8px;border-radius:2px;background:${a.color}"></span>${a.label}</span>
            <span class="num u-soft">${a.value}%</span>
          </div>`
        ).join("")}
      </div>
    </div>
    <a class="btn btn--outline btn--sm btn--block u-mt-4" href="/reports" data-link>${icon("chart")}${t("nav.reports")}</a>
  </div>`;
}

/* Period buttons → "from" date sent to GET /coverage (served = aid in the period, SRS §11.1). */
const PERIODS = {
  "30": () => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
  month: () => new Date().toISOString().slice(0, 8) + "01",
  year: () => new Date().toISOString().slice(0, 4) + "-01-01",
};

export function render(ctx) {
  if (!REGIONS.length) return `${pageHead({ title: t("cov.title"), desc: t("cov.sub") })}${card({ body: `<p class="u-sm u-muted">${t("common.noData")}</p>` })}`;
  const selected = ctx.query.region || [...REGIONS].sort((a, b) => coverageOf(a) - coverageOf(b))[0].id;
  const region = REGIONS.find((r) => r.id === selected) || REGIONS[0];
  const period = ctx.query.period || "30";
  const worst = [...REGIONS].sort((a, b) => coverageOf(a) - coverageOf(b))[0];

  const listRows = REGIONS.map(
    (r) => {
      const pct = coverageOf(r);
      const band = coverageBand(pct);
      return `<button class="tree__row ${r.id === region.id ? "" : ""}" data-pick="${r.id}" style="width:100%;text-align:start;${r.id === region.id ? "background:var(--c-primary-soft)" : ""}">
        <span class="u-grow">
          <span class="tree__name">${r.name}</span>
          <span class="u-xs u-muted" style="display:block">${fmtNum(r.served)} / ${fmtNum(r.households)}</span>
        </span>
        <span class="badge badge--${band === "good" ? "success" : band === "medium" ? "warn" : "danger"}">${pct}%</span>
      </button>`;
    }
  ).join("");

  return `${pageHead({
    title: t("cov.title"),
    desc: t("cov.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.coverage")}</span>`,
    actions: `<button class="btn btn--outline" data-print>${icon("print")}${t("common.print")}</button>
      <button class="btn btn--primary" data-export>${icon("download")}${t("common.export")}</button>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:12px 16px">
      <div class="toolbar">
        <div class="segmented" data-period>
          <button class="${period === "30" ? "is-active" : ""}" data-period-value="30">${t("common.last30")}</button>
          <button class="${period === "month" ? "is-active" : ""}" data-period-value="month">${t("common.thisMonth")}</button>
          <button class="${period === "year" ? "is-active" : ""}" data-period-value="year">${t("common.thisYear")}</button>
        </div>
        <select class="select" style="width:auto;min-width:150px" data-aid>
          <option value="">${t("common.allTypes")}</option>
          ${AID_TYPES.map((a) => `<option value="${a.id}" ${ctx.query.aidType === a.id ? "selected" : ""}>${a.name}</option>`).join("")}
        </select>
        <select class="select" style="width:auto;min-width:170px" data-org>
          <option value="">${t("common.allOrgs")}</option>
          ${ORGS.filter((o) => o.type !== "platform").map((o) => `<option value="${o.id}" ${ctx.query.org === o.id ? "selected" : ""}>${o.name}</option>`).join("")}
        </select>
        <span class="toolbar__spacer"></span>
        <span class="u-xs u-muted">${t("cov.aggregated")}</span>
      </div>
    </div>
  </div>

  <div class="list-split list-split--side">
    <div class="card">
      <div class="card__head">
        <div class="card__title">${icon("map")}${t("cov.mapTitle")}</div>
        <div class="u-row" style="gap:8px">
          <span class="badge badge--danger">${worst.name} ${coverageOf(worst)}%</span>
          <span class="u-xs u-muted">${t("cov.legendCritical")}</span>
        </div>
      </div>
      <div class="card__body card__body--flush">
        <div class="map-shell" style="border-radius:0" data-map>
          ${mapSvg(region.id)}
          <div class="map-tools">
            <button data-zoom="in" aria-label="zoom in">${icon("plus")}</button>
            <button data-zoom="out" aria-label="zoom out">${icon("minus")}</button>
            <button data-zoom="reset" aria-label="reset">${icon("refresh")}</button>
          </div>
          <div class="map-legend">
            <span class="legend__item"><span class="legend__swatch" style="background:#2E7D32"></span>${t("cov.legendGood")}</span>
            <span class="legend__item"><span class="legend__swatch" style="background:#ED8C00"></span>${t("cov.legendMedium")}</span>
            <span class="legend__item"><span class="legend__swatch" style="background:#C62828"></span>${t("cov.legendCritical")}</span>
            <span class="u-xs u-muted">${t("cov.aggregated")}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="u-col" style="gap:16px">
      <div class="card">
        <div class="card__head"><div class="card__title">${icon("map-pin")}${t("cov.selectedRegion")}</div></div>
        <div class="card__body" data-panel>${regionPanel(region)}</div>
      </div>
      <div class="card">
        <div class="card__head"><div class="card__title">${icon("list")}${t("cov.listTitle")}</div></div>
        <div class="card__body" style="padding:8px">
          <div class="tree">${listRows}</div>
        </div>
        <div class="card__foot"><span class="u-xs u-muted">${t("cov.aggregated")}</span></div>
      </div>
    </div>
  </div>`;
}

export function mount(root, ctx) {
  const map = qs("[data-map]", root);
  if (!map) return;
  let selected = qs(".map-region.is-selected", root)?.getAttribute("data-region") || REGIONS[0]?.id;

  // Filters reload the coverage from the API (served households in the period / aid type / organization).
  const applyFilters = (patch) => {
    const q = { ...ctx.query, ...patch };
    q.from = PERIODS[q.period || "30"]();
    const qs2 = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
    window.ADL.navigate(`/coverage?${qs2}`);
  };
  qs("[data-aid]", root).addEventListener("change", (e) => applyFilters({ aidType: e.target.value }));
  qs("[data-org]", root).addEventListener("change", (e) => applyFilters({ org: e.target.value }));
  qsa("[data-period-value]", root).forEach((b) => b.addEventListener("click", () => applyFilters({ period: b.getAttribute("data-period-value") })));

  const paintPanel = (id) => {
    selected = id;
    const region = REGIONS.find((r) => r.id === id);
    qsa(".map-region", root).forEach((g) => g.classList.toggle("is-selected", g.getAttribute("data-region") === id));
    qs("[data-panel]", root).innerHTML = regionPanel(region);
    qsa("[data-pick]", root).forEach((b) => {
      b.style.background = b.getAttribute("data-pick") === id ? "var(--c-primary-soft)" : "transparent";
    });
    const url = new URL(window.location.href);
    url.searchParams.set("region", id);
    window.history.replaceState({}, "", url);
  };

  qsa(".map-region", root).forEach((g) => {
    g.addEventListener("click", () => paintPanel(g.getAttribute("data-region")));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        paintPanel(g.getAttribute("data-region"));
      }
    });
  });
  qsa("[data-pick]", root).forEach((b) => b.addEventListener("click", () => paintPanel(b.getAttribute("data-pick"))));

  let scale = 1;
  qsa("[data-zoom]", root).forEach((btn) =>
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-zoom");
      scale = action === "reset" ? 1 : Math.min(1.8, Math.max(0.8, scale + (action === "in" ? 0.15 : -0.15)));
      const svg = qs(".map-svg", root);
      svg.style.transform = `scale(${scale})`;
      svg.style.transformOrigin = "center";
      svg.style.transition = "transform 180ms ease";
    })
  );

  qs("[data-print]", root)?.addEventListener("click", () => window.print());
  qs("[data-export]", root)?.addEventListener("click", async () => {
    const { exportCsv } = await import("../ui.js");
    exportCsv(
      "adl-coverage.csv",
      [t("common.region"), t("common.registered"), t("common.served"), t("common.coverage")],
      REGIONS.map((r) => [r.name, r.households, r.served, `${coverageOf(r)}%`])
    );
    toast(t("common.exported"));
  });
}
