/* ==========================================================================
   S22 — Reports & analytics (aggregated data only)
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, card, pageHead, kpi, lineChart, barChart, donut, progressBar, toast, qs, qsa } from "../ui.js";
import { MONTHLY, REPORT_ROWS, AID_MIX, AID_TYPES, ORGS, REGIONS, DISTRIBUTIONS, fmtNum, coverageBand, isoDaysAgo, todayIso, regionName, sessionUser } from "../data.js";
import { GOVERNANCE, actions } from "../store.js";

export function render() {
  const totalRegistered = REPORT_ROWS.reduce((s, r) => s + r.registered, 0);
  const totalServed = REPORT_ROWS.reduce((s, r) => s + r.served, 0);
  const avgCoverage = totalRegistered ? Math.round((totalServed / totalRegistered) * 100) : 0;
  const activePrograms = DISTRIBUTIONS.filter((d) => ["in_progress", "scheduled"].includes(d.status)).length;

  return `${pageHead({
    title: t("rep.title"),
    desc: t("rep.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.reports")}</span>`,
    actions: `<button class="btn btn--outline" data-print>${icon("print")}${t("common.print")}</button>
      <button class="btn btn--primary" data-export>${icon("download")}${t("rep.exportCsv")}</button>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:12px 16px">
      <div class="toolbar">
        <input class="input" type="date" value="${isoDaysAgo(365)}" style="width:auto" aria-label="${t("common.from")}" data-from />
        <input class="input" type="date" value="${todayIso()}" style="width:auto" aria-label="${t("common.to")}" data-to />
        <select class="select" style="width:auto;min-width:160px"><option>${t("common.allOrgs")}</option>${ORGS.filter((o) => o.type !== "platform").map((o) => `<option>${o.name}</option>`).join("")}</select>
        <select class="select" style="width:auto;min-width:150px"><option>${t("common.allRegions")}</option>${REGIONS.map((r) => `<option>${r.name}</option>`).join("")}</select>
        <select class="select" style="width:auto;min-width:150px"><option>${t("common.allTypes")}</option>${AID_TYPES.map((a) => `<option>${a.name}</option>`).join("")}</select>
        <button class="btn btn--ghost btn--sm" data-apply>${icon("filter")}${t("common.apply")}</button>
        <span class="toolbar__spacer"></span>
        <span class="u-xs u-muted">${t("rep.donorNote")}</span>
      </div>
    </div>
  </div>

  <div class="u-grid u-md-grid-2 u-lg-grid-4" style="margin-bottom:16px">
    ${kpi({ label: t("rep.totalRegistered"), value: fmtNum(totalRegistered), iconName: "users", delta: null, meta: t("dash.vsLastMonth") })}
    ${kpi({ label: t("rep.totalServed"), value: fmtNum(totalServed), iconName: "package", tone: "success", delta: null, meta: t("dash.vsLastMonth") })}
    ${kpi({ label: t("rep.avgCoverage"), value: `${avgCoverage}%`, iconName: "target", tone: "gold", delta: null, meta: t("common.target") })}
    ${kpi({ label: t("rep.activePrograms"), value: String(activePrograms), iconName: "truck", tone: "warn", meta: t("common.thisMonth") })}
  </div>

  <div class="u-grid u-lg-grid-3" style="margin-bottom:16px">
    <div class="span-2">
      ${card({
        title: t("rep.registeredTitle"),
        sub: t("dash.trendSub"),
        iconName: "activity",
        headActions: `<div class="segmented" data-granularity><button class="is-active">${t("common.monthly")}</button><button>${t("common.quarterly")}</button></div>`,
        body: `<div class="legend u-mb-3">
            <span class="legend__item"><span class="legend__swatch" style="background:#035966"></span>${t("dash.registered")}</span>
            <span class="legend__item"><span class="legend__swatch" style="background:#d5b177"></span>${t("dash.served")}</span>
          </div>
          ${lineChart({ data: MONTHLY, keys: ["reg", "served"], colors: ["#035966", "#d5b177"], labels: [t("dash.registered"), t("dash.served")], height: 270 })}`,
      })}
    </div>
    <div>
      ${card({
        title: t("rep.aidMixTitle"),
        iconName: "package",
        body: `<div class="u-center">${donut({ data: AID_MIX, size: 168, thickness: 20, centerValue: "100%", centerLabel: t("common.percent") })}</div>
          <div class="u-col u-mt-4" style="gap:8px">
            ${AID_MIX.map(
              (a) => `<div class="u-row u-row--between u-sm">
                <span class="u-row" style="gap:6px"><span class="legend__swatch" style="background:${a.color}"></span>${a.label}</span>
                <span class="num u-soft">${a.value}%</span>
              </div>`
            ).join("")}
          </div>`,
      })}
    </div>
  </div>

  <div class="u-grid u-lg-grid-2" style="margin-bottom:16px">
    ${card({
      title: t("rep.deliveryTitle"),
      sub: t("common.thisYear"),
      iconName: "truck",
      body: barChart({ data: REPORT_ROWS.map((r) => ({ m: r.region, reg: r.served })), valueKey: "reg", height: 230 }),
    })}
    ${card({
      title: t("rep.coverageTitle"),
      sub: t("cov.sub"),
      iconName: "map",
      body: `<div class="u-col" style="gap:12px">
        ${REPORT_ROWS.map((r) => {
          const band = coverageBand(r.coverage);
          return `<div class="bar-row">
            <div class="bar-row__head"><span class="bar-row__label">${r.region}</span><span class="bar-row__value num">${r.coverage}%</span></div>
            ${progressBar(r.coverage, band === "good" ? "success" : band === "medium" ? "warn" : "danger")}
          </div>`;
        }).join("")}
      </div>`,
    })}
  </div>

  <div class="card">
    <div class="card__head">
      <div class="card__title">${icon("list")}${t("rep.summaryTitle")}</div>
      <span class="u-xs u-muted">${t("rep.donorNote")}</span>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("rep.colRegion")}</th><th>${t("rep.colRegistered")}</th><th>${t("rep.colServed")}</th>
            <th>${t("rep.colCoverage")}</th><th>${t("rep.colPrograms")}</th><th>${t("rep.colLastAid")}</th>
          </tr></thead>
          <tbody>
            ${REPORT_ROWS.map(
              (r) => `<tr>
                <td class="is-strong">${r.region}</td>
                <td class="num">${fmtNum(r.registered)}</td>
                <td class="num">${fmtNum(r.served)}</td>
                <td>
                  <div class="u-row" style="gap:8px">
                    <span class="num u-bold">${r.coverage}%</span>
                    <div style="width:70px">${progressBar(r.coverage, coverageBand(r.coverage) === "good" ? "success" : coverageBand(r.coverage) === "medium" ? "warn" : "danger")}</div>
                  </div>
                </td>
                <td class="num">${r.programs}</td>
                <td>${r.lastAid}</td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted">${t("common.total")}: ${fmtNum(totalRegistered)} / ${fmtNum(totalServed)}</span>
      <button class="btn btn--outline btn--sm" data-export>${icon("download")}${t("rep.exportCsv")}</button>
    </div>
  </div>

  ${fairnessCard()}

  <div class="alert alert--neutral u-mt-4">${icon("shield")}<div>${t("rep.donorNote")}</div></div>`;
}

/* SRS §10.4: monthly fairness report — service rate vs. average need per group. */
const DIM_LABEL = { region: "المنطقة", gender: "رب الأسرة", size: "حجم الأسرة", housing: "السكن" };
const GROUP_LABEL = {
  female_head: "ربة أسرة", male: "رجل", female: "امرأة", unknown: "غير محدد",
  tent: "خيمة / نزوح", displaced_host: "مستضاف", rented_damaged: "مستأجر متضرر", owned_safe: "ملك سليم",
};

function fairnessCard() {
  const f = GOVERNANCE.fairness;
  if (!f) return "";
  const groupName = (g) => (g.dimension === "region" ? regionName(g.group) : GROUP_LABEL[g.group] || g.group);
  const rows = f.groups
    .map((g) => `<tr ${g.flag ? 'style="background:var(--c-danger-soft, #fdecec)"' : ""}>
      <td>${DIM_LABEL[g.dimension]}</td><td class="is-strong">${esc(groupName(g))}</td>
      <td class="num">${fmtNum(g.households)}</td><td class="num">${g.servedRate}%</td>
      <td class="num">${g.avgPriority}</td><td class="num">${g.criticalServedRate}%</td>
      <td>${g.flag ? `<span class="badge badge--danger">فجوة عدالة محتملة</span>` : ""}</td></tr>`)
    .join("");
  return `<div class="card u-mt-4">
    <div class="card__head">
      <div><div class="card__title">${icon("scale")}تقرير العدالة — ${esc(f.month)}</div>
        <p class="card__sub">${esc(f.method)}</p></div>
      <div class="u-row" style="gap:8px">
        ${f.stored ? `<span class="badge badge--neutral">محفوظ</span>` : `<span class="badge badge--info">محسوب الآن</span>`}
        ${sessionUser()?.role === "super_admin" ? `<button class="btn btn--outline btn--sm" data-fairness-generate>${icon("save")}حفظ تقرير الشهر الماضي</button>` : ""}
      </div>
    </div>
    <div class="card__body">
      <div class="u-row u-mb-3" style="gap:8px;flex-wrap:wrap">
        <span class="badge badge--neutral">الإجمالي: ${f.overall.servedRate}% خدمة · متوسط أولوية ${f.overall.avgPriority}</span>
        ${f.flags.length ? f.flags.map((x) => `<span class="badge badge--danger">${esc(x)}</span>`).join("") : `<span class="badge badge--success">لا توجد فئة متأخرة بشكل لافت</span>`}
      </div>
      <div class="table-wrap"><table class="table"><thead><tr>
        <th>البُعد</th><th>الفئة</th><th>الأسر</th><th>نسبة الخدمة</th><th>متوسط الأولوية</th><th>خدمة الحالات الحرجة</th><th></th>
      </tr></thead><tbody>${rows}</tbody></table></div>
    </div>
  </div>`;
}

export function mount(root) {
  qs("[data-print]", root)?.addEventListener("click", () => window.print());
  qs("[data-fairness-generate]", root)?.addEventListener("click", async () => {
    try {
      const r = await actions.generateFairness();
      toast(`تم حفظ تقرير ${r.month}`);
      window.ADL.refresh(["fairness"]);
    } catch (e) {
      toast(e.message, "error");
    }
  });
  qsa("[data-export]", root).forEach((btn) =>
    btn.addEventListener("click", () => {
      toast(t("rep.exporting"), "info");
      setTimeout(async () => {
        const { exportCsv } = await import("../ui.js");
        exportCsv(
          "adl-report-summary.csv",
          [t("rep.colRegion"), t("rep.colRegistered"), t("rep.colServed"), t("rep.colCoverage"), t("rep.colPrograms")],
          REPORT_ROWS.map((r) => [r.region, r.registered, r.served, `${r.coverage}%`, r.programs])
        );
        toast(t("common.exported"));
      }, 600);
    })
  );
  qs("[data-apply]", root)?.addEventListener("click", () => toast(t("common.updated"), "info"));
  qsa("[data-granularity] button", root).forEach((b) =>
    b.addEventListener("click", () => {
      qsa("[data-granularity] button", root).forEach((x) => x.classList.toggle("is-active", x === b));
      toast(`${t("common.date")}: ${b.textContent.trim()}`, "info");
    })
  );
}
