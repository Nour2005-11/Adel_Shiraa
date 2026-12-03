/* ==========================================================================
   S23 — Organizations · S24 — Users & roles · S25 — Regions
   S26 — Priority weights · S27 — Audit logs · S28 — Settings hub
   ========================================================================== */
import { t } from "../i18n.js";
import {
  icon, esc, badge, card, pageHead, emptyState, toast, openModal, confirmDialog, qs, qsa, progressBar, exportCsv,
} from "../ui.js";
import {
  ORGS, DEMO_USERS, ROLES, REGIONS, MAP_SHAPES, FACTORS, AUDIT, ACTION_TYPES, fmtNum, fmtDate, fmtDateTime,
  coverageOf, coverageBand, HOUSEHOLDS, WEIGHT_VERSIONS, sessionUser, isoDaysAgo, todayIso,
} from "../data.js";
import { navigate } from "../router.js";
import { actions, ROLE_OUT, FACTOR_OUT, GOVERNANCE } from "../store.js";

const apiMessage = (e) => Object.values(e.details?.fields || {})[0]?.[0] || e.message;
const isSuper = () => sessionUser()?.role === "super_admin";

const ORG_TYPES = {
  platform: "admin.orgs.typePlatform",
  humanitarian: "admin.orgs.typeHumanitarian",
  un_agency: "admin.orgs.typeUn",
  local_ngo: "admin.orgs.typeLocal",
};

/* ----------------------------- Organizations ----------------------------- */
function orgsView() {
  return `${pageHead({
    title: t("admin.orgs.title"),
    desc: t("admin.orgs.sub"),
    breadcrumb: `<a href="/admin/settings" data-link>${t("nav.settings")}</a> / <span aria-current="page">${t("nav.organizations")}</span>`,
    actions: `<button class="btn btn--primary" data-new-org>${icon("plus")}${t("admin.orgs.new")}</button>`,
  })}

  <div class="card">
    <div class="card__head">
      <div class="toolbar u-grow">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("common.search")}" data-search /></div>
        <select class="select" style="width:auto;min-width:150px" data-filter="type">
          <option value="">${t("common.allTypes")}</option>
          ${Object.entries(ORG_TYPES).map(([k, v]) => `<option value="${k}">${t(v)}</option>`).join("")}
        </select>
        <select class="select" style="width:auto;min-width:140px" data-filter="status">
          <option value="">${t("common.allStatuses")}</option>
          <option value="active">${t("common.active")}</option>
          <option value="inactive">${t("common.inactive")}</option>
        </select>
      </div>
      <span class="badge badge--primary">${t("admin.settings.superAdminOnly")}</span>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("admin.orgs.colName")}</th><th>${t("admin.orgs.colType")}</th><th>${t("admin.orgs.colUsers")}</th>
            <th>${t("admin.orgs.colCreated")}</th><th>${t("admin.orgs.colStatus")}</th><th></th>
          </tr></thead>
          <tbody data-rows>
            ${ORGS.map(
              (o) => `<tr data-org="${o.id}" data-type="${o.type}" data-status="${o.status}">
                <td>
                  <div class="u-row" style="gap:10px">
                    <span class="avatar avatar--sm" style="background:${o.color}18;color:${o.color}">${o.name.slice(0, 1)}</span>
                    <div>
                      <div class="u-bold" style="color:var(--c-text)">${esc(o.name)}</div>
                      <div class="u-xs u-muted" dir="ltr">${esc(o.nameEn)}</div>
                    </div>
                  </div>
                </td>
                <td>${t(ORG_TYPES[o.type])}</td>
                <td class="num">${o.users}</td>
                <td>${fmtDate(o.createdAt)}</td>
                <td>${o.status === "active" ? badge(t("common.active"), "success", true) : badge(t("common.inactive"), "neutral", true)}</td>
                <td>
                  <div class="table__actions">
                    <button class="btn btn--ghost btn--sm btn--icon" data-edit-org="${o.id}" aria-label="${t("common.edit")}">${icon("edit")}</button>
                    <button class="btn btn--ghost btn--sm" data-toggle-org="${o.id}">${o.status === "active" ? t("admin.orgs.deactivate") : t("admin.orgs.activate")}</button>
                  </div>
                </td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted">${ORGS.length} ${t("nav.organizations")}</span>
      <span class="u-xs u-muted">${t("common.synthetic")}</span>
    </div>
  </div>`;
}

function mountOrgs(root) {
  const rows = qsa("[data-org]", root);
  let filters = { q: "", type: "", status: "" };
  const paint = () => {
    let visible = 0;
    rows.forEach((r) => {
      const show =
        (!filters.q || r.textContent.toLowerCase().includes(filters.q.toLowerCase())) &&
        (!filters.type || r.getAttribute("data-type") === filters.type) &&
        (!filters.status || r.getAttribute("data-status") === filters.status);
      r.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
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

  const orgForm = (org) => `<div class="form-grid form-grid--2">
      <div class="field"><label class="field__label">${t("admin.orgs.name")} <span class="req">*</span></label><input class="input" value="${esc(org?.name || "")}" data-name /></div>
      <div class="field"><label class="field__label">${t("admin.orgs.nameEn")}</label><input class="input" dir="ltr" value="${esc(org?.nameEn || "")}" data-name-en /></div>
      <div class="field"><label class="field__label">${t("admin.orgs.type")}</label>
        <select class="select" data-type>${Object.entries(ORG_TYPES).filter(([k]) => k !== "platform").map(([k, v]) => `<option value="${k}" ${org?.type === k ? "selected" : ""}>${t(v)}</option>`).join("")}</select>
      </div>
      <div class="field"><label class="field__label">${t("common.status")}</label>
        <select class="select" data-status><option value="active">${t("common.active")}</option><option value="suspended" ${org?.status === "inactive" ? "selected" : ""}>${t("common.inactive")}</option></select>
      </div>
      <div class="field" style="grid-column:1/-1"><label class="field__label">${t("admin.users.colRegions")}</label>
        <div class="u-row u-row--wrap" style="gap:8px">${REGIONS.map((r) => `<label class="check"><input type="checkbox" value="${r.id}" data-org-region ${org?.regions?.includes(r.id) ? "checked" : ""} /> ${r.name}</label>`).join("")}</div>
      </div>
    </div>
    <div class="alert alert--danger u-hide u-mt-4" data-form-error>${icon("alert-circle")}<div></div></div>`;

  root.addEventListener("click", (e) => {
    const newBtn = e.target.closest("[data-new-org]");
    const editBtn = e.target.closest("[data-edit-org]");
    const toggleBtn = e.target.closest("[data-toggle-org]");

    if (newBtn || editBtn) {
      const org = editBtn ? ORGS.find((o) => o.id === editBtn.getAttribute("data-edit-org")) : null;
      openModal({
        title: org ? t("common.edit") : t("admin.orgs.new"),
        body: orgForm(org),
        footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
          <button class="btn btn--primary" data-save>${icon("save")}${org ? t("common.save") : t("admin.orgs.create")}</button>`,
        onMount: (el, close) => {
          el.querySelector("[data-save]").addEventListener("click", async () => {
            const payload = {
              name: el.querySelector("[data-name]").value.trim(),
              nameEn: el.querySelector("[data-name-en]").value.trim() || null,
              type: el.querySelector("[data-type]").value,
              regions: [...el.querySelectorAll("[data-org-region]:checked")].map((c) => c.value),
              ...(org ? { status: el.querySelector("[data-status]").value } : {}),
            };
            try {
              await actions.saveOrg(org?.id, payload);
            } catch (e) {
              const box = el.querySelector("[data-form-error]");
              box.classList.remove("u-hide");
              box.querySelector("div").textContent = apiMessage(e);
              return;
            }
            close();
            toast(org ? t("common.saved") : t("admin.orgs.created"));
            window.ADL.refresh();
          });
        },
      });
    }

    if (toggleBtn) {
      const org = ORGS.find((o) => o.id === toggleBtn.getAttribute("data-toggle-org"));
      const toggle = async (reason) => {
        try {
          // Suspending signs out the organization's users; its data is kept (US-03).
          await actions.toggleOrg(org.id, reason);
        } catch (e) {
          toast(apiMessage(e), "error");
          return;
        }
        toast(t("common.updated"));
        window.ADL.refresh();
      };
      if (org.status === "active") {
        confirmDialog({
          title: t("admin.orgs.confirmDeactivate"),
          text: t("admin.orgs.confirmText"),
          confirmLabel: t("admin.orgs.deactivate"),
          tone: "danger",
          requireReason: true,
          onConfirm: toggle,
        });
      } else {
        toggle(null);
      }
    }
  });
}

/* --------------------------------- Users --------------------------------- */
function usersView() {
  const roleOptions = Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("");
  return `${pageHead({
    title: t("admin.users.title"),
    desc: t("admin.users.sub"),
    breadcrumb: `<a href="/admin/settings" data-link>${t("nav.settings")}</a> / <span aria-current="page">${t("nav.users")}</span>`,
    actions: `<button class="btn btn--primary" data-invite>${icon("user-plus")}${t("admin.users.invite")}</button>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:12px 16px">
      <div class="toolbar">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("common.search")}" data-search /></div>
        <select class="select" style="width:auto;min-width:150px" data-filter="role"><option value="">${t("common.role")}</option>${roleOptions}</select>
        <select class="select" style="width:auto;min-width:160px" data-filter="org"><option value="">${t("common.organization")}</option>${ORGS.map((o) => `<option value="${o.id}">${o.name}</option>`).join("")}</select>
        <select class="select" style="width:auto;min-width:130px" data-filter="status">
          <option value="">${t("common.allStatuses")}</option>
          <option value="active">${t("common.active")}</option><option value="inactive">${t("common.inactive")}</option><option value="invited">${t("admin.users.statusInvited")}</option>
        </select>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card__head">
      <div class="card__title">${icon("shield")}${t("admin.users.title")} <span class="badge badge--neutral">${DEMO_USERS.length}</span></div>
      <span class="u-xs u-muted">${t("admin.users.escalation")}</span>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("admin.users.colName")}</th><th>${t("admin.users.colEmail")}</th><th>${t("admin.users.colRole")}</th>
            <th>${t("admin.users.colOrg")}</th><th>${t("admin.users.colRegions")}</th><th>${t("admin.users.colStatus")}</th>
            <th>${t("admin.users.colLast")}</th><th></th>
          </tr></thead>
          <tbody data-rows>
            ${DEMO_USERS.map(
              (u) => `<tr data-user="${u.id}" data-role="${u.role}" data-org="${u.org}" data-status="${u.status}">
                <td>
                  <div class="u-row" style="gap:10px">
                    <span class="avatar avatar--sm">${u.initials}</span>
                    <span class="u-bold" style="color:var(--c-text)">${esc(u.name)}</span>
                  </div>
                </td>
                <td class="num" dir="ltr">${esc(u.email)}</td>
                <td>${badge(t(`role.${u.role}`), u.role === "super_admin" ? "gold" : u.role === "viewer" ? "neutral" : "primary")}</td>
                <td>${esc(ORGS.find((o) => o.id === u.org)?.name || "—")}</td>
                <td class="u-xs">${u.regions.includes("all") ? t("admin.users.allRegions") : u.regions.map((r) => REGIONS.find((x) => x.id === r)?.name).join("، ")}</td>
                <td>${u.status === "active" ? badge(t("common.active"), "success", true) : u.status === "invited" ? badge(t("admin.users.statusInvited"), "warn", true) : badge(t("common.inactive"), "neutral", true)}</td>
                <td class="u-xs">${fmtDateTime(u.lastLogin)}</td>
                <td>
                  <div class="table__actions">
                    <button class="btn btn--ghost btn--sm btn--icon" data-edit-user="${u.id}" aria-label="${t("common.edit")}">${icon("edit")}</button>
                    <button class="btn btn--ghost btn--sm" data-toggle-user="${u.id}">${u.status === "active" ? t("admin.users.deactivate") : t("admin.users.activate")}</button>
                  </div>
                </td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <span class="u-xs u-muted">${t("admin.users.escalation")}</span>
    </div>
  </div>`;
}

function mountUsers(root) {
  const rows = qsa("[data-user]", root);
  let filters = { q: "", role: "", org: "", status: "" };
  const paint = () => {
    let visible = 0;
    rows.forEach((r) => {
      const show =
        (!filters.q || r.textContent.toLowerCase().includes(filters.q.toLowerCase())) &&
        (!filters.role || r.getAttribute("data-role") === filters.role) &&
        (!filters.org || r.getAttribute("data-org") === filters.org) &&
        (!filters.status || r.getAttribute("data-status") === filters.status);
      r.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
    qs("[data-count]", root).textContent = `${t("common.showing")} ${visible} ${t("common.of")} ${DEMO_USERS.length}`;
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

  const inviteModal = () => {
    openModal({
      title: t("admin.users.inviteTitle"),
      sub: t("admin.users.inviteText"),
      body: `<div class="form-grid form-grid--2">
        <div class="field" style="grid-column:1/-1"><label class="field__label">${t("common.name")} <span class="req">*</span></label><input class="input" data-inv-name /></div>
        <div class="field" style="grid-column:1/-1"><label class="field__label">${t("common.email")} <span class="req">*</span></label><input class="input" dir="ltr" type="email" data-inv-email /><span class="field__hint">${t("admin.users.emailHint")}</span></div>
        <div class="field"><label class="field__label">${t("common.role")}</label>
          <select class="select" data-inv-role>${Object.entries(ROLES).filter(([k]) => k !== "super_admin").map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}</select>
        </div>
        <div class="field"><label class="field__label">${t("common.organization")}</label>
          <select class="select" data-inv-org ${isSuper() ? "" : "disabled"}>${ORGS.filter((o) => o.type !== "platform").map((o) => `<option value="${o.id}" ${o.id === sessionUser()?.org ? "selected" : ""}>${o.name}</option>`).join("")}</select>
        </div>
        <div class="field" style="grid-column:1/-1"><label class="field__label">${t("admin.users.colRegions")}</label>
          <div class="u-row u-row--wrap" style="gap:8px">
            ${REGIONS.map((r) => `<label class="check"><input type="checkbox" value="${r.id}" data-inv-region /> ${r.name}</label>`).join("")}
          </div>
          <span class="field__hint">${t("admin.users.regionsHint")}</span>
        </div>
      </div>
      <div class="alert alert--danger u-hide u-mt-4" data-form-error>${icon("alert-circle")}<div></div></div>
      <div class="alert alert--neutral u-mt-4">${icon("info")}<div>${t("admin.users.escalation")}</div></div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
        <button class="btn btn--primary" data-send>${icon("send")}${t("admin.users.sendInvite")}</button>`,
      onMount: (el, close) => {
        el.querySelector("[data-send]").addEventListener("click", async () => {
          const email = el.querySelector("[data-inv-email]").value.trim();
          if (!email.includes("@")) {
            el.querySelector("[data-inv-email]").setAttribute("aria-invalid", "true");
            return;
          }
          let res;
          try {
            res = await actions.inviteUser({
              name: el.querySelector("[data-inv-name]").value.trim(),
              email,
              role: ROLE_OUT[el.querySelector("[data-inv-role]").value],
              orgId: el.querySelector("[data-inv-org]").value,
              regionIds: [...el.querySelectorAll("[data-inv-region]:checked")].map((c) => c.value),
            });
          } catch (e) {
            const box = el.querySelector("[data-form-error]");
            box.classList.remove("u-hide");
            box.querySelector("div").textContent = apiMessage(e);
            return;
          }
          close();
          toast(t("admin.users.invited"));
          // Without SMTP in the MVP the activation token is shown once so the account can be activated.
          if (res.meta?.setPasswordToken) {
            openModal({
              title: t("admin.users.inviteTitle"),
              narrow: true,
              body: `<p class="u-sm">رمز تفعيل الحساب (يُرسل بالبريد في الإنتاج):</p>
                <pre class="u-xs" dir="ltr" style="white-space:pre-wrap;word-break:break-all">${esc(res.meta.setPasswordToken)}</pre>
                <p class="u-xs u-muted">POST /api/v1/auth/set-password {email, token, password, password_confirmation}</p>`,
              footer: `<button class="btn btn--primary" data-close>${t("common.close")}</button>`,
            });
          }
          window.ADL.refresh();
        });
      },
    });
  };

  qs("[data-invite]", root)?.addEventListener("click", inviteModal);

  root.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-user]");
    const toggleBtn = e.target.closest("[data-toggle-user]");
    if (editBtn) {
      const u = DEMO_USERS.find((x) => x.id === editBtn.getAttribute("data-edit-user"));
      openModal({
        title: t("common.edit"),
        sub: u.name,
        body: `<div class="form-grid form-grid--2">
          <div class="field"><label class="field__label">${t("common.role")}</label>
            <select class="select" data-e-role>${Object.entries(ROLES).filter(([k]) => isSuper() || k !== "super_admin").map(([k, v]) => `<option value="${k}" ${k === u.role ? "selected" : ""}>${v.ar}</option>`).join("")}</select>
          </div>
          <div class="field"><label class="field__label">${t("common.organization")}</label>
            <select class="select" disabled>${ORGS.map((o) => `<option value="${o.id}" ${o.id === u.org ? "selected" : ""}>${o.name}</option>`).join("")}</select>
          </div>
          <div class="field" style="grid-column:1/-1"><label class="field__label">${t("admin.users.colRegions")}</label>
            <div class="u-row u-row--wrap" style="gap:8px">${REGIONS.map((r) => `<label class="check"><input type="checkbox" value="${r.id}" data-e-region ${u.regions.includes(r.id) || u.regions.includes("all") ? "checked" : ""} /> ${r.name}</label>`).join("")}</div>
          </div>
        </div>
        <div class="alert alert--danger u-hide u-mt-4" data-form-error>${icon("alert-circle")}<div></div></div>
        <div class="alert alert--warn u-mt-4">${icon("alert-triangle")}<div>${t("admin.users.escalation")}</div></div>`,
        footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
          <button class="btn btn--primary" data-save>${icon("save")}${t("common.save")}</button>`,
        onMount: (el, close) => {
          el.querySelector("[data-save]").addEventListener("click", async () => {
            try {
              await actions.updateUser(u.id, {
                role: ROLE_OUT[el.querySelector("[data-e-role]").value],
                regionIds: [...el.querySelectorAll("[data-e-region]:checked")].map((c) => c.value),
              });
            } catch (e) {
              const box = el.querySelector("[data-form-error]");
              box.classList.remove("u-hide");
              box.querySelector("div").textContent = apiMessage(e);
              return;
            }
            close();
            toast(t("common.saved"));
            window.ADL.refresh();
          });
        },
      });
    }
    if (toggleBtn) {
      const u = DEMO_USERS.find((x) => x.id === toggleBtn.getAttribute("data-toggle-user"));
      // Disabling keeps the user's data and signs them out (FR-05).
      actions
        .updateUser(u.id, { status: u.status === "active" ? "disabled" : "active" })
        .then(() => {
          toast(t("common.updated"));
          window.ADL.refresh();
        })
        .catch((e) => toast(apiMessage(e), "error"));
    }
  });
  paint();
}

/* -------------------------------- Regions -------------------------------- */
function regionsView() {
  return `${pageHead({
    title: t("admin.regions.title"),
    desc: t("admin.regions.sub"),
    breadcrumb: `<a href="/admin/settings" data-link>${t("nav.settings")}</a> / <span aria-current="page">${t("nav.regions")}</span>`,
    actions: `<button class="btn btn--primary" data-new-region>${icon("plus")}${t("admin.regions.new")}</button>`,
  })}

  <div class="list-split list-split--side">
    <div class="card">
      <div class="card__head">
        <div class="card__title">${icon("layers")}${t("admin.regions.tree")}</div>
        <div class="u-row">
          <span class="badge badge--neutral">${REGIONS.length} ${t("common.region")}</span>
          <button class="btn btn--ghost btn--sm" data-expand>${icon("chevron-down")}</button>
        </div>
      </div>
      <div class="card__body card__body--flush">
        <div class="table-wrap">
          <table class="table">
            <thead><tr>
              <th>${t("admin.regions.name")}</th><th>${t("admin.regions.colLevel")}</th><th>${t("admin.regions.colParent")}</th>
              <th>${t("admin.regions.colTarget")}</th><th>${t("common.coverage")}</th><th>${t("admin.regions.colBoundary")}</th><th></th>
            </tr></thead>
            <tbody>
              ${REGIONS.map(
                (r) => `<tr>
                  <td class="is-strong">${r.name} <span class="u-xs u-muted" dir="ltr">${r.nameEn}</span></td>
                  <td>${t("admin.regions.level1")}</td>
                  <td class="u-muted">—</td>
                  <td class="num">${r.target}%</td>
                  <td>
                    <div class="u-row" style="gap:8px"><span class="num">${coverageOf(r)}%</span>
                      <div style="width:56px">${progressBar(coverageOf(r), coverageBand(coverageOf(r)) === "good" ? "success" : coverageBand(coverageOf(r)) === "medium" ? "warn" : "danger")}</div>
                    </div>
                  </td>
                  <td>${r.boundary ? badge(t("admin.regions.mapped"), "success", true) : badge(t("admin.regions.missing"), "warn", true)}</td>
                  <td><button class="btn btn--ghost btn--sm btn--icon" data-edit-region="${r.id}" aria-label="${t("common.edit")}">${icon("edit")}</button></td>
                </tr>`
              ).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="u-col" style="gap:16px">
      <div class="card">
        <div class="card__head"><div class="card__title">${icon("map")}${t("admin.regions.preview")}</div></div>
        <div class="card__body card__body--flush">
          <div class="map-shell" style="min-height:300px;border-radius:0">
            <svg viewBox="0 0 460 500" style="width:100%;height:100%">
              ${REGIONS.filter((r) => MAP_SHAPES[r.id]).map((r) => `<path d="${MAP_SHAPES[r.id]}" fill="${r.boundary ? "#03596622" : "#ED8C0022"}" stroke="${r.boundary ? "#035966" : "#ED8C00"}" stroke-width="1.4" stroke-dasharray="${r.boundary ? "0" : "4 3"}"><title>${r.name}</title></path>`).join("")}
            </svg>
          </div>
        </div>
        <div class="card__foot">
          <span class="legend__item"><span class="legend__swatch" style="background:#035966"></span>${t("admin.regions.mapped")}</span>
          <span class="legend__item"><span class="legend__swatch" style="background:#ED8C00"></span>${t("admin.regions.missing")}</span>
        </div>
      </div>
      <div class="alert alert--neutral">${icon("info")}<div>${t("admin.regions.boundaryHint")}</div></div>
    </div>
  </div>`;
}

function mountRegions(root) {
  const openEditor = (region) => {
    openModal({
      title: region ? t("admin.regions.edit") : t("admin.regions.new"),
      body: `<div class="form-grid form-grid--2">
        <div class="field"><label class="field__label">${t("admin.regions.name")} <span class="req">*</span></label><input class="input" value="${esc(region?.name || "")}" data-r-name /></div>
        <div class="field"><label class="field__label">${t("admin.regions.colLevel")}</label>
          <select class="select"><option>${t("admin.regions.level1")}</option><option>${t("admin.regions.level2")}</option><option>${t("admin.regions.level3")}</option></select>
        </div>
        <div class="field"><label class="field__label">${t("admin.regions.parent")}</label>
          <select class="select" data-r-parent><option value="">—</option>${REGIONS.filter((r) => r.id !== region?.id).map((r) => `<option value="${r.id}" ${region?.parent === r.id ? "selected" : ""}>${r.name}</option>`).join("")}</select>
        </div>
        <div class="field"><label class="field__label">${t("admin.regions.target")}</label><input class="input" type="number" min="0" max="100" value="${region?.target ?? 85}" data-r-target /></div>
        <div class="field" style="grid-column:1/-1">
          <label class="field__label">${t("admin.regions.boundary")}</label>
          <textarea class="textarea" dir="ltr" placeholder='{"type":"Polygon","coordinates":[[[34.46,31.50],[34.48,31.52],...]]}' data-r-geojson></textarea>
          <span class="field__hint">${t("admin.regions.boundaryHint")}</span>
        </div>
      </div>
      <div class="alert alert--danger u-hide u-mt-4" data-form-error>${icon("alert-circle")}<div></div></div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
        <button class="btn btn--primary" data-save>${icon("save")}${t("common.save")}</button>`,
      onMount: (el, close) => {
        const fail = (msg) => {
          const box = el.querySelector("[data-form-error]");
          box.classList.remove("u-hide");
          box.querySelector("div").textContent = msg;
        };
        el.querySelector("[data-save]").addEventListener("click", async () => {
          const name = el.querySelector("[data-r-name]").value.trim();
          if (!name) {
            el.querySelector("[data-r-name]").setAttribute("aria-invalid", "true");
            return;
          }
          const payload = {
            name,
            parentId: el.querySelector("[data-r-parent]").value || null,
            targetCoverage: Number(el.querySelector("[data-r-target]").value),
          };
          const geo = el.querySelector("[data-r-geojson]").value.trim();
          if (geo) {
            try {
              const g = JSON.parse(geo);
              const ring = (g.geometry || g).coordinates[0];
              payload.polygon = ring.map(([lng, lat]) => [lat, lng]);   // GeoJSON is [lng, lat]; the API stores [lat, lng]
            } catch {
              fail("صيغة GeoJSON غير صحيحة — المتوقع Polygon.");
              return;
            }
          }
          try {
            await actions.saveRegion(region?.id, payload);
          } catch (e) {
            fail(apiMessage(e));
            return;
          }
          close();
          toast(t("admin.regions.saved"));
          window.ADL.refresh();
        });
      },
    });
  };

  qs("[data-new-region]", root)?.addEventListener("click", () => openEditor(null));
  qsa("[data-edit-region]", root).forEach((b) =>
    b.addEventListener("click", () => openEditor(REGIONS.find((r) => r.id === b.getAttribute("data-edit-region"))))
  );
  qs("[data-expand]", root)?.addEventListener("click", () => toast(t("common.noData"), "info"));
}

/* ----------------------------- Priority weights --------------------------- */

function weightsView() {
  return `${pageHead({
    title: t("admin.weights.title"),
    desc: t("admin.weights.sub"),
    breadcrumb: `<a href="/admin/settings" data-link>${t("nav.settings")}</a> / <span aria-current="page">${t("nav.weights")}</span>`,
    actions: `<button class="btn btn--outline" data-reset>${icon("undo")}${t("common.reset")}</button>
      <button class="btn btn--primary" data-activate>${icon("check")}${t("admin.weights.activate")}</button>`,
  })}

  <div class="u-grid u-lg-grid-3" style="gap:16px;align-items:start">
    <div class="span-2">
      <div class="card">
        <div class="card__head">
          <div>
            <div class="card__title">${icon("scale")}${t("prio.factorBreakdown")}</div>
            <p class="card__sub">${t("admin.weights.note")}</p>
          </div>
          <span class="badge badge--primary">v${(WEIGHT_VERSIONS.length ? Math.max(...WEIGHT_VERSIONS.map((v) => Number(v.version.slice(1)))) : 0) + 1} · ${t("common.preview")}</span>
        </div>
        <div class="card__body">
          <div class="u-col" style="gap:16px">
            ${FACTORS.map(
              (f) => `<div class="factor" data-factor="${f.key}">
                <div class="factor__head">
                  <span class="factor__name">${f.ar}</span>
                  <span class="unit-field">
                    <input class="input" type="number" min="0" max="100" step="1" value="${f.weight}" data-weight aria-label="${f.ar}" />
                    <span class="unit-field__suffix">%</span>
                  </span>
                </div>
                <input type="range" min="0" max="60" value="${f.weight}" data-range style="width:100%;accent-color:var(--c-primary)" />
                <span class="factor__detail">${t("prio.computed")}: <span class="num" dir="ltr">${f.weight}%</span></span>
              </div>`
            ).join("")}
          </div>
          <div class="weight-total u-mt-4" data-total-box>
            <span>${t("admin.weights.total")}</span>
            <span class="num" data-total>100%</span>
          </div>
        </div>
      </div>

      <div class="card u-mt-4">
        <div class="card__head"><div class="card__title">${icon("history")}${t("admin.weights.history")}</div></div>
        <div class="card__body card__body--flush">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>${t("admin.weights.version")}</th><th>${t("admin.weights.at")}</th><th>${t("admin.weights.by")}</th><th>${t("admin.weights.total")}</th><th>${t("common.status")}</th></tr></thead>
              <tbody>
                ${WEIGHT_VERSIONS.map(
                  (v) => `<tr>
                    <td class="is-strong num">${v.version}</td>
                    <td>${fmtDateTime(v.at)}</td>
                    <td>${v.by}</td>
                    <td class="num">${v.total}%</td>
                    <td>${v.active ? badge(t("common.active"), "success", true) : badge(t("common.inactive"), "neutral")}</td>
                  </tr>`
                ).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="u-col" style="gap:16px">
      <div class="card">
        <div class="card__head"><div class="card__title">${icon("sparkles")}${t("admin.weights.preview")}</div></div>
        <div class="card__body">
          <div class="u-center u-mb-3">
            <div class="score-meter__value num" data-sample-score>64</div>
            <div class="score-meter__label">${t("admin.weights.sampleScore")}</div>
          </div>
          <div class="u-col" style="gap:10px" data-sample-factors></div>
        </div>
        <div class="card__foot">
          <span class="u-xs u-muted">${t("common.synthetic")}</span>
          <span class="u-xs u-muted">${HOUSEHOLDS[0]?.id || "—"}</span>
        </div>
      </div>
      <div class="alert alert--warn">${icon("alert-triangle")}<div>${t("admin.weights.confirmText")}</div></div>
    </div>
  </div>`;
}

function mountWeights(root) {
  const sample = HOUSEHOLDS[0];
  const norm = Object.fromEntries(FACTORS.map((f) => [f.key, 0]));
  (sample?.priority.factors || []).forEach((f) => (norm[f.key] = f.normalized));

  const update = () => {
    const weights = {};
    qsa("[data-factor]", root).forEach((row) => {
      const key = row.getAttribute("data-factor");
      const input = qs("[data-weight]", row);
      const range = qs("[data-range]", row);
      let v = Number(input.value) || 0;
      v = Math.max(0, Math.min(100, v));
      weights[key] = v;
      range.value = v;
      qs(".factor__detail", row).innerHTML = `${t("prio.computed")}: <span class="num" dir="ltr">${Math.round(norm[key] * 100)}% × ${v}% = ${(norm[key] * v).toFixed(1)}</span>`;
    });
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    const box = qs("[data-total-box]", root);
    qs("[data-total]", root).textContent = `${total}%`;
    box.classList.toggle("is-ok", total === 100);
    box.classList.toggle("is-bad", total !== 100);

    const score = Math.round(Object.entries(weights).reduce((s, [k, w]) => s + norm[k] * w, 0));
    qs("[data-sample-score]", root).textContent = Math.min(100, score);
    qs("[data-sample-factors]", root).innerHTML = FACTORS.map(
      (f) => `<div class="u-row u-row--between u-xs">
        <span class="u-soft">${f.ar}</span><span class="num">${(norm[f.key] * weights[f.key]).toFixed(1)}</span>
      </div>`
    ).join("");
  };

  qsa("[data-weight]", root).forEach((input) => input.addEventListener("input", update));
  qsa("[data-range]", root).forEach((range) =>
    range.addEventListener("input", () => {
      qs("[data-weight]", range.closest("[data-factor]")).value = range.value;
      update();
    })
  );

  qs("[data-reset]", root)?.addEventListener("click", () => {
    qsa("[data-factor]", root).forEach((row) => {
      const f = FACTORS.find((x) => x.key === row.getAttribute("data-factor"));
      qs("[data-weight]", row).value = f.weight;
    });
    update();
  });

  qs("[data-activate]", root)?.addEventListener("click", () => {
    const total = Number(qs("[data-total]", root).textContent.replace("%", ""));
    if (total !== 100) {
      toast(t("admin.weights.totalBad"), "error");
      return;
    }
    confirmDialog({
      title: t("admin.weights.confirm"),
      text: t("admin.weights.confirmText"),
      confirmLabel: t("admin.weights.activate"),
      onConfirm: async () => {
        const weights = {};
        qsa("[data-factor]", root).forEach((row) => {
          weights[FACTOR_OUT[row.getAttribute("data-factor")]] = Number(qs("[data-weight]", row).value) || 0;
        });
        let res;
        try {
          // New version + recompute of every household's score on the server (US-16).
          res = await actions.saveWeights(weights);
        } catch (e) {
          toast(apiMessage(e), "error");
          return;
        }
        toast(`${t("admin.weights.activated")} · v${res.data.version} · ${res.meta.recomputed} ${t("common.household")}`);
        window.ADL.refresh();
      },
    });
  });

  update();
}

/* -------------------------------- Audit ---------------------------------- */
function auditView() {
  return `${pageHead({
    title: t("admin.audit.title"),
    desc: isSuper() ? t("admin.audit.sub") : `${t("admin.audit.sub")} ${t("admin.audit.orgScope")}`,
    breadcrumb: isSuper()
      ? `<a href="/admin/settings" data-link>${t("nav.settings")}</a> / <span aria-current="page">${t("nav.audit")}</span>`
      : `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.audit")}</span>`,
    actions: `<button class="btn btn--outline" data-export>${icon("download")}${t("admin.audit.export")}</button>
      <span class="badge badge--neutral badge--lg">${icon("lock")}${t("admin.audit.immutable")}</span>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:12px 16px">
      <div class="toolbar">
        <div class="toolbar__search">${icon("search")}<input class="input" type="search" placeholder="${t("common.search")}" data-search /></div>
        <input class="input" type="date" value="${isoDaysAgo(30)}" style="width:auto" data-from />
        <input class="input" type="date" value="${todayIso()}" style="width:auto" data-to />
        <select class="select" style="width:auto;min-width:160px" data-filter="action">
          <option value="">${t("admin.audit.allActions")}</option>
          ${[...new Set(AUDIT.map((a) => a.action))].map((a) => `<option value="${a}">${AUDIT.find((x) => x.action === a).actionLabel}</option>`).join("")}
        </select>
        <select class="select" style="width:auto;min-width:150px" data-filter="entity">
          <option value="">${t("admin.audit.allEntities")}</option>
          ${[...new Set(AUDIT.map((a) => a.entity))].map((e) => `<option value="${e}">${e}</option>`).join("")}
        </select>
        <button class="btn btn--ghost btn--sm" data-reset>${icon("refresh")}${t("common.reset")}</button>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>${t("admin.audit.colTime")}</th><th>${t("admin.audit.colActor")}</th><th>${t("admin.audit.colAction")}</th>
            <th>${t("admin.audit.colEntity")}</th><th>${t("admin.audit.colId")}</th><th>${t("common.details")}</th><th></th>
          </tr></thead>
          <tbody data-rows>
            ${AUDIT.map(
              (a) => `<tr data-audit="${a.id}" data-action="${a.action}" data-entity="${a.entity}">
                <td class="u-xs u-nowrap">${fmtDateTime(a.at)}</td>
                <td>
                  <div class="u-row" style="gap:8px">
                    <span class="avatar avatar--sm">${a.actor.slice(0, 1)}</span>
                    <div><div class="u-sm u-bold">${esc(a.actor)}</div><div class="u-xs u-muted">${a.role}</div></div>
                  </div>
                </td>
                <td>${badge(a.actionLabel, a.action === "merge" || a.action === "override" ? "warn" : a.action === "duplicate_flag" ? "danger" : "primary")}</td>
                <td class="u-xs">${a.entity}</td>
                <td class="num u-xs">${a.entityId}</td>
                <td class="u-xs u-soft" style="max-width:280px">${esc(a.detail)}</td>
                <td><button class="btn btn--ghost btn--sm btn--icon" data-detail="${a.id}" aria-label="${t("common.details")}">${icon("eye")}</button></td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
      <div data-empty class="u-hide">${emptyState({ title: t("common.noResults"), text: t("common.noResultsText"), iconName: "search" })}</div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <span class="u-xs u-muted">${t("admin.audit.immutable")}</span>
    </div>
  </div>`;
}

function mountAudit(root) {
  const rows = qsa("[data-audit]", root);
  let filters = { q: "", action: "", entity: "", from: isoDaysAgo(30), to: todayIso() };

  const paint = () => {
    let visible = 0;
    rows.forEach((r) => {
      const a = AUDIT.find((x) => x.id === r.getAttribute("data-audit"));
      const show =
        (!filters.q || r.textContent.toLowerCase().includes(filters.q.toLowerCase())) &&
        (!filters.action || r.getAttribute("data-action") === filters.action) &&
        (!filters.entity || r.getAttribute("data-entity") === filters.entity) &&
        (!filters.from || a.at.slice(0, 10) >= filters.from) &&
        (!filters.to || a.at.slice(0, 10) <= filters.to);
      r.classList.toggle("u-hide", !show);
      if (show) visible += 1;
    });
    qs("[data-empty]", root).classList.toggle("u-hide", visible > 0);
    qs("[data-count]", root).textContent = `${t("common.showing")} ${visible} ${t("common.of")} ${AUDIT.length}`;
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
  qs("[data-from]", root).addEventListener("change", (e) => {
    filters.from = e.target.value;
    paint();
  });
  qs("[data-to]", root).addEventListener("change", (e) => {
    filters.to = e.target.value;
    paint();
  });
  qs("[data-reset]", root).addEventListener("click", () => {
    filters = { q: "", action: "", entity: "", from: isoDaysAgo(30), to: todayIso() };
    qs("[data-search]", root).value = "";
    qsa("[data-filter]", root).forEach((s) => (s.value = ""));
    paint();
  });

  qsa("[data-detail]", root).forEach((btn) =>
    btn.addEventListener("click", () => {
      const a = AUDIT.find((x) => x.id === btn.getAttribute("data-detail"));
      openModal({
        title: t("admin.audit.detail"),
        sub: `${a.id} · ${fmtDateTime(a.at)}`,
        body: `<dl class="dl">
          <dt>${t("admin.audit.colActor")}</dt><dd>${a.actor} <span class="u-xs u-muted">(${a.role})</span></dd>
          <dt>${t("admin.audit.colAction")}</dt><dd>${a.actionLabel}</dd>
          <dt>${t("admin.audit.colEntity")}</dt><dd>${a.entity} · <span class="num">${a.entityId}</span></dd>
        </dl>
        <p class="u-sm u-soft u-mt-3">${esc(a.detail)}</p>
        <div class="u-grid u-md-grid-2 u-mt-4" style="gap:12px">
          <div class="card" style="box-shadow:none"><div class="card__body" style="padding:12px">
            <div class="u-xs u-muted u-mb-2">${t("admin.audit.before")}</div>
            <pre class="u-xs" style="margin:0;direction:ltr;white-space:pre-wrap">${esc(a.before ? JSON.stringify(a.before, null, 2) : "—")}</pre>
          </div></div>
          <div class="card" style="box-shadow:none"><div class="card__body" style="padding:12px">
            <div class="u-xs u-muted u-mb-2">${t("admin.audit.after")}</div>
            <pre class="u-xs" style="margin:0;direction:ltr;white-space:pre-wrap">${esc(a.after ? JSON.stringify(a.after, null, 2) : "—")}</pre>
          </div></div>
        </div>
        <div class="alert alert--neutral u-mt-4">${icon("lock")}<div>${t("admin.audit.immutable")}</div></div>`,
        footer: `<button class="btn btn--ghost" data-close>${t("common.close")}</button>`,
      });
    })
  );

  qs("[data-export]", root)?.addEventListener("click", () => {
    exportCsv(
      "adl-audit-log.csv",
      [t("admin.audit.colTime"), t("admin.audit.colActor"), t("admin.audit.colAction"), t("admin.audit.colEntity"), t("admin.audit.colId")],
      AUDIT.map((a) => [a.at, a.actor, a.actionLabel, a.entity, a.entityId])
    );
    toast(t("common.exported"));
  });
  paint();
}

/* ------------------------------- Settings -------------------------------- */
function settingsView() {
  const sections = [
    { href: "/admin/regions", icon: "map-pin", title: t("admin.settings.regionsText"), label: t("nav.regions") },
    { href: "/admin/priority-weights", icon: "scale", title: t("admin.settings.weightsText"), label: t("nav.weights") },
    { href: "/admin/organizations", icon: "building", title: t("admin.settings.orgsText"), label: t("nav.organizations") },
    { href: "/admin/users", icon: "shield", title: t("admin.settings.usersText"), label: t("nav.users") },
    { href: "/admin/audit-logs", icon: "history", title: t("admin.settings.auditText"), label: t("nav.audit") },
  ];

  return `${pageHead({
    title: t("admin.settings.title"),
    desc: t("admin.settings.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.settings")}</span>`,
    actions: `<span class="badge badge--primary badge--lg">${icon("shield")}${t("admin.settings.superAdminOnly")}</span>`,
  })}

  <div class="u-grid u-md-grid-2 u-lg-grid-3">
    ${sections
      .map(
        (s) => `<a class="feature" href="${s.href}" data-link style="color:inherit;display:flex;flex-direction:column;height:100%">
          <span class="feature__icon">${icon(s.icon)}</span>
          <h3 class="feature__title">${s.label}</h3>
          <p class="feature__text">${s.title}</p>
          <div class="u-row" style="gap:6px;margin-top:auto;padding-top:var(--sp-4);color:var(--c-primary);font-size:var(--fs-sm);font-weight:600">
            ${t("admin.settings.open")}${icon("arrow-left")}
          </div>
        </a>`
      )
      .join("")}
    <div class="feature" style="background:var(--c-surface-2);display:flex;flex-direction:column;height:100%">
      <span class="feature__icon" style="background:var(--c-secondary-soft);color:var(--c-secondary-strong)">${icon("package")}</span>
      <h3 class="feature__title">${t("admin.settings.aidTypes")}</h3>
      <p class="feature__text">${t("admin.settings.aidTypesText")}</p>
      <div class="u-row u-row--wrap" style="gap:6px;margin-top:auto;padding-top:var(--sp-4)">
        ${["سلة غذائية", "طحين", "مياه", "نقدي", "نظافة"].map((x) => `<span class="badge badge--neutral">${x}</span>`).join("")}
      </div>
    </div>
  </div>

  ${automationCard()}

  <div class="alert alert--neutral u-mt-5">${icon("info")}<div>${t("admin.settings.sub")}</div></div>`;
}

/* SRS §10.4 "إيقاف الطوارئ": switch any automated component off and fall back to manual work. */
function automationCard() {
  const a = GOVERNANCE.automation;
  if (!a) return "";
  const ai = a.aiService || {};
  return `<div class="card u-mt-5">
    <div class="card__head">
      <div><div class="card__title">${icon("shield")}إيقاف الطوارئ للمكوّنات الآلية</div>
        <p class="card__sub">عند الإيقاف يعود العمل يدويًا: لا اقتراحات ولا حسابات آلية، وتبقى القرارات البشرية ممكنة.</p></div>
      <span class="badge ${ai.reachable ? "badge--success" : "badge--warn"}">خدمة الذكاء الاصطناعي: ${ai.reachable ? `تعمل · ${esc(ai.model || "")}` : "غير متاحة — تُستخدم القواعد المحلية"}</span>
    </div>
    <div class="card__body"><div class="u-col" style="gap:10px">
      ${a.components.map((c) => `<label class="switch" style="justify-content:space-between;width:100%">
        <span>${esc(c.label)}</span>
        <span class="u-row" style="gap:8px">${c.enabled ? badge(t("common.active"), "success") : badge("موقوف", "danger")}
          <input type="checkbox" data-switch="${c.key}" ${c.enabled ? "checked" : ""} /></span>
      </label>`).join("")}
    </div></div>
    <div class="card__foot"><span class="u-xs u-muted">كل تغيير يُسجَّل في سجل التدقيق مع سببه.</span>
      <button class="btn btn--primary btn--sm" data-save-automation>${icon("save")}${t("common.save")}</button></div>
  </div>`;
}

function mountSettings(root) {
  qs("[data-save-automation]", root)?.addEventListener("click", () => {
    const switches = Object.fromEntries(qsa("[data-switch]", root).map((c) => [c.getAttribute("data-switch"), c.checked]));
    confirmDialog({
      title: "تأكيد تغيير المكوّنات الآلية",
      text: Object.entries(switches).filter(([, v]) => !v).length
        ? "ستتوقف المكوّنات غير المفعّلة فورًا لكل المستخدمين."
        : "ستعود كل المكوّنات للعمل.",
      requireReason: true,
      tone: "danger",
      onConfirm: async (reason) => {
        try {
          await actions.setAutomation(switches, reason);
        } catch (e) {
          return toast(apiMessage(e), "error");
        }
        toast(t("common.saved"));
        window.ADL.refresh(["automation"]);
      },
    });
  });
}

/* --------------------------------- Router --------------------------------- */
export function render(ctx) {
  if (ctx.path === "/admin/organizations") return orgsView();
  if (ctx.path === "/admin/users") return usersView();
  if (ctx.path === "/admin/regions") return regionsView();
  if (ctx.path === "/admin/priority-weights") return weightsView();
  if (ctx.path === "/admin/audit-logs") return auditView();
  return settingsView();
}

export function mount(root, ctx) {
  if (ctx.path === "/admin/organizations") return mountOrgs(root);
  if (ctx.path === "/admin/users") return mountUsers(root);
  if (ctx.path === "/admin/regions") return mountRegions(root);
  if (ctx.path === "/admin/priority-weights") return mountWeights(root);
  if (ctx.path === "/admin/audit-logs") return mountAudit(root);
  if (ctx.path === "/admin/settings") return mountSettings(root);
}
