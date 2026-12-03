/* ==========================================================================
   S11 — Aid records
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, badge, card, pageHead, emptyState, toast, openModal, confirmDialog, qs, qsa, exportCsv } from "../ui.js";
import { AID_RECORDS, AID_TYPES, aidName, ORGS, orgName, REGIONS, regionName, householdById, fmtDate, fmtNum, fmtDateTime, HOUSEHOLDS, todayIso, isoDaysAgo } from "../data.js";
import { actions } from "../store.js";

const apiMessage = (e) => Object.values(e.details?.fields || {})[0]?.[0] || e.message;
const DEFAULT_FROM = () => isoDaysAgo(90);

const STATUS_META = {
  delivered: { label: "aid.statusDelivered", tone: "success" },
  pending: { label: "aid.statusPending", tone: "warn" },
  cancelled: { label: "aid.statusCancelled", tone: "danger" },
};

function rowHtml(a) {
  const h = householdById(a.household);
  const meta = STATUS_META[a.status];
  return `<tr data-id="${a.id}">
    <td class="is-strong num">${a.id}</td>
    <td>
      <a class="table__link" href="/households/${a.household}" data-link>${esc(h?.head || a.household)}</a>
      <div class="u-xs u-muted num">${a.household}</div>
    </td>
    <td>${aidName(a.type)}</td>
    <td class="num">${fmtNum(a.qty)}</td>
    <td>${fmtDate(a.date)}</td>
    <td>${orgName(a.org)}</td>
    <td>${esc(a.site)}</td>
    <td>${badge(t(meta.label), meta.tone, true)}</td>
    <td>
      <div class="table__actions">
        <button class="btn btn--ghost btn--sm btn--icon" data-detail="${a.id}" aria-label="${t("common.details")}">${icon("eye")}</button>
        ${a.status !== "cancelled" ? `<button class="btn btn--ghost btn--sm btn--icon" data-cancel="${a.id}" aria-label="${t("aid.cancelTitle")}">${icon("x-circle")}</button>` : ""}
      </div>
    </td>
  </tr>`;
}

export function render() {
  const orgs = ORGS.filter((o) => o.type !== "platform").map((o) => `<option value="${o.id}">${o.name}</option>`).join("");
  const types = AID_TYPES.map((a) => `<option value="${a.id}">${a.name}</option>`).join("");
  const regions = REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join("");

  return `${pageHead({
    title: t("aid.title"),
    desc: t("aid.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.aid")}</span>`,
    actions: `<button class="btn btn--outline" data-export>${icon("download")}${t("common.export")}</button>
      <button class="btn btn--primary" data-new>${icon("plus")}${t("aid.new")}</button>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:14px 16px">
      <div class="toolbar">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("common.searchPlaceholder")}" data-search /></div>
        <input class="input" type="date" style="width:auto" value="${DEFAULT_FROM()}" data-from aria-label="${t("common.from")}" />
        <input class="input" type="date" style="width:auto" value="${todayIso()}" data-to aria-label="${t("common.to")}" />
        <select class="select" style="width:auto;min-width:150px" data-filter="org"><option value="">${t("common.allOrgs")}</option>${orgs}</select>
        <select class="select" style="width:auto;min-width:140px" data-filter="type"><option value="">${t("common.allTypes")}</option>${types}</select>
        <select class="select" style="width:auto;min-width:130px" data-filter="region"><option value="">${t("common.allRegions")}</option>${regions}</select>
        <select class="select" style="width:auto;min-width:130px" data-filter="status"><option value="">${t("common.allStatuses")}</option>
          <option value="delivered">${t("aid.statusDelivered")}</option><option value="pending">${t("aid.statusPending")}</option><option value="cancelled">${t("aid.statusCancelled")}</option>
        </select>
        <button class="btn btn--ghost btn--sm" data-reset>${icon("refresh")}${t("common.reset")}</button>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card__head">
      <div class="card__title">${icon("package")}${t("aid.title")} <span class="badge badge--neutral" data-total>${AID_RECORDS.length}</span></div>
      <span class="u-xs u-muted">${t("aid.exportNote")}</span>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("aid.colRecord")}</th><th>${t("aid.colHousehold")}</th><th>${t("aid.colType")}</th><th>${t("aid.colQty")}</th>
            <th>${t("aid.colDate")}</th><th>${t("aid.colOrg")}</th><th>${t("aid.colSite")}</th><th>${t("common.status")}</th><th></th>
          </tr></thead>
          <tbody data-rows>${AID_RECORDS.map(rowHtml).join("")}</tbody>
        </table>
      </div>
      <div data-empty class="u-hide">${emptyState({ title: t("aid.emptyTitle"), text: t("aid.emptyText"), iconName: "package" })}</div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <span class="u-xs u-muted">${t("common.synthetic")}</span>
    </div>
  </div>`;
}

export function mount(root, ctx) {
  let state = { q: ctx?.query?.q || "", org: "", type: "", region: "", status: "", from: DEFAULT_FROM(), to: todayIso() };
  if (state.q) qs("[data-search]", root).value = state.q;
  const tbody = qs("[data-rows]", root);

  const filtered = () =>
    AID_RECORDS.filter((a) => {
      const h = householdById(a.household);
      const q = state.q.trim().toLowerCase();
      const matchQ = !q || a.id.toLowerCase().includes(q) || h?.head.toLowerCase().includes(q) || a.household.toLowerCase().includes(q);
      return (
        matchQ &&
        (!state.org || a.org === state.org) &&
        (!state.type || a.type === state.type) &&
        (!state.status || a.status === state.status) &&
        (!state.region || h?.region === state.region) &&
        (!state.from || a.date >= state.from) &&
        (!state.to || a.date <= state.to)
      );
    });

  const paint = () => {
    const list = filtered();
    tbody.innerHTML = list.map(rowHtml).join("");
    qs("[data-empty]", root).classList.toggle("u-hide", list.length > 0);
    qs("[data-count]", root).textContent = `${t("common.showing")} ${list.length} ${t("common.of")} ${AID_RECORDS.length}`;
    qs("[data-total]", root).textContent = list.length;
    bindRowActions();
  };

  const openDetail = (id) => {
    const a = AID_RECORDS.find((x) => x.id === id);
    const h = householdById(a.household);
    openModal({
      title: t("aid.detailTitle"),
      sub: `${a.id} · ${fmtDate(a.date)}`,
      body: `<dl class="dl">
        <dt>${t("aid.colHousehold")}</dt><dd>${esc(h?.head || "")} <span class="num u-muted">(${a.household})</span></dd>
        <dt>${t("aid.colType")}</dt><dd>${aidName(a.type)}</dd>
        <dt>${t("aid.colQty")}</dt><dd class="num">${fmtNum(a.qty)}</dd>
        <dt>${t("aid.colOrg")}</dt><dd>${orgName(a.org)}</dd>
        <dt>${t("aid.colSite")}</dt><dd>${esc(a.site)}</dd>
        <dt>${t("common.region")}</dt><dd>${regionName(h?.region)}</dd>
        <dt>${t("common.status")}</dt><dd>${badge(t(STATUS_META[a.status].label), STATUS_META[a.status].tone, true)}</dd>
        ${a.cancelReason ? `<dt>${t("aid.cancelReason")}</dt><dd>${esc(a.cancelReason)}</dd>` : ""}
      </dl>
      <div class="alert alert--neutral u-mt-4">${icon("history")}<div>${t("reg.savedNote")}</div></div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.close")}</button>`,
    });
  };

  const openCancel = (id) => {
    const a = AID_RECORDS.find((x) => x.id === id);
    confirmDialog({
      title: t("aid.cancelTitle"),
      text: t("aid.cancelText"),
      confirmLabel: t("common.confirm"),
      tone: "danger",
      requireReason: true,
      reasonLabel: t("aid.cancelReason"),
      placeholder: t("aid.cancelReasonPlaceholder"),
      onConfirm: async (reason) => {
        try {
          await actions.cancelAid(a.id, reason);
        } catch (e) {
          toast(apiMessage(e), "error");
          return;
        }
        toast(t("aid.cancelled"));
        window.ADL.refresh();
      },
    });
  };

  function bindRowActions() {
    qsa("[data-detail]", tbody).forEach((b) => b.addEventListener("click", () => openDetail(b.getAttribute("data-detail"))));
    qsa("[data-cancel]", tbody).forEach((b) => b.addEventListener("click", () => openCancel(b.getAttribute("data-cancel"))));
  }

  qs("[data-search]", root).addEventListener("input", (e) => {
    state.q = e.target.value;
    paint();
  });
  qsa("[data-filter]", root).forEach((sel) =>
    sel.addEventListener("change", () => {
      state[sel.getAttribute("data-filter")] = sel.value;
      paint();
    })
  );
  qs("[data-from]", root).addEventListener("change", (e) => {
    state.from = e.target.value;
    paint();
  });
  qs("[data-to]", root).addEventListener("change", (e) => {
    state.to = e.target.value;
    paint();
  });
  qs("[data-reset]", root).addEventListener("click", () => {
    state = { q: "", org: "", type: "", region: "", status: "", from: DEFAULT_FROM(), to: todayIso() };
    qs("[data-from]", root).value = state.from;
    qs("[data-to]", root).value = state.to;
    qs("[data-search]", root).value = "";
    qsa("[data-filter]", root).forEach((s) => (s.value = ""));
    paint();
  });
  qs("[data-export]", root).addEventListener("click", () => {
    exportCsv(
      "adl-aid-records.csv",
      [t("aid.colRecord"), t("aid.colHousehold"), t("aid.colType"), t("aid.colQty"), t("aid.colDate"), t("aid.colOrg"), t("common.status")],
      filtered().map((a) => [a.id, a.household, aidName(a.type), a.qty, a.date, orgName(a.org), a.status])
    );
    toast(t("common.exported"));
  });
  qs("[data-new]", root).addEventListener("click", () => {
    openModal({
      title: t("aid.new"),
      sub: t("aid.sub"),
      body: `<div class="form-grid form-grid--2">
        <div class="field" style="grid-column:1/-1"><label class="field__label">${t("aid.colHousehold")} <span class="req">*</span></label>
          <input class="input" list="aidHouseholds" placeholder="${t("hh.searchPlaceholder")}" data-a-household />
          <datalist id="aidHouseholds">
            ${HOUSEHOLDS.map((h) => `<option value="${esc(h.id)}">${esc(h.head)} — ${esc(regionName(h.region))}</option>`).join("")}
          </datalist></div>
        <div class="field"><label class="field__label">${t("aid.colType")}</label>
          <select class="select" data-a-type>${AID_TYPES.map((a) => `<option value="${a.id}">${a.name} (${esc(a.unit || "")})</option>`).join("")}</select></div>
        <div class="field"><label class="field__label">${t("aid.colQty")}</label><input class="input" type="number" min="1" value="1" data-a-qty /></div>
        <div class="field"><label class="field__label">${t("aid.colDate")}</label><input class="input" type="date" value="${todayIso()}" max="${todayIso()}" data-a-date /></div>
      </div>
      <div class="alert alert--danger u-hide u-mt-4" data-a-error>${icon("alert-circle")}<div></div></div>
      <div class="alert alert--info u-mt-4">${icon("info")}<div>${t("aid.exportNote")}</div></div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
        <button class="btn btn--primary" data-save>${icon("save")}${t("common.save")}</button>`,
      onMount: (el, close) => {
        const errorBox = el.querySelector("[data-a-error]");
        const save = async (confirm = false) => {
          const householdId = el.querySelector("[data-a-household]").value.trim().split(" ")[0];
          const date = el.querySelector("[data-a-date]").value;
          const payload = {
            householdId,
            type: el.querySelector("[data-a-type]").value,
            quantity: Number(el.querySelector("[data-a-qty]").value),
            date: date === todayIso() ? undefined : date,
            confirm,
          };
          try {
            await actions.recordAid(payload);
          } catch (e) {
            if (e.code === "RECENT_SAME_AID") {
              // FR-13: warn, and let the user record anyway on purpose.
              confirmDialog({
                title: t("aid.new"),
                text: e.message.replace(/ أعد الإرسال.*$/, " هل تريد تسجيل التسليم رغم ذلك؟"),
                confirmLabel: t("common.confirm"),
                tone: "danger",
                onConfirm: () => save(true),
              });
              return;
            }
            errorBox.classList.remove("u-hide");
            errorBox.querySelector("div").textContent = apiMessage(e);
            return;
          }
          close();
          toast(t("common.saved"));
          window.ADL.refresh();
        };
        el.querySelector("[data-save]").addEventListener("click", () => save(false));
      },
    });
  });

  paint();
}
