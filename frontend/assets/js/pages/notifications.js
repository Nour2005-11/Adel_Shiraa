/* ==========================================================================
   S21 — Notification templates & log (SMS is simulated in the MVP)
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, badge, card, pageHead, toast, qs, qsa } from "../ui.js";
import { TEMPLATES, MESSAGE_LOG, MSG_STATUS, householdById, fmtDateTime, fmtDate } from "../data.js";
import { actions } from "../store.js";

const apiMessage = (e) => Object.values(e.details?.fields || {})[0]?.[0] || e.message;

const VARS = ["{name}", "{date}", "{time}", "{site}", "{code}"];

const SAMPLE = { name: "أحمد", date: "28 تشرين الثاني", time: "09:30", site: "مدرسة الفاخورة", code: "GH-4821" };

function fill(body) {
  return body.replace(/\{(\w+)\}/g, (m, k) => SAMPLE[k] ?? m);
}

function templateItem(tpl, activeId) {
  return `<button class="tree__row" data-template="${tpl.id}" style="width:100%;text-align:start;${tpl.id === activeId ? "background:var(--c-primary-soft)" : ""}">
    <span class="kpi__icon" style="width:28px;height:28px;border-radius:6px;${tpl.id === activeId ? "background:#fff" : ""}">${icon("mail")}</span>
    <span class="u-grow" style="min-width:0">
      <span class="tree__name" style="display:block;font-size:var(--fs-sm)">${esc(tpl.name)}</span>
      <span class="u-xs u-muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(tpl.body.slice(0, 34))}…</span>
    </span>
    ${tpl.active ? badge(t("notif.active"), "success") : badge(t("notif.inactive"), "neutral")}
  </button>`;
}

function editorPanel(tpl) {
  return `<div class="card">
    <div class="card__head">
      <div>
        <div class="card__title">${icon("edit")}${t("notif.templates")}</div>
        <p class="card__sub">${t("notif.privacy")}</p>
      </div>
      <div class="u-row">
        <label class="switch"><input type="checkbox" ${tpl.active ? "checked" : ""} data-active /> ${t("notif.active")}</label>
      </div>
    </div>
    <div class="card__body">
      <div class="form-grid form-grid--2">
        <div class="field">
          <label class="field__label" for="tplName">${t("notif.templateName")}</label>
          <input class="input" id="tplName" value="${esc(tpl.name)}" data-name />
        </div>
        <div class="field">
          <label class="field__label">${t("common.updatedAt")}</label>
          <input class="input" readonly value="${fmtDate(tpl.updatedAt)}" />
        </div>
      </div>
      <div class="field u-mt-4">
        <label class="field__label" for="tplBody">${t("notif.body")} <span class="req">*</span></label>
        <textarea class="textarea" id="tplBody" rows="5" data-body>${esc(tpl.body)}</textarea>
        <div class="u-row u-row--between u-mt-2">
          <div class="u-row u-row--wrap" style="gap:6px">
            ${VARS.map((v) => `<button type="button" class="chip" data-insert="${v}">${v}</button>`).join("")}
          </div>
          <span class="u-xs u-muted" data-charcount>${t("notif.charCount", { n: tpl.body.length })}</span>
        </div>
      </div>
      <div class="alert alert--neutral u-mt-4">${icon("info")}<div>
        <div class="u-xs u-muted u-mb-2">${t("notif.varHint")}</div>
        <div class="u-row u-row--wrap" style="gap:6px">${VARS.map((v) => `<code class="code-chip" dir="ltr">${v}</code>`).join("")}</div>
      </div></div>
    </div>
    <div class="card__foot">
      <button class="btn btn--ghost btn--sm" data-test>${icon("send")}${t("notif.sendTest")}</button>
      <button class="btn btn--primary btn--sm" data-save>${icon("save")}${t("notif.saveTemplate")}</button>
    </div>
  </div>

  <div class="card u-mt-4">
    <div class="card__head">
      <div class="card__title">${icon("eye")}${t("notif.preview")}</div>
      <span class="badge badge--gold">${t("notif.mock")}</span>
    </div>
    <div class="card__body">
      <div class="phone">
        <div class="phone__notch"></div>
        <div class="u-xs u-muted u-center u-mb-2">${t("notif.simNote")}</div>
        <div class="phone__bubble" data-preview>${esc(fill(tpl.body))}</div>
        <div class="phone__meta">${t("notif.previewHint")}</div>
      </div>
    </div>
  </div>`;
}

export function render() {
  const active = TEMPLATES[0];
  if (!active) return `${pageHead({ title: t("notif.title"), desc: t("notif.sub") })}${card({ body: `<p class="u-sm u-muted">${t("common.noData")}</p>` })}`;

  return `${pageHead({
    title: t("notif.title"),
    desc: t("notif.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.notifications")}</span>`,
    actions: `<span class="badge badge--gold badge--lg">${icon("wifi")}${t("notif.mock")} · SMS</span>
      <button class="btn btn--primary" data-new>${icon("plus")}${t("notif.newTemplate")}</button>`,
  })}

  <div class="list-split list-split--aside">
    <div class="card">
      <div class="card__head"><div class="card__title">${icon("file-text")}${t("notif.templates")}</div></div>
      <div class="card__body" style="padding:8px">
        <div class="tree" data-template-list>${TEMPLATES.map((x) => templateItem(x, active.id)).join("")}</div>
      </div>
      <div class="card__foot">
        <span class="u-xs u-muted">${TEMPLATES.length} ${t("notif.templates")}</span>
        <span class="u-xs u-muted">${t("notif.mock")}</span>
      </div>
    </div>

    <div data-editor>${editorPanel(active)}</div>
  </div>

  <div class="card u-mt-5">
    <div class="card__head">
      <div>
        <div class="card__title">${icon("history")}${t("notif.log")}</div>
        <p class="card__sub">${t("notif.sub")}</p>
      </div>
      <div class="u-row">
        <select class="select" style="width:auto;min-width:140px" data-log-filter>
          <option value="">${t("common.allStatuses")}</option>
          <option value="delivered">${MSG_STATUS.delivered.ar}</option>
          <option value="sent">Sent</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
        <button class="btn btn--outline btn--sm" data-export>${icon("download")}${t("common.export")}</button>
      </div>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("common.id")}</th><th>${t("notif.colRecipient")}</th><th>${t("notif.colTemplate")}</th>
            <th>${t("notif.colRef")}</th><th>${t("notif.colStatus")}</th><th>${t("notif.colTime")}</th><th></th>
          </tr></thead>
          <tbody data-log>${MESSAGE_LOG.map(logRow).join("")}</tbody>
        </table>
      </div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted">${t("notif.privacy")}</span>
      <span class="u-xs u-muted">${t("notif.mock")}</span>
    </div>
  </div>`;
}

function logRow(m) {
  const h = householdById(m.recipient);
  const tpl = TEMPLATES.find((x) => x.id === m.template);
  const st = MSG_STATUS[m.status];
  return `<tr data-log-row data-status="${m.status}">
    <td class="num u-muted">${m.id}</td>
    <td>
      <div class="u-bold" style="color:var(--c-text)">${esc(h?.head.split(" ")[0] || "—")}</div>
      <div class="u-xs u-muted num">${m.recipient}</div>
    </td>
    <td>${esc(tpl?.name || m.template)}</td>
    <td class="num">${m.ref}</td>
    <td>${badge(st.ar, st.badge, true)}</td>
    <td class="u-xs">${fmtDateTime(m.at)}</td>
    <td>${m.status === "failed" ? `<button class="btn btn--ghost btn--sm" data-retry="${m.id}">${icon("refresh")}${t("notif.retry")}</button>` : ""}</td>
  </tr>`;
}

export function mount(root) {
  let current = TEMPLATES[0];
  if (!current) return;

  const bindEditor = () => {
    const body = qs("[data-body]", root);
    const preview = qs("[data-preview]", root);
    const charcount = qs("[data-charcount]", root);
    const name = qs("[data-name]", root);

    const update = () => {
      preview.textContent = fill(body.value);
      charcount.textContent = t("notif.charCount", { n: body.value.length });
    };
    body.addEventListener("input", update);
    qsa("[data-insert]", root).forEach((chip) =>
      chip.addEventListener("click", () => {
        const pos = body.selectionStart;
        body.value = body.value.slice(0, pos) + chip.getAttribute("data-insert") + body.value.slice(pos);
        body.focus();
        body.selectionStart = body.selectionEnd = pos + chip.getAttribute("data-insert").length;
        update();
      })
    );
    qs("[data-save]", root).addEventListener("click", async () => {
      let saved;
      try {
        // New (unsaved) templates are created, existing ones updated.
        saved = await actions.saveTemplate(current.isNew ? null : current.id, {
          name: name.value.trim(), body: body.value, active: qs("[data-active]", root).checked,
        });
      } catch (e) {
        toast(apiMessage(e), "error");
        return;
      }
      const i = TEMPLATES.indexOf(current);
      TEMPLATES[i] = saved;
      current = saved;
      qs("[data-template-list]", root).innerHTML = TEMPLATES.map((x) => templateItem(x, current.id)).join("");
      bindList();
      toast(t("notif.saved"));
    });
    qs("[data-test]", root).addEventListener("click", () => toast(t("notif.sent"), "info"));
  };

  const bindList = () => {
    qsa("[data-template]", root).forEach((btn) =>
      btn.addEventListener("click", () => {
        current = TEMPLATES.find((x) => x.id === btn.getAttribute("data-template"));
        qs("[data-template-list]", root).innerHTML = TEMPLATES.map((x) => templateItem(x, current.id)).join("");
        qs("[data-editor]", root).innerHTML = editorPanel(current);
        bindList();
        bindEditor();
      })
    );
  };

  bindList();
  bindEditor();

  qs("[data-new]", root)?.addEventListener("click", () => {
    // Saved to the server on "save template".
    const tpl = { id: `new-${Date.now()}`, isNew: true, name: "قالب جديد", channel: "sms", active: false, body: "{name}، ", updatedAt: new Date().toISOString() };
    TEMPLATES.push(tpl);
    current = tpl;
    qs("[data-template-list]", root).innerHTML = TEMPLATES.map((x) => templateItem(x, current.id)).join("");
    qs("[data-editor]", root).innerHTML = editorPanel(current);
    bindList();
    bindEditor();
  });

  qs("[data-log-filter]", root)?.addEventListener("change", (e) => {
    const v = e.target.value;
    qsa("[data-log-row]", root).forEach((r) => r.classList.toggle("u-hide", !!v && r.getAttribute("data-status") !== v));
  });

  qs("[data-export]", root)?.addEventListener("click", async () => {
    const { exportCsv } = await import("../ui.js");
    exportCsv(
      "adl-message-log.csv",
      [t("common.id"), t("notif.colRecipient"), t("notif.colRef"), t("notif.colStatus"), t("notif.colTime")],
      MESSAGE_LOG.map((m) => [m.id, m.recipient, m.ref, MSG_STATUS[m.status].ar, m.at])
    );
    toast(t("common.exported"));
  });

  root.addEventListener("click", (e) => {
    const retry = e.target.closest("[data-retry]");
    if (!retry) return;
    const row = retry.closest("[data-log-row]");
    row.querySelector("[data-status]");
    const msg = MESSAGE_LOG.find((m) => m.id === retry.getAttribute("data-retry"));
    actions
      .resendMessage(msg.id)
      .then((m) => {
        msg.status = { queued: "pending", sent: "delivered", failed: "failed" }[m.status] || m.status;
        msg.at = m.sentAt;
        row.outerHTML = logRow(msg);
        toast(t("notif.sent"));
      })
      .catch((e) => toast(apiMessage(e), "error"));
  });
}
