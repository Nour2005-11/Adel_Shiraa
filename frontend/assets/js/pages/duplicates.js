/* ==========================================================================
   S16 — Duplicate review queue · S17 — Comparison & decision
   ========================================================================== */
import { t } from "../i18n.js";
import {
  icon, esc, badge, card, pageHead, emptyState, toast, confirmDialog, qs, qsa, progressBar, priorityPill,
} from "../ui.js";
import { DUPLICATES, duplicateById, householdById, regionName, HOUSEHOLDS, fmtDateTime, fmtDate, BANDS } from "../data.js";
import { navigate } from "../router.js";
import { actions } from "../store.js";

const MATCH_LEVEL = {
  high: { label: "dup.match", tone: "success", icon: "check" },
  medium: { label: "dup.partial", tone: "warn", icon: "minus" },
  low: { label: "dup.noMatch", tone: "neutral", icon: "x" },
};

function scoreLabel(score) {
  if (score >= 85) return { key: "dup.likely", tone: "danger" };
  if (score >= 65) return { key: "dup.needsReview", tone: "warn" };
  return { key: "dup.lowSimilarity", tone: "neutral" };
}

/* -------------------------------- Queue ---------------------------------- */
export function render(ctx) {
  if (ctx.params.id) return compareView(ctx);
  return queueView(ctx);
}

function queueView(ctx) {
  const pending = DUPLICATES.filter((d) => d.status === "pending").length;
  const merged = DUPLICATES.filter((d) => d.status === "merged").length;
  const rejected = DUPLICATES.filter((d) => d.status === "rejected").length;

  return `${pageHead({
    title: t("dup.title"),
    desc: t("dup.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.duplicates")}</span>`,
    actions: `<button class="btn btn--outline" data-refresh>${icon("refresh")}${t("common.refresh")}</button>`,
  })}

  <div class="u-grid u-md-grid-3" style="margin-bottom:16px">
    ${`<article class="kpi"><div class="kpi__top"><span class="kpi__label">${t("dup.statusPending")}</span><span class="kpi__icon kpi__icon--warn">${icon("copy")}</span></div><div class="kpi__value num">${pending}</div><div class="kpi__meta">${t("dup.humanOnly")}</div></article>`}
    ${`<article class="kpi"><div class="kpi__top"><span class="kpi__label">${t("dup.statusMerged")}</span><span class="kpi__icon kpi__icon--success">${icon("check-circle")}</span></div><div class="kpi__value num">${merged}</div><div class="kpi__meta">${t("common.thisMonth")}</div></article>`}
    ${`<article class="kpi"><div class="kpi__top"><span class="kpi__label">${t("dup.statusRejected")}</span><span class="kpi__icon">${icon("x-circle")}</span></div><div class="kpi__value num">${rejected}</div><div class="kpi__meta">${t("common.thisMonth")}</div></article>`}
  </div>

  <div class="card">
    <div class="card__head">
      <div class="toolbar u-grow">
        <select class="select" style="width:auto;min-width:150px" data-filter="status">
          <option value="">${t("common.allStatuses")}</option>
          <option value="pending">${t("dup.statusPending")}</option>
          <option value="merged">${t("dup.statusMerged")}</option>
          <option value="rejected">${t("dup.statusRejected")}</option>
        </select>
        <select class="select" style="width:auto;min-width:160px" data-filter="score">
          <option value="">${t("dup.colScore")}</option>
          <option value="high">≥ 85%</option>
          <option value="mid">65–84%</option>
          <option value="low">&lt; 65%</option>
        </select>
        <span class="toolbar__spacer"></span>
        <span class="u-xs u-muted">${t("dup.humanOnly")}</span>
      </div>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("dup.colPair")}</th><th>${t("dup.colScore")}</th><th>${t("dup.colReasons")}</th>
            <th>${t("common.region")}</th><th>${t("dup.colFlagged")}</th><th>${t("dup.colStatus")}</th><th></th>
          </tr></thead>
          <tbody data-rows>${DUPLICATES.map(rowHtml).join("")}</tbody>
        </table>
      </div>
      <div data-empty class="u-hide">${emptyState({ title: t("dup.emptyTitle"), text: t("dup.emptyText"), iconName: "check-circle" })}</div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <span class="u-xs u-muted">${t("common.synthetic")}</span>
    </div>
  </div>`;
}

function rowHtml(d) {
  const a = householdById(d.a);
  const b = householdById(d.b);
  const label = scoreLabel(d.score);
  const statusMeta = {
    pending: { label: "dup.statusPending", tone: "warn" },
    merged: { label: "dup.statusMerged", tone: "success" },
    rejected: { label: "dup.statusRejected", tone: "neutral" },
  }[d.status];

  return `<tr data-dup="${d.id}" data-status="${d.status}" data-score="${d.score}">
    <td>
      <div class="u-bold" style="color:var(--c-text)">${esc(a?.head || d.a)}</div>
      <div class="u-xs u-muted">${d.a} <span style="color:var(--c-secondary-strong)">↔</span> ${esc(b?.head || d.b)} · ${d.b}</div>
    </td>
    <td>
      <div class="u-row" style="gap:8px">
        <span class="num u-bold">${d.score}%</span>
        <div style="width:64px">${progressBar(d.score, d.score >= 85 ? "danger" : d.score >= 65 ? "warn" : "")}</div>
      </div>
      <div class="u-xs u-mt-1">${badge(t(label.key), label.tone, true)}</div>
    </td>
    <td>
      <div class="u-xs u-soft" style="display:flex;flex-direction:column;gap:2px">
        ${d.reasons.slice(0, 2).map((r) => `<span>• ${esc(r.field)}: ${esc(r.value)}</span>`).join("")}
      </div>
    </td>
    <td>${regionName(a?.region)}</td>
    <td class="u-xs">${fmtDateTime(d.flaggedAt)}</td>
    <td>${badge(t(statusMeta.label), statusMeta.tone, true)}</td>
    <td>
      <div class="table__actions">
        <a class="btn btn--outline btn--sm" href="/duplicates/${d.id}" data-link>${icon("copy")}${t("dup.open")}</a>
      </div>
    </td>
  </tr>`;
}

/* ------------------------------- Comparison ------------------------------ */
function compareField(label, va, vb, level) {
  const meta = MATCH_LEVEL[level];
  return `<div class="record-row" style="grid-template-columns:120px 1fr 1fr">
    <span class="record-row__label">${esc(label)}</span>
    <span class="record-row__value">${esc(va)}</span>
    <span class="record-row__value">${esc(vb)} <span class="match-${level === "high" ? "yes" : level === "medium" ? "partial" : "no"}">${icon(meta.icon, "match-icon")}</span></span>
  </div>`;
}

function compareView(ctx) {
  const d = duplicateById(ctx.params.id) || DUPLICATES[0];
  const a = d && householdById(d.a);
  const b = d && householdById(d.b);
  if (!d || !a || !b) {
    return `${pageHead({ title: t("dup.compareTitle"), breadcrumb: `<a href="/duplicates" data-link>${t("nav.duplicates")}</a>` })}
      ${card({ body: emptyState({ title: t("dup.emptyTitle"), text: t("dup.emptyText"), iconName: "check-circle" }) })}`;
  }
  const label = scoreLabel(d.score);
  const decided = d.status !== "pending";

  const rows = [
    compareField(t("dup.fieldName"), a.head, b.head, d.reasons[0]?.level || "medium"),
    compareField(t("dup.fieldNormalized"), a.head.replace(/ال/g, "ا").trim(), b.head.replace(/ال/g, "ا").trim(), "medium"),
    compareField(t("dup.fieldId"), a.nid, b.nid, d.reasons.find((r) => r.field.includes("هوية"))?.level || "low"),
    compareField(t("dup.fieldPhone"), a.phone, b.phone, d.reasons.find((r) => r.field.includes("هاتف"))?.level || "medium"),
    compareField(t("dup.fieldRegion"), regionName(a.region), regionName(b.region), a.region === b.region ? "high" : "low"),
    compareField(t("dup.fieldSize"), String(a.size), String(b.size), a.size === b.size ? "high" : "low"),
    compareField(t("dup.fieldAddress"), `حي ${regionName(a.region)}`, `حي ${regionName(b.region)}`, a.region === b.region ? "medium" : "low"),
  ].join("");

  return `${pageHead({
    title: t("dup.compareTitle"),
    desc: t("dup.compareSub"),
    breadcrumb: `<a href="/duplicates" data-link>${t("nav.duplicates")}</a> / <span aria-current="page">${d.id}</span>`,
    actions: `<a class="btn btn--outline" href="/duplicates" data-link>${icon("arrow-right")}${t("common.back")}</a>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body">
      <div class="u-row u-row--between u-row--wrap" style="gap:16px">
        <div class="score-meter">
          <div>
            <div class="score-meter__value num">${d.score}%</div>
            <div class="score-meter__label">${t("common.confidence")}</div>
          </div>
          <div style="min-width:180px;flex:1">
            ${progressBar(d.score, d.score >= 85 ? "danger" : d.score >= 65 ? "warn" : "success")}
            <div class="u-mt-2">${badge(t(label.key), label.tone, true)} ${badge(`${d.reasons.length} ${t("dup.colReasons")}`, "neutral")}</div>
          </div>
        </div>
        <div class="u-row u-row--wrap" style="gap:8px">
          ${decided ? badge(t(d.status === "merged" ? "dup.statusMerged" : "dup.statusRejected"), d.status === "merged" ? "success" : "neutral", true) : badge(t("dup.statusPending"), "warn", true)}
          <span class="u-xs u-muted">${t("dup.humanOnly")}</span>
        </div>
      </div>
    </div>
  </div>

  <div class="card u-mb-4">
    <div class="card__head">
      <div class="card__title">${icon("copy")}${t("dup.why")}</div>
      <span class="u-xs u-muted">${fmtDateTime(d.flaggedAt)} · ${esc(d.flaggedBy)}</span>
    </div>
    <div class="card__body">
      <div class="u-grid u-md-grid-2" style="gap:10px">
        ${d.reasons
          .map((r) => {
            const m = MATCH_LEVEL[r.level];
            return `<div class="u-row u-row--between" style="padding:8px 12px;border:1px solid var(--c-border);border-radius:8px;gap:8px">
              <span class="u-sm">${esc(r.field)}</span>
              <span class="u-row" style="gap:6px">${badge(r.value, m.tone, true)}</span>
            </div>`;
          })
          .join("")}
      </div>
    </div>
  </div>

  <div class="card u-mb-4">
    <div class="card__head">
      <div class="card__title">${icon("users")}${t("common.compare")}</div>
      <div class="u-row" style="gap:12px">
        <span class="u-xs u-muted">${d.a}</span><span class="u-xs u-muted">${d.b}</span>
      </div>
    </div>
    <div class="card__body card__body--flush">
      <div class="compare-grid" style="padding:16px">
        <div class="record-panel">
          <div class="record-panel__head">
            <span class="avatar avatar--sm">${a.head.slice(0, 1)}</span>
            <div class="u-grow">
              <div class="u-bold">${esc(a.head)}</div>
              <div class="u-xs u-muted">${a.id}</div>
            </div>
            ${priorityPill(a.score, a.band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}
          </div>
          <div class="record-rows">
            <div class="record-row"><span class="record-row__label">${t("dup.fieldPhone")}</span><span class="record-row__value num" dir="ltr">${a.phone}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldId")}</span><span class="record-row__value num" dir="ltr">${a.nid}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldRegion")}</span><span class="record-row__value">${regionName(a.region)}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldSize")}</span><span class="record-row__value num">${a.size}</span></div>
            <div class="record-row"><span class="record-row__label">${t("hh.colLastAid")}</span><span class="record-row__value">${fmtDate(a.lastAid)}</span></div>
            <div class="record-row"><span class="record-row__label">${t("common.createdAt")}</span><span class="record-row__value">${fmtDate(a.created)}</span></div>
          </div>
        </div>
        <div class="record-panel">
          <div class="record-panel__head">
            <span class="avatar avatar--sm avatar--gold">${b.head.slice(0, 1)}</span>
            <div class="u-grow">
              <div class="u-bold">${esc(b.head)}</div>
              <div class="u-xs u-muted">${b.id}</div>
            </div>
            ${priorityPill(b.score, b.band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}
          </div>
          <div class="record-rows">
            <div class="record-row"><span class="record-row__label">${t("dup.fieldPhone")}</span><span class="record-row__value num" dir="ltr">${b.phone}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldId")}</span><span class="record-row__value num" dir="ltr">${b.nid}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldRegion")}</span><span class="record-row__value">${regionName(b.region)}</span></div>
            <div class="record-row"><span class="record-row__label">${t("dup.fieldSize")}</span><span class="record-row__value num">${b.size}</span></div>
            <div class="record-row"><span class="record-row__label">${t("hh.colLastAid")}</span><span class="record-row__value">${fmtDate(b.lastAid)}</span></div>
            <div class="record-row"><span class="record-row__label">${t("common.createdAt")}</span><span class="record-row__value">${fmtDate(b.created)}</span></div>
          </div>
        </div>
      </div>

      <div style="border-top:1px solid var(--c-border)">
        <div class="record-row" style="grid-template-columns:120px 1fr 1fr;background:var(--c-surface-2);font-weight:700">
          <span class="record-row__label">${t("common.compare")}</span>
          <span class="u-xs">${d.a}</span>
          <span class="u-xs">${d.b}</span>
        </div>
        ${rows}
      </div>
    </div>
  </div>

  ${
    decided
      ? `<div class="card"><div class="card__body">
          <div class="u-row" style="gap:12px">
            <span class="kpi__icon kpi__icon--success">${icon("check-circle")}</span>
            <div class="u-grow">
              <div class="u-sm u-bold">${t(d.status === "merged" ? "dup.statusMerged" : "dup.statusRejected")}</div>
              <div class="u-xs u-muted">${esc(d.decision.by)} · ${fmtDateTime(d.decision.at)}</div>
              <p class="u-sm u-soft u-mt-2">${esc(d.decision.note)}</p>
            </div>
          </div>
        </div></div>`
      : `<div class="card">
          <div class="card__head"><div class="card__title">${icon("edit")}${t("dup.decisionNote")}</div></div>
          <div class="card__body">
            <div class="field">
              <label class="field__label" for="decisionNote">${t("dup.decisionNote")} <span class="req">*</span></label>
              <textarea class="textarea" id="decisionNote" placeholder="${t("dup.decisionNotePlaceholder")}" data-note></textarea>
              <span class="field__hint">${t("common.reasonRequired")}</span>
            </div>
            <div class="alert alert--warn u-mt-4">${icon("alert-triangle")}<div>${t("dup.humanOnly")}</div></div>
          </div>
          <div class="card__foot">
            <button class="btn btn--outline" data-reject>${icon("x")}${t("dup.reject")}</button>
            <button class="btn btn--danger" data-merge>${icon("copy")}${t("dup.merge")}</button>
          </div>
        </div>`
  }`;
}

/* --------------------------------- Mount --------------------------------- */
export function mount(root, ctx) {
  if (ctx.params.id) return mountCompare(root, ctx);

  const tbody = qs("[data-rows]", root);
  let filters = { status: "", score: "" };

  const paint = () => {
    const rows = qsa("[data-dup]", tbody);
    let visible = 0;
    rows.forEach((r) => {
      const score = Number(r.getAttribute("data-score"));
      const status = r.getAttribute("data-status");
      const matchStatus = !filters.status || status === filters.status;
      const matchScore =
        !filters.score ||
        (filters.score === "high" && score >= 85) ||
        (filters.score === "mid" && score >= 65 && score < 85) ||
        (filters.score === "low" && score < 65);
      const show = matchStatus && matchScore;
      r.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
    qs("[data-empty]", root).classList.toggle("u-hide", visible > 0);
    qs("[data-count]", root).textContent = `${t("common.showing")} ${visible} ${t("common.of")} ${DUPLICATES.length}`;
  };

  qsa("[data-filter]", root).forEach((sel) =>
    sel.addEventListener("change", () => {
      filters[sel.getAttribute("data-filter")] = sel.value;
      paint();
    })
  );
  qs("[data-refresh]", root)?.addEventListener("click", () => window.ADL.refresh(["duplicates"]));
  paint();
}

function mountCompare(root, ctx) {
  const d = duplicateById(ctx.params.id);
  if (!d || d.status !== "pending") return;

  const note = () => qs("[data-note]", root)?.value.trim() || "";

  const decide = (type) => {
    const value = note();
    if (value.length < 8) {
      qs("[data-note]", root).setAttribute("aria-invalid", "true");
      toast(t("dup.noteRequired"), "error");
      return;
    }
    confirmDialog({
      title: type === "merged" ? t("dup.confirmMergeTitle") : t("dup.confirmRejectTitle"),
      text: type === "merged" ? t("dup.confirmMergeText") : t("dup.confirmRejectText"),
      confirmLabel: type === "merged" ? t("dup.merge") : t("dup.reject"),
      tone: type === "merged" ? "danger" : "primary",
      onConfirm: async () => {
        try {
          // Merge keeps the older record as primary and re-links aid, members and appointments (US-13).
          await actions.resolveDuplicate(d.id, type, value);
        } catch (e) {
          toast(e.message, "error");
          return;
        }
        toast(t(type === "merged" ? "dup.mergedToast" : "dup.rejectedToast"));
        setTimeout(() => navigate("/duplicates"), 600);
      },
    });
  };

  qs("[data-merge]", root)?.addEventListener("click", () => decide("merged"));
  qs("[data-reject]", root)?.addEventListener("click", () => decide("rejected"));
}
