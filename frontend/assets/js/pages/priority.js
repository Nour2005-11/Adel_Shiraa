/* ==========================================================================
   S18 — Priority management · S19 — Score detail & override
   ========================================================================== */
import { t } from "../i18n.js";
import {
  icon, esc, badge, card, pageHead, emptyState, toast, openModal, confirmDialog, qs, qsa,
  priorityPill, progressBar, scoreDial, kpi,
} from "../ui.js";
import {
  HOUSEHOLDS, householdById, BANDS, FACTORS, REGIONS, regionName, fmtDate, daysAgo, computePriority, HOUSEHOLD_AUDIT, fmtDateTime, SEVERITY, HOUSING, WEIGHT_VERSIONS, sessionUser,
} from "../data.js";
import { actions, GOVERNANCE, SEV_OUT, HOUSING_OUT } from "../store.js";

const bandLabel = (band) => BANDS[band]?.ar || band;
const bandTone = (band) => (band === "critical" ? "danger" : band === "high" ? "warn" : band === "medium" ? "info" : "success");

/* Re-assessment requests (SRS §10.4): pending list; reviewers decide and may update the assessment. */
function reassessmentsCard() {
  const list = GOVERNANCE.reassessments || [];
  if (!list.length) return "";
  const canDecide = ["reviewer", "super_admin"].includes(sessionUser()?.role);
  return card({
    title: `طلبات إعادة التقييم (${list.length})`,
    iconName: "refresh",
    flush: true,
    body: `<div class="table-wrap"><table class="table"><thead><tr>
        <th>${t("prio.colHousehold")}</th><th>${t("prio.colScore")}</th><th>السبب</th><th>مقدّم الطلب</th><th></th></tr></thead><tbody>
      ${list.map((r) => `<tr>
        <td><a class="table__link" href="/priority/${esc(r.householdId)}" data-link>${esc(r.householdName || r.householdId)}</a><div class="u-xs u-muted num">${esc(r.householdId)}</div></td>
        <td class="num">${r.priorityScore ?? "—"}</td>
        <td class="u-xs" style="max-width:320px">${esc(r.reason)}</td>
        <td class="u-xs">${esc(r.requestedBy || "—")}<div class="u-muted">${fmtDateTime(r.createdAt)}</div></td>
        <td>${canDecide ? `<button class="btn btn--outline btn--sm" data-resolve="${esc(r.id)}">البت في الطلب</button>` : ""}</td>
      </tr>`).join("")}
    </tbody></table></div>`,
  }) + `<div class="u-mb-4"></div>`;
}

function openResolve(r) {
  openModal({
    title: "البت في طلب إعادة التقييم",
    sub: `${r.householdName || r.householdId} · ${r.householdId}`,
    body: `<div class="u-col" style="gap:14px">
      <div class="alert alert--neutral">${icon("info")}<div>${esc(r.reason)}</div></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label class="field__label">القرار</label>
          <select class="select" data-decision><option value="resolved">قبول وتحديث التقييم</option><option value="rejected">رفض الطلب</option></select></div>
        <div class="field"><label class="field__label">${t("reg.severity")} (اختياري)</label>
          <select class="select" data-severity><option value="">— دون تغيير —</option>${Object.entries(SEVERITY).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}</select></div>
        <div class="field"><label class="field__label">${t("reg.housing")} (اختياري)</label>
          <select class="select" data-housing><option value="">— دون تغيير —</option>${Object.entries(HOUSING).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}</select></div>
      </div>
      <div class="field"><label class="field__label">التبرير <span class="req">*</span></label><textarea class="textarea" data-resolution></textarea></div>
    </div>`,
    footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button><button class="btn btn--primary" data-save>${icon("save")}${t("common.save")}</button>`,
    onMount: (el, close) => {
      el.querySelector("[data-save]").addEventListener("click", async () => {
        const resolution = el.querySelector("[data-resolution]").value.trim();
        if (resolution.length < 5) return toast(t("common.reasonRequired"), "error");
        const sev = el.querySelector("[data-severity]").value;
        const housing = el.querySelector("[data-housing]").value;
        try {
          await actions.resolveReassessment(r.id, {
            decision: el.querySelector("[data-decision]").value, resolution,
            ...(sev ? { severity: SEV_OUT[sev] } : {}), ...(housing ? { housing: HOUSING_OUT[housing] } : {}),
          });
        } catch (e) {
          return toast(Object.values(e.details?.fields || {})[0]?.[0] || e.message, "error");
        }
        close();
        toast(t("common.saved"));
        window.ADL.refresh();
      });
    },
  });
}

/* --------------------------------- List ---------------------------------- */
function listView(ctx) {
  const ranked = [...HOUSEHOLDS].sort((a, b) => b.score - a.score);
  const counts = {
    critical: HOUSEHOLDS.filter((h) => h.band === "critical").length,
    high: HOUSEHOLDS.filter((h) => h.band === "high").length,
    medium: HOUSEHOLDS.filter((h) => h.band === "medium").length,
    low: HOUSEHOLDS.filter((h) => h.band === "low").length,
  };

  const rows = ranked
    .map((h, i) => {
      const top = [...h.priority.factors].sort((a, b) => b.contribution - a.contribution).slice(0, 2);
      return `<tr data-hh="${h.id}" data-band="${h.band}" data-region="${h.region}">
        <td class="num u-muted">${i + 1}</td>
        <td>
          <a class="table__link" href="/households/${h.id}" data-link>${esc(h.head)}</a>
          <div class="u-xs u-muted num">${h.id} · ${regionName(h.region)}</div>
        </td>
        <td>
          <div class="u-row" style="gap:8px">
            <span class="num u-bold" style="color:var(--c-primary-ink)">${h.score}</span>
            <div style="width:70px">${progressBar(h.score, h.band === "critical" ? "danger" : h.band === "high" ? "warn" : h.band === "medium" ? "" : "success")}</div>
          </div>
          ${h.override ? `<span class="u-xs" style="color:var(--c-warning)">${icon("edit", "match-icon")} ${t("prio.overriddenBy")}</span>` : ""}
        </td>
        <td>${badge(bandLabel(h.band), bandTone(h.band), true)}</td>
        <td class="u-xs u-soft">${top.map((f) => `${f.ar} <span class="num">(${f.contribution})</span>`).join("<br />")}</td>
        <td class="num">${daysAgo(h.lastAid)}</td>
        <td>${fmtDate(h.lastAid)}</td>
        <td>
          <div class="table__actions">
            <a class="btn btn--ghost btn--sm" href="/priority/${h.id}" data-link>${t("profile.viewPriority")}</a>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  return `${pageHead({
    title: t("prio.title"),
    desc: t("prio.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.priority")}</span>`,
    actions: `<button class="btn btn--outline" data-export>${icon("download")}${t("common.export")}</button>`,
  })}

  <div class="u-grid u-md-grid-2 u-lg-grid-4" style="margin-bottom:16px">
    ${kpi({ label: t("prio.bandCritical"), value: String(counts.critical), iconName: "alert-triangle", tone: "danger" })}
    ${kpi({ label: t("prio.bandHigh"), value: String(counts.high), iconName: "arrow-up", tone: "warn" })}
    ${kpi({ label: t("prio.bandMedium"), value: String(counts.medium), iconName: "minus" })}
    ${kpi({ label: t("prio.bandLow"), value: String(counts.low), iconName: "check", tone: "success" })}
  </div>

  <div class="alert alert--info u-mb-4">${icon("scale")}<div>${t("prio.advisoryNote")}</div></div>

  ${reassessmentsCard()}

  <div class="card">
    <div class="card__head">
      <div class="toolbar u-grow">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("common.searchPlaceholder")}" data-search /></div>
        <select class="select" style="width:auto;min-width:150px" data-filter="band">
          <option value="">${t("common.all")} · ${t("prio.colBand")}</option>
          <option value="critical">${BANDS.critical.ar}</option><option value="high">${BANDS.high.ar}</option>
          <option value="medium">${BANDS.medium.ar}</option><option value="low">${BANDS.low.ar}</option>
        </select>
        <select class="select" style="width:auto;min-width:150px" data-filter="region">
          <option value="">${t("common.allRegions")}</option>
          ${REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join("")}
        </select>
        <span class="toolbar__spacer"></span>
        <span class="u-xs u-muted">${t("prio.householdsRanked", { n: HOUSEHOLDS.length })}</span>
      </div>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("prio.colRank")}</th><th>${t("prio.colHousehold")}</th><th>${t("prio.colScore")}</th><th>${t("prio.colBand")}</th>
            <th>${t("prio.colFactors")}</th><th>${t("profile.daysSince")}</th><th>${t("prio.colLastAid")}</th><th></th>
          </tr></thead>
          <tbody data-rows>${rows}</tbody>
        </table>
      </div>
      <div data-empty class="u-hide">${emptyState({ title: t("common.noResults"), text: t("common.noResultsText"), iconName: "search" })}</div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <span class="u-xs u-muted">${t("prio.weightsVersion")}: ${WEIGHT_VERSIONS.find((v) => v.active)?.version || "—"} · 100%</span>
    </div>
  </div>`;
}

/* -------------------------------- Detail --------------------------------- */
function detailView(ctx) {
  const h = householdById(ctx.params.householdId);
  if (!h) {
    return `${pageHead({ title: t("prio.detailTitle") })}
      ${card({
        body: emptyState({
          title: t("prio.notFound"),
          text: t("prio.notFoundText", { id: ctx.params.householdId }),
          iconName: "gauge",
          action: `<a class="btn btn--primary" href="/priority" data-link>${t("prio.backToList")}</a>`,
        }),
      })}`;
  }
  const computed = computePriority(h);
  const effective = h.override ? h.override.score : computed.total;
  const band = effective >= 75 ? "critical" : effective >= 50 ? "high" : effective >= 25 ? "medium" : "low";

  const factors = computed.factors
    .map((f) => {
      const rawLabel = {
        days_since_last_aid: `${computed.days} ${t("common.dayShort")}`,
        vulnerable_groups: `${h.vulnerable}`,
        household_size: `${h.size}`,
        housing_status: HOUSING[h.housing]?.ar,
        female_headed: h.femaleHeaded || h.fatherOrphaned ? t("common.yes") : t("common.no"),
        need_severity: SEVERITY[h.severity]?.ar,
        income: h.income,
      }[f.key];
      return `<div class="factor">
        <div class="factor__head">
          <span class="factor__name">${f.ar} <span class="factor__weight">${f.weight}%</span></span>
          <span class="factor__contrib num">+${f.contribution}</span>
        </div>
        ${progressBar((f.contribution / f.weight) * 100, f.contribution / f.weight > 0.7 ? "danger" : f.contribution / f.weight > 0.4 ? "warn" : "success")}
        <div class="factor__detail u-row u-row--between">
          <span>${t("prio.computed")}: ${Math.round(f.normalized * 100)}%</span>
          <span>${esc(String(rawLabel ?? ""))}</span>
        </div>
      </div>`;
    })
    .join("");

  return `${pageHead({
    title: t("prio.detailTitle"),
    desc: `${h.head} · ${h.id}`,
    breadcrumb: `<a href="/priority" data-link>${t("nav.priority")}</a> / <span aria-current="page" class="num">${h.id}</span>`,
    actions: `<a class="btn btn--outline" href="/households/${h.id}" data-link>${icon("user")}${t("profile.title")}</a>
      ${["reviewer", "super_admin"].includes(sessionUser()?.role) ? `<button class="btn btn--primary" data-override>${icon("edit")}${t("prio.override")}</button>` : ""}`,
  })}

  <div class="u-grid u-lg-grid-3" style="gap:16px;align-items:start">
    <div class="u-col" style="gap:16px">
      <div class="card">
        <div class="card__body">
          <div class="score-hero">
            ${scoreDial(effective, band)}
            <div class="u-grow">
              ${priorityPill(effective, band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}
              <dl class="dl u-mt-3" style="grid-template-columns:1fr auto">
                <dt>${t("prio.computed")}</dt><dd class="num">${computed.total}</dd>
                <dt>${t("prio.effective")}</dt><dd class="num">${effective}</dd>
                <dt>${t("prio.weightsVersion")}</dt><dd>v${h.priority.weightsVersion ?? "—"}</dd>
              </dl>
            </div>
          </div>
          ${h.override
            ? `<div class="alert alert--warn u-mt-4">${icon("edit")}<div>
                <strong>${t("prio.overriddenBy")}: ${h.override.by}</strong>
                <div class="u-xs u-mt-1">${h.override.reason}</div>
                <div class="u-xs u-muted">${fmtDateTime(h.override.at)}</div>
              </div></div>`
            : ""}
          <div class="alert alert--neutral u-mt-4">${icon("info")}<div>${t("prio.advisoryNote")}</div></div>
        </div>
      </div>

      <div class="card">
        <div class="card__head"><div class="card__title">${icon("user")}${t("profile.overview")}</div></div>
        <div class="card__body">
          <dl class="dl">
            <dt>${t("common.region")}</dt><dd>${regionName(h.region)}</dd>
            <dt>${t("reg.size")}</dt><dd class="num">${h.size}</dd>
            <dt>${t("reg.housing")}</dt><dd>${HOUSING[h.housing]?.ar}</dd>
            <dt>${t("reg.severity")}</dt><dd>${SEVERITY[h.severity]?.ar}</dd>
            <dt>${t("hh.colLastAid")}</dt><dd>${fmtDate(h.lastAid)}</dd>
            <dt>${t("profile.daysSince")}</dt><dd class="num">${computed.days}</dd>
          </dl>
        </div>
      </div>
    </div>

    <div class="span-2">
      <div class="card">
        <div class="card__head">
          <div>
            <div class="card__title">${icon("gauge")}${t("prio.factorBreakdown")}</div>
            <p class="card__sub">${t("prio.factorHint")}</p>
          </div>
          <span class="badge badge--neutral">${t("prio.weightsVersion")} v${h.priority.weightsVersion ?? "—"}</span>
        </div>
        <div class="card__body">
          <div class="factor-list">${factors}</div>
          <div class="u-divider"></div>
          <div class="u-row u-row--between">
            <span class="u-sm u-bold">${t("common.total")}</span>
            <span class="u-bold num" style="font-size:var(--fs-lg);color:var(--c-primary)">${computed.total} / 100</span>
          </div>
        </div>
        <div class="card__foot">
          <span class="u-xs u-muted">${t("admin.weights.note")}</span>
          <a class="btn btn--ghost btn--sm" href="/admin/priority-weights" data-link>${t("nav.weights")}${icon("arrow-left")}</a>
        </div>
      </div>

      <div class="card u-mt-4">
        <div class="card__head"><div class="card__title">${icon("history")}${t("profile.historyTab")}</div></div>
        <div class="card__body">
          <div class="timeline">
            ${(h.override
              ? [{ at: h.override.at, title: t("prio.override"), desc: `${h.override.by} — ${h.override.reason}` }]
              : []
            )
              .concat(
                (HOUSEHOLD_AUDIT[h.id] || []).map((a) => ({ at: a.at, title: a.actionLabel, desc: `${a.actor} — ${a.detail}` }))
              )
              .slice(0, 4)
              .map((e) => `<div class="timeline__item"><div class="timeline__time">${fmtDateTime(e.at)}</div><div class="timeline__title">${e.title}</div><div class="timeline__desc">${esc(e.desc)}</div></div>`)
              .join("") || `<p class="u-sm u-muted">${t("common.noData")}</p>`}
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

/* --------------------------------- Mount --------------------------------- */
export function render(ctx) {
  if (ctx.params.householdId) return detailView(ctx);
  return listView(ctx);
}

export function mount(root, ctx) {
  if (ctx.params.householdId) {
    if (!householdById(ctx.params.householdId)) return;
    return mountDetail(root, ctx);
  }

  qsa("[data-resolve]", root).forEach((b) =>
    b.addEventListener("click", () => openResolve(GOVERNANCE.reassessments.find((r) => r.id === b.getAttribute("data-resolve"))))
  );
  const rows = qsa("[data-hh]", root);
  let filters = { q: "", band: "", region: "" };
  const paint = () => {
    let visible = 0;
    rows.forEach((r) => {
      const q = filters.q.toLowerCase();
      const text = r.textContent.toLowerCase();
      const show =
        (!q || text.includes(q)) &&
        (!filters.band || r.getAttribute("data-band") === filters.band) &&
        (!filters.region || r.getAttribute("data-region") === filters.region);
      r.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
    qs("[data-empty]", root).classList.toggle("u-hide", visible > 0);
    qs("[data-count]", root).textContent = `${t("common.showing")} ${visible} ${t("common.of")} ${HOUSEHOLDS.length}`;
  };
  qs("[data-search]", root).addEventListener("input", (e) => {
    filters.q = e.target.value;
    paint();
  });
  qsa("[data-filter]", root).forEach((sel) =>
    sel.addEventListener("change", () => {
      filters[sel.getAttribute("data-filter")] = sel.value;
      paint();
    })
  );
  qs("[data-export]", root)?.addEventListener("click", async () => {
    const { exportCsv } = await import("../ui.js");
    exportCsv(
      "adl-priority.csv",
      [t("prio.colRank"), t("hh.colHead"), t("prio.colScore"), t("prio.colBand"), t("common.region")],
      [...HOUSEHOLDS].sort((a, b) => b.score - a.score).map((h, i) => [i + 1, h.head, h.score, bandLabel(h.band), regionName(h.region)])
    );
    toast(t("common.exported"));
  });
  paint();
}

function mountDetail(root, ctx) {
  const h = householdById(ctx.params.householdId) || HOUSEHOLDS[0];
  qs("[data-override]", root)?.addEventListener("click", () => {
    const current = h.override ? h.override.score : computePriority(h).total;
    openModal({
      title: t("prio.overrideTitle"),
      sub: `${h.head} · ${h.id}`,
      body: `<div class="u-col" style="gap:14px">
        <div class="alert alert--info">${icon("info")}<div>${t("prio.overrideText")}</div></div>
        <div class="field">
          <label class="field__label" for="newScore">${t("prio.newScore")} <span class="req">*</span></label>
          <input class="input" id="newScore" type="number" min="0" max="100" value="${current}" data-score />
          <span class="field__hint">${t("prio.computed")}: ${computePriority(h).total}</span>
        </div>
        <div class="field">
          <label class="field__label" for="overrideReason">${t("prio.overrideReason")} <span class="req">*</span></label>
          <textarea class="textarea" id="overrideReason" placeholder="${t("prio.overrideReasonPlaceholder")}" data-reason></textarea>
          <span class="field__hint">${t("common.reasonRequired")}</span>
        </div>
      </div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
        <button class="btn btn--primary" data-save>${icon("save")}${t("common.save")}</button>`,
      onMount: (el, close) => {
        el.querySelector("[data-save]").addEventListener("click", () => {
          const score = Number(el.querySelector("[data-score]").value);
          const reason = el.querySelector("[data-reason]").value.trim();
          if (reason.length < 8) {
            el.querySelector("[data-reason]").setAttribute("aria-invalid", "true");
            toast(t("common.reasonRequired"), "error");
            return;
          }
          close();
          confirmDialog({
            title: t("prio.overrideTitle"),
            text: t("prio.overrideText"),
            confirmLabel: t("common.confirm"),
            onConfirm: async () => {
              try {
                // Reason is mandatory and the override expires after 30 days by default (FR-24).
                await actions.overridePriority(h.id, score, reason);
              } catch (e) {
                toast(Object.values(e.details?.fields || {})[0]?.[0] || e.message, "error");
                return;
              }
              toast(t("prio.overrideSaved"));
              window.ADL.refresh();
            },
          });
        });
      },
    });
  });
}
