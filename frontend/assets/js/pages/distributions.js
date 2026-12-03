/* ==========================================================================
   S12 — Distribution programs · S13 — Create program
   S14 — Suggested households & scheduling · S15 — Daily distribution
   ========================================================================== */
import { t } from "../i18n.js";
import {
  icon, esc, badge, card, pageHead, emptyState, toast, openModal, confirmDialog, qs, qsa, priorityPill, progressBar, kpi,
  dateOptions, timeOptions,
} from "../ui.js";
import {
  DISTRIBUTIONS, distributionById, PROGRAM_STATUS, AID_TYPES, aidName, ORGS, orgName, REGIONS, regionName,
  HOUSEHOLDS, householdById, BANDS, APPOINTMENTS, fmtDate, fmtNum, fmtDateTime, daysAgo, SUGGESTED, todayIso, sessionUser,
} from "../data.js";
import { navigate } from "../router.js";
import { actions } from "../store.js";

const apiMessage = (e) => Object.values(e.details?.fields || {})[0]?.[0] || e.message;
const DIST_STATUS_OUT = { draft: "draft", scheduled: "scheduled", in_progress: "running", completed: "done", cancelled: "cancelled" };

/* ------------------------------- List (S12) ------------------------------- */
function programCard(d) {
  const st = PROGRAM_STATUS[d.status];
  const pct = d.assigned ? Math.round((d.attended / d.assigned) * 100) : 0;
  return `<article class="program-card">
    <div class="program-card__top">
      <div>
        <div class="program-card__title">${esc(d.name)}</div>
        <div class="program-card__meta">
          <span>${icon("package")}${aidName(d.aid)}</span>
          <span>${icon("map-pin")}${esc(d.site)}</span>
          <span>${icon("calendar")}${fmtDate(d.date)}</span>
          <span>${icon("clock")}<span class="num" dir="ltr">${d.start}–${d.end}</span></span>
        </div>
      </div>
      ${badge(st.ar, st.badge, true)}
    </div>
    <div class="u-row" style="gap:20px;flex-wrap:wrap">
      <div class="kv-strip__item"><span class="kv-strip__label">${t("dist.colQty")}</span><span class="kv-strip__value num">${fmtNum(d.qty)}</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("dist.colCapacity")}</span><span class="kv-strip__value num">${d.capacity}</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("dist.assigned")}</span><span class="kv-strip__value num">${fmtNum(d.assigned)}</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("dist.attended")}</span><span class="kv-strip__value num">${fmtNum(d.attended)}</span></div>
    </div>
    <div>
      ${progressBar(pct, pct > 70 ? "success" : pct > 30 ? "warn" : "")}
      <div class="u-xs u-muted u-mt-1">${t("today.progress", { n: fmtNum(d.attended), total: fmtNum(d.assigned) })}</div>
    </div>
    <div class="program-card__foot">
      <a class="btn btn--outline btn--sm" href="/distributions/${d.id}/schedule" data-link>${icon("users")}${t("dist.suggested")}</a>
      <a class="btn btn--primary btn--sm" href="/distributions/${d.id}/today" data-link>${icon("truck")}${t("dist.openToday")}</a>
      <button class="btn btn--ghost btn--sm" data-edit="${d.id}">${icon("edit")}${t("common.edit")}</button>
    </div>
  </article>`;
}

function listView() {
  const active = DISTRIBUTIONS.filter((d) => d.status === "in_progress").length;
  const scheduled = DISTRIBUTIONS.filter((d) => d.status === "scheduled").length;
  const completed = DISTRIBUTIONS.filter((d) => d.status === "completed").length;

  return `${pageHead({
    title: t("dist.title"),
    desc: t("dist.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.distributions")}</span>`,
    actions: `<div class="segmented" data-view-toggle>
        <button class="is-active" data-view="cards">${icon("grid")}</button>
        <button data-view="table">${icon("list")}</button>
      </div>
      <a class="btn btn--primary" href="/distributions/new" data-link>${icon("plus")}${t("dist.new")}</a>`,
  })}

  <div class="u-grid u-md-grid-3 u-lg-grid-3" style="margin-bottom:16px">
    ${kpi({ label: PROGRAM_STATUS.in_progress.ar, value: String(active), iconName: "truck", tone: "warn" })}
    ${kpi({ label: PROGRAM_STATUS.scheduled.ar, value: String(scheduled), iconName: "calendar", tone: "" })}
    ${kpi({ label: PROGRAM_STATUS.completed.ar, value: String(completed), iconName: "check-circle", tone: "success" })}
  </div>

  <div class="u-col" style="gap:12px" data-cards>${DISTRIBUTIONS.map(programCard).join("")}</div>

  <div class="card u-hide" data-table>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("dist.colProgram")}</th><th>${t("dist.colAid")}</th><th>${t("dist.colQty")}</th><th>${t("dist.colSite")}</th>
            <th>${t("dist.colDate")}</th><th>${t("dist.colWindow")}</th><th>${t("dist.colCapacity")}</th><th>${t("common.status")}</th><th></th>
          </tr></thead>
          <tbody>
            ${DISTRIBUTIONS.map(
              (d) => `<tr>
                <td class="is-strong">${esc(d.name)}</td>
                <td>${aidName(d.aid)}</td>
                <td class="num">${fmtNum(d.qty)}</td>
                <td>${esc(d.site)}</td>
                <td>${fmtDate(d.date)}</td>
                <td class="num" dir="ltr">${d.start}–${d.end}</td>
                <td class="num">${d.capacity}</td>
                <td>${badge(PROGRAM_STATUS[d.status].ar, PROGRAM_STATUS[d.status].badge, true)}</td>
                <td><a class="btn btn--ghost btn--sm" href="/distributions/${d.id}/today" data-link>${t("common.open")}</a></td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="alert alert--warn u-mt-4">${icon("alert-triangle")}<div>${t("dist.note")}</div></div>`;
}

function mountList(root) {
  qsa("[data-view]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = btn.getAttribute("data-view");
      qsa("[data-view]", root).forEach((b) => b.classList.toggle("is-active", b === btn));
      qs("[data-cards]", root).classList.toggle("u-hide", v !== "cards");
      qs("[data-table]", root).classList.toggle("u-hide", v !== "table");
    });
  });
  qsa("[data-edit]", root).forEach((b) => b.addEventListener("click", () => navigate(`/distributions/new?edit=${b.getAttribute("data-edit")}`)));
}

/* ------------------------------ Create (S13) ------------------------------ */
function newView(ctx) {
  const editing = ctx.query.edit ? distributionById(ctx.query.edit) : null;
  const d = editing || { name: "", aid: "food", org: sessionUser()?.org, qty: 1000, site: "", region: REGIONS[0]?.id, date: todayIso(), start: "08:00", end: "14:00", capacity: 50, status: "draft", slotMinutes: 30 };

  return `${pageHead({
    title: editing ? t("dist.editTitle") : t("dist.newTitle"),
    desc: t("dist.formSub"),
    breadcrumb: `<a href="/distributions" data-link>${t("nav.distributions")}</a> / <span aria-current="page">${editing ? t("common.edit") : t("dist.new")}</span>`,
    actions: `<a class="btn btn--outline" href="/distributions" data-link>${icon("arrow-right")}${t("common.cancel")}</a>`,
  })}

  <form data-program-form novalidate>
    <div class="u-grid u-lg-grid-3" style="gap:16px;align-items:start">
      <div class="u-col span-2" style="gap:16px">
        <div class="card">
          <div class="card__body">
            <h2 class="form-section__title">${icon("truck")}${t("dist.colProgram")}</h2>
            <div class="form-grid form-grid--2">
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="pName">${t("dist.name")} <span class="req">*</span></label>
                <input class="input" id="pName" value="${esc(d.name)}" placeholder="توزيع سلال غذائية — غزة" required />
              </div>
              <div class="field">
                <label class="field__label" for="pOrg">${t("common.organization")}</label>
                <select class="select" id="pOrg">${ORGS.filter((o) => o.type !== "platform").map((o) => `<option value="${o.id}" ${o.id === d.org ? "selected" : ""}>${o.name}</option>`).join("")}</select>
              </div>
              <div class="field">
                <label class="field__label" for="pAid">${t("common.aidType")} <span class="req">*</span></label>
                <select class="select" id="pAid">${AID_TYPES.map((a) => `<option value="${a.id}" ${a.id === d.aid ? "selected" : ""}>${a.name}</option>`).join("")}</select>
              </div>
              <div class="field">
                <label class="field__label" for="pQty">${t("dist.colQty")} <span class="req">*</span></label>
                <input class="input" id="pQty" type="number" min="1" value="${d.qty}" required />
              </div>
              <div class="field">
                <label class="field__label" for="pStatus">${t("common.status")}</label>
                <select class="select" id="pStatus">${Object.entries(PROGRAM_STATUS).map(([k, v]) => `<option value="${k}" ${k === d.status ? "selected" : ""}>${v.ar}</option>`).join("")}</select>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card__body">
            <h2 class="form-section__title">${icon("map-pin")}${t("dist.colSite")}</h2>
            <div class="form-grid form-grid--2">
              <div class="field">
                <label class="field__label" for="pSite">${t("common.site")} <span class="req">*</span></label>
                <input class="input" id="pSite" value="${esc(d.site)}" placeholder="مدرسة الفاخورة" required />
              </div>
              <div class="field">
                <label class="field__label" for="pRegion">${t("common.region")}</label>
                <select class="select" id="pRegion">${REGIONS.map((r) => `<option value="${r.id}" ${r.id === d.region ? "selected" : ""}>${r.name}</option>`).join("")}</select>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card__body">
            <h2 class="form-section__title">${icon("clock")}${t("dist.colWindow")}</h2>
            <div class="form-grid form-grid--3">
              <div class="field">
                <label class="field__label" for="pDate">${t("common.date")} <span class="req">*</span></label>
                <select class="select" id="pDate" required>${dateOptions(d.date)}</select>
              </div>
              <div class="field">
                <label class="field__label" for="pStart">${t("dist.startTime")}</label>
                <select class="select num" id="pStart">${timeOptions(d.start)}</select>
              </div>
              <div class="field">
                <label class="field__label" for="pEnd">${t("dist.endTime")}</label>
                <select class="select num" id="pEnd">${timeOptions(d.end)}</select>
              </div>
              <div class="field">
                <label class="field__label" for="pCapacity">${t("dist.slotCapacity")}</label>
                <input class="input" id="pCapacity" type="number" min="1" value="${d.capacity}" />
              </div>
              <div class="field">
                <label class="field__label" for="pSlotLen">${t("dist.slotLength")}</label>
                <select class="select" id="pSlotLen">${[30, 45, 60].map((m) => `<option value="${m}" ${m === (d.slotMinutes || 30) ? "selected" : ""}>${m}</option>`).join("")}</select>
              </div>
              <div class="field">
                <label class="field__label">${t("dist.slotsPreview")}</label>
                <input class="input" readonly value="${t("dist.slotsHint", { n: 12, c: d.capacity })}" />
              </div>
            </div>
            <div class="alert alert--danger u-hide u-mt-4" data-form-error>${icon("alert-circle")}<div></div></div>
          </div>
        </div>
      </div>

      <div class="u-col" style="gap:16px">
        <div class="card">
          <div class="card__head"><div class="card__title">${icon("file-check")}${t("dist.reviewTitle")}</div></div>
          <div class="card__body">
            <dl class="dl" data-summary>
              <dt>${t("dist.name")}</dt><dd>${esc(d.name) || "—"}</dd>
              <dt>${t("common.aidType")}</dt><dd>${aidName(d.aid)}</dd>
              <dt>${t("dist.colQty")}</dt><dd class="num">${fmtNum(d.qty)}</dd>
              <dt>${t("common.site")}</dt><dd>${esc(d.site) || "—"}</dd>
              <dt>${t("common.date")}</dt><dd>${fmtDate(d.date)}</dd>
              <dt>${t("dist.colWindow")}</dt><dd class="num" dir="ltr">${d.start}–${d.end}</dd>
              <dt>${t("dist.colCapacity")}</dt><dd class="num">${d.capacity}</dd>
            </dl>
            <p class="u-xs u-muted u-mt-3">${t("dist.reviewHint")}</p>
          </div>
          <div class="card__foot">
            <button type="submit" class="btn btn--primary btn--block">${icon("save")}${t("common.save")}</button>
          </div>
        </div>
        <div class="alert alert--neutral">${icon("shield")}<div>${t("dist.note")}</div></div>
      </div>
    </div>
  </form>`;
}

function mountNew(root, ctx) {
  const editing = ctx.query.edit ? distributionById(ctx.query.edit) : null;
  const form = qs("[data-program-form]", root);
  const errorBox = qs("[data-form-error]", root);

  const updateSummary = () => {
    const summary = qs("[data-summary]", root);
    const region = qs("#pRegion", root);
    summary.innerHTML = `
      <dt>${t("dist.name")}</dt><dd>${esc(qs("#pName", root).value) || "—"}</dd>
      <dt>${t("common.aidType")}</dt><dd>${qs("#pAid", root).options[qs("#pAid", root).selectedIndex].text}</dd>
      <dt>${t("dist.colQty")}</dt><dd class="num">${fmtNum(Number(qs("#pQty", root).value) || 0)}</dd>
      <dt>${t("common.site")}</dt><dd>${esc(qs("#pSite", root).value) || "—"}</dd>
      <dt>${t("common.region")}</dt><dd>${region.options[region.selectedIndex].text}</dd>
      <dt>${t("common.date")}</dt><dd>${fmtDate(qs("#pDate", root).value)}</dd>
      <dt>${t("dist.colWindow")}</dt><dd class="num" dir="ltr">${qs("#pStart", root).value}–${qs("#pEnd", root).value}</dd>
      <dt>${t("dist.colCapacity")}</dt><dd class="num">${qs("#pCapacity", root).value}</dd>`;
  };

  qsa("input, select", form).forEach((el) => el.addEventListener("input", updateSummary));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.classList.add("u-hide");
    const start = qs("#pStart", root).value;
    const end = qs("#pEnd", root).value;
    const qty = Number(qs("#pQty", root).value);
    const capacity = Number(qs("#pCapacity", root).value);
    if (start >= end) {
      errorBox.classList.remove("u-hide");
      errorBox.querySelector("div").textContent = t("dist.errTime");
      return;
    }
    if (capacity > qty) {
      errorBox.classList.remove("u-hide");
      errorBox.querySelector("div").textContent = t("dist.errCapacity");
      return;
    }
    const payload = {
      title: qs("#pName", root).value.trim(),
      quantity: qty,
      location: qs("#pSite", root).value.trim(),
      regionIds: [qs("#pRegion", root).value],
      date: qs("#pDate", root).value,
      startTime: start,
      endTime: end,
      slotMinutes: Number(qs("#pSlotLen", root).value),
      capacity,
    };
    try {
      if (editing) {
        await actions.updateDistribution(editing.id, { ...payload, status: DIST_STATUS_OUT[qs("#pStatus", root).value] });
      } else {
        await actions.createDistribution({ ...payload, aidType: qs("#pAid", root).value, orgId: qs("#pOrg", root).value });
      }
    } catch (err) {
      errorBox.classList.remove("u-hide");
      errorBox.querySelector("div").textContent = apiMessage(err);
      return;
    }
    toast(t("dist.saved"));
    navigate("/distributions");
  });
}

/* ---------------------------- Scheduling (S14) ---------------------------- */
function scheduleView(ctx) {
  const d = distributionById(ctx.params.id) || DISTRIBUTIONS[0];
  if (!d) return emptyState({ title: t("common.noData"), iconName: "truck" });
  // Ranked by the backend: eligible households in the programme's regions, excluding anyone
  // who received this aid type within its minimum interval, limited by the quantity (FR-14).
  const candidates = SUGGESTED;
  const capacity = d.capacity * d.slots;
  const preselected = Math.min(candidates.length, capacity);

  const rows = candidates
    .map(
      (h, i) => `<tr data-hh="${h.id}">
        <td><input type="checkbox" data-select ${i < preselected ? "checked" : ""} aria-label="${esc(h.head)}" /></td>
        <td class="num u-muted">${i + 1}</td>
        <td>
          <div class="u-bold" style="color:var(--c-text)">${esc(h.head)}</div>
          <div class="u-xs u-muted"><span class="num">${h.id}</span> · ${regionName(h.region)}</div>
        </td>
        <td>${priorityPill(h.score, h.band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}</td>
        <td>
          <div class="u-xs u-soft">${h.priority.factors
            .slice()
            .sort((a, b) => b.contribution - a.contribution)
            .slice(0, 2)
            .map((f) => `${f.ar} <span class="num u-muted">(${f.contribution})</span>`)
            .join(" · ")}</div>
        </td>
        <td class="num">${daysAgo(h.lastAid)} ${t("common.dayShort")}</td>
        <td>${badge(`${t("common.household")} ${h.size}`, "neutral")}</td>
      </tr>`
    )
    .join("");

  return `${pageHead({
    title: t("sched.title"),
    desc: `${d.name} · ${d.site} · ${fmtDate(d.date)}`,
    breadcrumb: `<a href="/distributions" data-link>${t("nav.distributions")}</a> / <span aria-current="page">${esc(d.id)}</span>`,
    actions: `<a class="btn btn--outline" href="/distributions" data-link>${icon("arrow-right")}${t("common.back")}</a>
      <button class="btn btn--primary" data-generate>${icon("calendar")}${t("dist.generate")}</button>`,
  })}

  <div class="u-grid u-md-grid-3" style="margin-bottom:16px">
    ${kpi({ label: t("dist.colCapacity"), value: String(capacity), iconName: "users" })}
    ${kpi({ label: t("sched.selectedCount", { n: preselected }), value: String(preselected), iconName: "check-circle", tone: "success" })}
    ${kpi({ label: t("sched.capacityUsed"), value: `${capacity ? Math.round((preselected / capacity) * 100) : 0}%`, iconName: "activity", tone: "warn" })}
  </div>

  <div class="list-split list-split--side">
    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">${icon("users")}${t("dist.suggested")}</div>
          <p class="card__sub">${t("sched.humanNote")}</p>
        </div>
        <div class="u-row">
          <button class="btn btn--ghost btn--sm" data-select-all>${t("sched.selectAll")}</button>
          <button class="btn btn--ghost btn--sm" data-clear-sel>${t("sched.clearSel")}</button>
        </div>
      </div>
      <div class="card__body card__body--flush">
        <div class="table-wrap">
          <table class="table">
            <thead><tr>
              <th style="width:36px"></th><th>#</th><th>${t("sched.hh")}</th><th>${t("common.priority")}</th>
              <th>${t("sched.reasons")}</th><th>${t("sched.lastAid")}</th><th>${t("common.members")}</th>
            </tr></thead>
            <tbody data-candidates>${rows}</tbody>
          </table>
        </div>
      </div>
      <div class="card__foot">
        <span class="u-xs u-muted" data-selected-label>${t("sched.selectedCount", { n: preselected })}</span>
        <span class="u-xs u-muted">${t("common.total")} ${capacity} ${t("common.capacity")}</span>
      </div>
    </div>

    <div class="u-col" style="gap:16px">
      <div class="card">
        <div class="card__head"><div class="card__title">${icon("clock")}${t("sched.previewTitle")}</div></div>
        <div class="card__body">
          <div class="u-col" style="gap:10px" data-slot-preview></div>
        </div>
        <div class="card__foot">
          <button class="btn btn--primary btn--block" data-generate>${icon("check")}${t("sched.assign")}</button>
        </div>
      </div>
      <div class="alert alert--info">${icon("info")}<div>${t("sched.confirmText", { n: preselected })}</div></div>
      ${!candidates.length ? `<div class="alert alert--warn">${icon("alert-triangle")}<div>لا توجد أسر مؤهلة حاليًا: كل أسر المنطقة استلمت هذا النوع ضمن الحد الأدنى أو لها موعد مؤكد.</div></div>` : ""}
    </div>
  </div>`;
}

function mountSchedule(root, ctx) {
  const d = distributionById(ctx.params.id) || DISTRIBUTIONS[0];
  if (!d) return;
  const capacity = d.capacity * d.slots;
  const boxes = () => qsa("[data-select]", root);

  const paint = () => {
    const selected = boxes().filter((b) => b.checked);
    const n = selected.length;
    qs("[data-selected-label]", root).textContent = t("sched.selectedCount", { n });
    const conflict = n > capacity;
    const preview = qs("[data-slot-preview]", root);
    const slots = Math.max(1, Math.ceil(n / d.capacity));
    preview.innerHTML =
      (conflict
        ? `<div class="alert alert--danger">${icon("alert-triangle")}<div>${t("sched.conflict")}</div></div>`
        : "") +
      Array.from({ length: Math.min(slots, d.periods.length || slots, 8) }, (_, i) => {
        const label = d.periods[i] ? `${d.periods[i].from}–${d.periods[i].to}` : "—";
        const count = Math.min(d.capacity, Math.max(0, n - i * d.capacity));
        return `<div class="u-row u-row--between" style="font-size:var(--fs-sm)">
          <span class="num" dir="ltr" style="font-weight:600">${label}</span>
          <span class="u-muted">${count} / ${d.capacity}</span>
        </div>${progressBar((count / d.capacity) * 100, count === d.capacity ? "warn" : "success")}`;
      }).join("");
  };

  boxes().forEach((b) => b.addEventListener("change", paint));
  qs("[data-select-all]", root).addEventListener("click", () => {
    boxes().forEach((b) => (b.checked = true));
    paint();
  });
  qs("[data-clear-sel]", root).addEventListener("click", () => {
    boxes().forEach((b) => (b.checked = false));
    paint();
  });

  qsa("[data-generate]", root).forEach((btn) =>
    btn.addEventListener("click", () => {
      const n = boxes().filter((b) => b.checked).length;
      if (!n) {
        toast(t("sched.selectedCount", { n: 0 }), "error");
        return;
      }
      if (n > capacity) {
        toast(t("sched.conflict"), "error");
        return;
      }
      confirmDialog({
        title: t("sched.confirmTitle"),
        text: t("sched.confirmText", { n }),
        confirmLabel: t("dist.generate"),
        onConfirm: async () => {
          const ids = boxes().filter((b) => b.checked).map((b) => b.closest("[data-hh]").getAttribute("data-hh"));
          let result;
          try {
            // Generates the slots, then approves the schedule, which sends the confirmation messages (§11.3).
            result = await actions.schedule(d.id, ids);
          } catch (e) {
            toast(apiMessage(e), "error");
            return;
          }
          toast(`${t("sched.generated", { n: result.scheduled })}${result.waitlisted ? ` · قائمة انتظار: ${result.waitlisted}` : ""} · رسائل: ${result.messagesQueued ?? 0}`);
          const canOpenToday = ["super_admin", "org_admin", "distribution_officer"].includes(sessionUser()?.role);
          setTimeout(() => navigate(canOpenToday ? `/distributions/${d.id}/today` : "/distributions"), 700);
        },
      });
    })
  );

  paint();
}

/* ------------------------------- Today (S15) ------------------------------ */
function todayView(ctx) {
  const d = distributionById(ctx.params.id) || DISTRIBUTIONS[0];
  const attended = APPOINTMENTS.filter((a) => a.status === "attended").length;
  const noShow = APPOINTMENTS.filter((a) => a.status === "no_show").length;
  const pending = APPOINTMENTS.filter((a) => a.status === "pending").length;

  const slots = [...new Set(APPOINTMENTS.map((a) => a.slot))];
  const groups = slots
    .map((slot) => {
      const items = APPOINTMENTS.filter((a) => a.slot === slot);
      return `<section class="slot-group" data-slot-group>
        <div class="slot-group__head">
          <span class="slot-group__time">${slot}</span>
          <span class="badge badge--neutral">${items.length} ${t("common.household")}</span>
          <span class="slot-group__cap">${t("today.capacity")}: ${d.capacity}</span>
        </div>
        <div data-appointments>${items.map(appointmentHtml).join("")}</div>
      </section>`;
    })
    .join("");

  return `${pageHead({
    title: t("today.title"),
    desc: t("today.sub", { site: d.site, aid: aidName(d.aid), start: d.start, end: d.end }),
    breadcrumb: `<a href="/distributions" data-link>${t("nav.distributions")}</a> / <span aria-current="page">${esc(d.id)}</span>`,
    actions: `<a class="btn btn--outline" href="/distributions/${d.id}/schedule" data-link>${icon("calendar")}${t("sched.title")}</a>
      <button class="btn btn--primary" data-refresh>${icon("refresh")}${t("common.refresh")}</button>`,
  })}

  <div class="u-grid u-md-grid-2 u-lg-grid-4" style="margin-bottom:16px">
    ${kpi({ label: t("today.attended"), value: String(attended), iconName: "check-circle", tone: "success" })}
    ${kpi({ label: t("today.pending"), value: String(pending), iconName: "clock", tone: "warn" })}
    ${kpi({ label: t("today.noShow"), value: String(noShow), iconName: "x-circle", tone: "danger" })}
    ${kpi({ label: t("today.attendance"), value: `${APPOINTMENTS.length ? Math.round((attended / APPOINTMENTS.length) * 100) : 0}%`, iconName: "activity" })}
  </div>

  <div class="card u-mb-4">
    <div class="card__body" style="padding:14px 16px">
      <div class="toolbar">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("today.searchPlaceholder")}" data-search /></div>
        <div class="segmented" data-status-filter>
          <button class="is-active" data-status="">${t("common.all")}</button>
          <button data-status="pending">${t("today.pending")}</button>
          <button data-status="attended">${t("today.attended")}</button>
          <button data-status="no_show">${t("today.noShow")}</button>
        </div>
        <span class="toolbar__spacer"></span>
        <span class="u-xs u-muted">${t("today.tapHint")}</span>
      </div>
    </div>
  </div>

  <div data-groups>${groups || `<div class="card">${emptyState({ title: t("today.noResults"), text: "لم تُولَّد مواعيد لهذا البرنامج بعد.", iconName: "calendar" })}</div>`}</div>
  <div data-empty class="u-hide card">${emptyState({ title: t("today.noResults"), iconName: "search" })}</div>

  <div class="alert alert--neutral u-mt-4">${icon("info")}<div>${t("today.confirmText", { name: t("common.household") })}</div></div>`;
}

function appointmentHtml(a) {
  const h = householdById(a.household);
  const statusMap = {
    attended: { label: "today.attended", tone: "success" },
    pending: { label: "today.pending", tone: "warn" },
    no_show: { label: "today.noShow", tone: "danger" },
  };
  const st = statusMap[a.status];
  return `<div class="appointment ${a.status === "attended" ? "is-done" : ""}" data-appt="${a.id}" data-status="${a.status}">
    <span class="avatar avatar--sm ${a.status === "attended" ? "avatar--gold" : ""}">${h?.head.slice(0, 1) || "?"}</span>
    <div class="appointment__main">
      <div class="appointment__name">${esc(h?.head || a.household)}</div>
      <div class="appointment__meta">
        <span class="appointment__code">${a.code}</span>
        <span>${regionName(h?.region)}</span>
        <span>${t("common.members")}: <span class="num">${h?.size || "—"}</span></span>
        ${a.time ? `<span>${t("common.time")}: <span class="num" dir="ltr">${a.time}</span></span>` : ""}
      </div>
    </div>
    <div class="appointment__actions">
      ${badge(t(st.label), st.tone, true)}
      ${a.status === "pending" ? `
        <button class="btn btn--primary btn--sm" data-confirm-receipt="${a.id}">${icon("check")}${t("today.confirm")}</button>
        <button class="btn btn--outline btn--sm" data-no-show="${a.id}">${t("today.markNoShow")}</button>` : ""}
    </div>
  </div>`;
}

function mountToday(root, ctx) {
  const d = distributionById(ctx.params.id) || DISTRIBUTIONS[0];
  const search = qs("[data-search]", root);
  const statusFilter = { value: "" };

  const paint = () => {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    qsa("[data-appt]", root).forEach((el) => {
      const a = APPOINTMENTS.find((x) => x.id === el.getAttribute("data-appt"));
      const h = householdById(a.household);
      const matchQ = !q || h.head.toLowerCase().includes(q) || a.code.toLowerCase().includes(q);
      const matchS = !statusFilter.value || a.status === statusFilter.value;
      const show = matchQ && matchS;
      el.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
    qsa("[data-slot-group]", root).forEach((g) => {
      const has = [...g.querySelectorAll("[data-appt]")].some((x) => !x.classList.contains("u-hide"));
      g.classList.toggle("u-hide", !has);
    });
    qs("[data-empty]", root).classList.toggle("u-hide", visible > 0);
  };

  search.addEventListener("input", paint);
  qsa("[data-status]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      qsa("[data-status]", root).forEach((b) => b.classList.toggle("is-active", b === btn));
      statusFilter.value = btn.getAttribute("data-status");
      paint();
    });
  });

  root.addEventListener("click", (e) => {
    const confirmBtn = e.target.closest("[data-confirm-receipt]");
    const noShowBtn = e.target.closest("[data-no-show]");
    if (!confirmBtn && !noShowBtn) return;
    const id = (confirmBtn || noShowBtn).getAttribute(confirmBtn ? "data-confirm-receipt" : "data-no-show");
    const appt = APPOINTMENTS.find((a) => a.id === id);
    const h = householdById(appt.household);

    if (confirmBtn) {
      openModal({
        title: t("today.confirmTitle"),
        sub: `${h.head} · ${appt.slot}`,
        narrow: true,
        body: `<div class="u-col" style="gap:12px">
          <div class="alert alert--info">${icon("info")}<div>${t("today.confirmText", { name: h.head })}</div></div>
          <dl class="dl">
            <dt>${t("today.codeLabel")}</dt><dd class="appointment__code">${appt.code}</dd>
            <dt>${t("common.aidType")}</dt><dd>${aidName(d.aid)}</dd>
            <dt>${t("common.site")}</dt><dd>${d.site}</dd>
            <dt>${t("common.household")}</dt><dd>${h.head} (${h.size})</dd>
          </dl>
        </div>`,
        footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
          <button class="btn btn--primary" data-ok>${icon("check")}${t("today.confirm")}</button>`,
        onMount: (el, close) => {
          el.querySelector("[data-ok]").addEventListener("click", async () => {
            el.querySelector("[data-ok]").disabled = true;
            try {
              // Creates the aid record and updates priority & coverage on the server (FR-32).
              await actions.attend(id);
            } catch (e) {
              el.querySelector("[data-ok]").disabled = false;
              toast(apiMessage(e), "error");
              return;
            }
            appt.status = "attended";
            appt.time = new Date().toTimeString().slice(0, 5);
            close();
            qs(`[data-appt="${id}"]`, root).outerHTML = appointmentHtml(appt);
            toast(t("today.confirmed"));
          });
        },
      });
    } else {
      actions
        .missed(id)
        .then(() => {
          appt.status = "no_show";
          qs(`[data-appt="${id}"]`, root).outerHTML = appointmentHtml(appt);
          toast(t("today.noShowDone"), "info");
        })
        .catch((e) => toast(apiMessage(e), "error"));
    }
  });

  qs("[data-refresh]", root)?.addEventListener("click", () => window.ADL.refresh(["distributions"]));
}

/* --------------------------------- Router --------------------------------- */
export function render(ctx) {
  if (ctx.path === "/distributions/new") return newView(ctx);
  if (ctx.params.id && ctx.path.endsWith("/schedule")) return scheduleView(ctx);
  if (ctx.params.id && ctx.path.endsWith("/today")) return todayView(ctx);
  return listView();
}

export function mount(root, ctx) {
  if (ctx.path === "/distributions/new") return mountNew(root, ctx);
  if (ctx.params.id && ctx.path.endsWith("/schedule")) return mountSchedule(root, ctx);
  if (ctx.params.id && ctx.path.endsWith("/today")) return mountToday(root, ctx);
  return mountList(root);
}
