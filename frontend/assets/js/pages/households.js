/* ==========================================================================
   S08 — Household list · S09 — Register household · S10 — Household profile
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, badge, priorityPill, card, pageHead, emptyState, pagination, toast, openModal, confirmDialog, qs, qsa, progressBar, scoreDial } from "../ui.js";
import {
  HOUSEHOLDS, householdById, membersOf, AID_RECORDS, REGIONS, regionName, HOUSING, SEVERITY, INCOME,
  BANDS, AID_TYPES, aidName, fmtDate, fmtNum, daysAgo, computePriority, FACTORS, orgName, HOUSEHOLD_AUDIT, fmtDateTime, sessionUser,
} from "../data.js";
import { navigate } from "../router.js";
import { actions, HOUSING_OUT, SEV_OUT, INCOME_OUT } from "../store.js";

const canRole = (roles) => roles.includes(sessionUser()?.role);

/** First validation message of an API error, for toasts. */
const apiMessage = (e) => Object.values(e.details?.fields || {})[0]?.[0] || e.message;

/* ------------------------------- List (S08) ------------------------------- */
const PAGE_SIZE = 8;

function priorityCell(h) {
  return priorityPill(h.score, h.band, { critical: t("prio.bandCritical").split(" ")[0], high: t("prio.bandHigh").split(" ")[0], medium: t("prio.bandMedium").split(" ")[0], low: t("prio.bandLow").split(" ")[0] });
}

function rowHtml(h) {
  return `<tr data-row="${h.id}">
    <td class="is-strong"><a class="table__link num" href="/households/${h.id}" data-link>${h.id}</a></td>
    <td>
      <div class="u-row" style="gap:10px">
        <span class="avatar avatar--sm">${esc(h.head.split(" ")[0].slice(0, 1))}</span>
        <div>
          <div class="u-bold" style="color:var(--c-text)">${esc(h.head)}</div>
          <div class="u-xs u-muted num" dir="ltr">${esc(h.phone)}</div>
        </div>
      </div>
    </td>
    <td>${esc(regionName(h.region))}</td>
    <td class="num">${h.size}</td>
    <td>${esc(HOUSING[h.housing]?.ar || "")}</td>
    <td>${priorityCell(h)}</td>
    <td class="date">${fmtDate(h.lastAid)}</td>
    <td>${badge(t("hh.statusActive"), "success", true)}</td>
    <td>
      <div class="table__actions">
        <a class="btn btn--ghost btn--sm btn--icon" href="/households/${h.id}" data-link aria-label="${t("common.viewProfile")}">${icon("eye")}</a>
        <a class="btn btn--ghost btn--sm btn--icon" href="/priority/${h.id}" data-link aria-label="${t("profile.viewPriority")}">${icon("gauge")}</a>
      </div>
    </td>
  </tr>`;
}

function listView(ctx) {
  const query = ctx.query.q || "";
  const regions = REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join("");

  return `${pageHead({
    title: t("hh.title"),
    desc: t("hh.sub"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <span aria-current="page">${t("nav.households")}</span>`,
    actions: `<button class="btn btn--outline" data-export>${icon("download")}${t("common.export")}</button>
      ${canRole(["super_admin", "org_admin"]) ? `<button class="btn btn--outline" data-import>${icon("upload")}استيراد Excel / CSV</button>` : ""}
      ${canRole(["super_admin", "org_admin", "reviewer", "field_officer"]) ? `<a class="btn btn--primary" href="/households/new" data-link>${icon("user-plus")}${t("hh.register")}</a>` : ""}`,
  })}

  <div class="card">
    <div class="card__head" style="gap:12px">
      <div class="toolbar u-grow">
        <div class="toolbar__search">
          ${icon("search")}
          <input class="input" type="search" placeholder="${t("hh.searchPlaceholder")}" value="${esc(query)}" data-search />
        </div>
        <select class="select" style="width:auto;min-width:140px" data-filter="region">
          <option value="">${t("common.allRegions")}</option>${regions}
        </select>
        <select class="select" style="width:auto;min-width:150px" data-filter="housing">
          <option value="">${t("hh.colHousing")}</option>
          ${Object.entries(HOUSING).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}
        </select>
        <select class="select" style="width:auto;min-width:150px" data-filter="band">
          <option value="">${t("common.all")} · ${t("prio.colBand")}</option>
          <option value="critical">${BANDS.critical.ar}</option>
          <option value="high">${BANDS.high.ar}</option>
          <option value="medium">${BANDS.medium.ar}</option>
          <option value="low">${BANDS.low.ar}</option>
        </select>
        <button class="btn btn--ghost btn--sm" data-clear-filters>${icon("x")}${t("common.clear")}</button>
      </div>
    </div>
    <div class="card__body card__body--flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th><button data-sort="id">${t("hh.colFile")}${icon("chevron-down")}</button></th>
              <th><button data-sort="head">${t("hh.colHead")}${icon("chevron-down")}</button></th>
              <th>${t("common.region")}</th>
              <th><button data-sort="size">${t("hh.colSize")}${icon("chevron-down")}</button></th>
              <th>${t("hh.colHousing")}</th>
              <th><button data-sort="score">${t("hh.colPriority")}${icon("chevron-down")}</button></th>
              <th><button data-sort="lastAid">${t("hh.colLastAid")}${icon("chevron-down")}</button></th>
              <th>${t("common.status")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody data-rows></tbody>
        </table>
      </div>
      <div data-empty class="u-hide">${emptyState({ title: t("hh.noResultsTitle"), text: t("common.noResultsText"), iconName: "search" })}</div>
    </div>
    <div class="card__foot">
      <span class="u-xs u-muted" data-count></span>
      <div data-pager></div>
    </div>
  </div>

  <div class="alert alert--neutral u-mt-4">${icon("shield")}<div>${t("hh.exportNote")}</div></div>`;
}

function mountList(root, ctx) {
  let state = {
    q: ctx.query.q || "",
    region: ctx.query.region || "",
    housing: "",
    band: "",
    sort: "score",
    dir: "desc",
    page: 1,
  };

  const tbody = qs("[data-rows]", root);
  const pager = qs("[data-pager]", root);
  const countEl = qs("[data-count]", root);
  const emptyEl = qs("[data-empty]", root);

  const filtered = () => {
    const q = state.q.trim().toLowerCase();
    let list = HOUSEHOLDS.filter((h) => {
      const matchQ = !q || h.head.toLowerCase().includes(q) || h.id.toLowerCase().includes(q) || h.phone.includes(q) || h.headEn.toLowerCase().includes(q);
      const matchR = !state.region || h.region === state.region;
      const matchH = !state.housing || h.housing === state.housing;
      const matchB = !state.band || h.band === state.band;
      return matchQ && matchR && matchH && matchB;
    });
    list.sort((a, b) => {
      const dir = state.dir === "asc" ? 1 : -1;
      if (state.sort === "score") return (a.score - b.score) * dir;
      if (state.sort === "size") return (a.size - b.size) * dir;
      if (state.sort === "lastAid") return String(a.lastAid).localeCompare(String(b.lastAid)) * dir;
      if (state.sort === "head") return a.head.localeCompare(b.head, "ar") * dir;
      return a.id.localeCompare(b.id) * dir;
    });
    return list;
  };

  const paint = () => {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    tbody.innerHTML = slice.map(rowHtml).join("");
    emptyEl.classList.toggle("u-hide", list.length > 0);
    countEl.textContent = `${t("common.showing")} ${slice.length} ${t("common.of")} ${fmtNum(list.length)}`;
    pager.innerHTML = pagination({
      page: state.page,
      pages,
      label: `${t("common.page")} ${state.page} / ${pages}`,
    });
    qsa("[data-page]", pager).forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = btn.getAttribute("data-page");
        if (v === "next") state.page = Math.min(pages, state.page + 1);
        else if (v === "prev") state.page = Math.max(1, state.page - 1);
        else state.page = Number(v);
        paint();
      });
    });
    tbody.querySelectorAll("[data-row]").forEach((tr) => {
      tr.style.cursor = "pointer";
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        navigate(`/households/${tr.getAttribute("data-row")}`);
      });
    });
  };

  qs("[data-search]", root).addEventListener("input", (e) => {
    state.q = e.target.value;
    state.page = 1;
    paint();
  });
  qsa("[data-filter]", root).forEach((sel) => {
    sel.addEventListener("change", () => {
      state[sel.getAttribute("data-filter")] = sel.value;
      state.page = 1;
      paint();
    });
  });
  qsa("[data-sort]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sort");
      if (state.sort === key) state.dir = state.dir === "asc" ? "desc" : "asc";
      else {
        state.sort = key;
        state.dir = "desc";
      }
      paint();
    });
  });
  qs("[data-clear-filters]", root)?.addEventListener("click", () => {
    state = { q: "", region: "", housing: "", band: "", sort: "score", dir: "desc", page: 1 };
    qs("[data-search]", root).value = "";
    qsa("[data-filter]", root).forEach((s) => (s.value = ""));
    paint();
  });
  qs("[data-export]", root)?.addEventListener("click", async () => {
    const { exportCsv } = await import("../ui.js");
    exportCsv(
      "adl-households.csv",
      [t("hh.colFile"), t("hh.colHead"), t("common.region"), t("hh.colSize"), t("hh.colPriority"), t("hh.colLastAid")],
      filtered().map((h) => [h.id, h.head, regionName(h.region), h.size, h.score, h.lastAid])
    );
    toast(t("common.exported"));
  });

  qs("[data-import]", root)?.addEventListener("click", openImport);

  paint();
}

/* US-07 / FR-11: import from Excel or CSV — preview first (row errors + likely duplicates), then confirm. */
const IMPORT_COLUMNS = "head_name, national_id, phone, region_id, address, members_count, children, elderly, disabled, pregnant, chronic, housing, income, female_head, severity, needs";

function openImport() {
  openModal({
    title: "استيراد أسر من ملف",
    sub: "Excel (.xlsx) أو CSV بترميز UTF-8 — الصف الأول أسماء الأعمدة",
    wide: true,
    body: `<div class="field">
        <input class="input" type="file" accept=".xlsx,.csv" data-file />
        <span class="field__hint" dir="ltr">${IMPORT_COLUMNS}</span>
        <span class="field__hint">housing: tent | displaced_host | rented_damaged | owned_safe · severity: 1–5 · needs: food|water|…</span>
      </div>
      <div data-preview class="u-mt-4"></div>`,
    footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
      <button class="btn btn--outline" data-check>${icon("eye")}معاينة</button>
      <button class="btn btn--primary" data-commit disabled>${icon("upload")}استيراد الصفوف السليمة</button>`,
    onMount: (el, close) => {
      const file = () => el.querySelector("[data-file]").files[0];
      const preview = el.querySelector("[data-preview]");
      const run = async (commit) => {
        if (!file()) return toast("اختر ملفًا أولًا", "error");
        preview.innerHTML = `<p class="u-sm u-muted">جارٍ المعالجة…</p>`;
        let r;
        try {
          r = await actions.importHouseholds(file(), commit);
        } catch (e) {
          preview.innerHTML = `<div class="alert alert--danger">${icon("alert-circle")}<div>${esc(apiMessage(e))}</div></div>`;
          return;
        }
        const m = r.meta;
        if (commit) {
          close();
          toast(`تم استيراد ${m.created} أسرة — يجري فحص التكرار في الخلفية.`);
          window.ADL.refresh();
          return;
        }
        el.querySelector("[data-commit]").disabled = m.rows - m.invalid === 0;
        preview.innerHTML = `<div class="u-row u-mb-3" style="gap:8px;flex-wrap:wrap">
            ${badge(`${m.rows} صف`, "neutral")} ${badge(`${m.rows - m.invalid} سليم`, "success")}
            ${badge(`${m.invalid} فيه أخطاء`, m.invalid ? "danger" : "neutral")} ${badge(`${m.withDuplicates} يشبه أسرًا مسجلة`, m.withDuplicates ? "warn" : "neutral")}
          </div>
          <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="table"><thead><tr><th>#</th><th>${t("hh.colHead")}</th><th>الأخطاء</th><th>تشابه</th></tr></thead><tbody>
          ${r.data.map((row) => `<tr><td class="num">${row.line}</td><td>${esc(row.headName || "—")}</td>
            <td class="u-xs" style="color:var(--c-danger)">${row.errors.map(esc).join("<br>") || "—"}</td>
            <td class="u-xs">${row.duplicates.map((d) => `${esc(d.id)} (${d.score}%)`).join("، ") || "—"}</td></tr>`).join("")}
          </tbody></table></div>`;
      };
      el.querySelector("[data-check]").addEventListener("click", () => run(false));
      el.querySelector("[data-commit]").addEventListener("click", () => run(true));
    },
  });
}

/* ---------------------------- Register (S09) ------------------------------ */
const STEP_KEYS = ["reg.step1", "reg.step2", "reg.step3", "reg.step4", "reg.step5"];

function registerView() {
  const stepper = STEP_KEYS.map(
    (k, i) => `<div class="step ${i === 0 ? "is-active" : ""}" data-step-chip="${i + 1}">
      <span class="step__num">${i + 1}</span><span>${t(k)}</span>
    </div>${i < STEP_KEYS.length - 1 ? '<span class="step__line"></span>' : ""}`
  ).join("");

  const needsRows = AID_TYPES.slice(0, 5)
    .map(
      (a, i) => `<div class="u-row u-row--between" style="padding:10px 0;border-bottom:1px solid var(--c-border);gap:12px">
        <span class="u-sm" style="font-weight:500">${a.name}</span>
        <select class="select" style="width:auto;min-width:150px" data-need="${a.id}">
          <option value="low">${SEVERITY.low.ar}</option>
          <option value="medium" ${i === 1 ? "selected" : ""}>${SEVERITY.medium.ar}</option>
          <option value="high" ${i === 0 ? "selected" : ""}>${SEVERITY.high.ar}</option>
          <option value="critical">${SEVERITY.critical.ar}</option>
        </select>
      </div>`
    )
    .join("");

  return `${pageHead({
    title: t("reg.title"),
    desc: t("reg.sub"),
    breadcrumb: `<a href="/households" data-link>${t("nav.households")}</a> / <span aria-current="page">${t("reg.title")}</span>`,
    actions: `<button class="btn btn--outline" data-save-draft>${icon("save")}${t("common.saveDraft")}</button>`,
  })}

  <div class="card u-mb-4">
    <div class="card__body" style="padding:14px 20px">
      <div class="stepper">${stepper}</div>
    </div>
  </div>

  <form data-reg-form novalidate>
    <div class="card">
      <div class="card__body">
        <!-- Step 1 -->
        <section data-panel="1">
          <h2 class="form-section__title">${icon("user")}${t("reg.step1")}</h2>
          <div class="form-grid form-grid--2">
            <div class="field" style="grid-column:1/-1">
              <label class="field__label" for="headName">${t("reg.headName")} <span class="req">*</span></label>
              <input class="input" id="headName" name="head" required placeholder="مثال: أحمد عبد الله النجار" />
              <span class="field__hint">${t("reg.headNameHint")}</span>
            </div>
            <div class="field">
              <label class="field__label" for="nid">${t("reg.nationalId")} <span class="req">*</span></label>
              <input class="input" id="nid" dir="ltr" inputmode="numeric" required placeholder="9xxxxxxxx" />
            </div>
            <div class="field">
              <label class="field__label" for="phone">${t("reg.phone")} <span class="req">*</span></label>
              <input class="input" id="phone" dir="ltr" inputmode="tel" required placeholder="0599 000 000" />
            </div>
            <div class="field">
              <label class="field__label" for="altPhone">${t("reg.altPhone")}</label>
              <input class="input" id="altPhone" dir="ltr" inputmode="tel" />
            </div>
            <div class="field">
              <label class="field__label" for="region">${t("reg.region")} <span class="req">*</span></label>
              <select class="select" id="region" required>
                ${REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join("")}
              </select>
            </div>
            <div class="field" style="grid-column:1/-1">
              <label class="field__label" for="address">${t("reg.address")}</label>
              <input class="input" id="address" placeholder="الحي / الشارع / رقم المبنى" />
            </div>
          </div>
        </section>

        <!-- Step 2 -->
        <section data-panel="2" class="u-hide">
          <h2 class="form-section__title">${icon("users")}${t("reg.step2")}</h2>
          <div class="form-grid form-grid--2 u-mb-4">
            <div class="field">
              <label class="field__label" for="size">${t("reg.size")} <span class="req">*</span></label>
              <input class="input" id="size" type="number" min="1" max="30" value="5" required />
            </div>
            <div class="field">
              <span class="field__label">${t("reg.femaleHeaded")}</span>
              <label class="switch"><input type="checkbox" data-female-headed /> ${t("common.yes")}</label>
            </div>
            <div class="field">
              <span class="field__label">${t("reg.fatherOrphaned")}</span>
              <label class="switch"><input type="checkbox" data-father-orphaned /> ${t("common.yes")}</label>
            </div>
          </div>
          <div data-members class="u-col" style="gap:10px"></div>
          <button type="button" class="btn btn--outline btn--sm u-mt-3" data-add-member>${icon("plus")}${t("reg.addMember")}</button>
        </section>

        <!-- Step 3 -->
        <section data-panel="3" class="u-hide">
          <h2 class="form-section__title">${icon("heart")}${t("reg.needs")}</h2>
          <p class="u-sm u-muted u-mb-4">${t("reg.needsHint")}</p>
          <div>${needsRows}</div>
          <div class="form-grid form-grid--2 u-mt-4">
            <div class="field">
              <label class="field__label" for="severity">${t("reg.severity")} <span class="req">*</span></label>
              <select class="select" id="severity">
                <option value="low">${SEVERITY.low.ar}</option>
                <option value="medium">${SEVERITY.medium.ar}</option>
                <option value="high" selected>${SEVERITY.high.ar}</option>
                <option value="critical">${SEVERITY.critical.ar}</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="income">${t("reg.income")}</label>
              <select class="select" id="income">
                ${Object.entries(INCOME).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}
              </select>
            </div>
          </div>
        </section>

        <!-- Step 4 -->
        <section data-panel="4" class="u-hide">
          <h2 class="form-section__title">${icon("map-pin")}${t("reg.step4")}</h2>
          <div class="form-grid form-grid--2">
            <div class="field">
              <label class="field__label" for="housing">${t("reg.housing")} <span class="req">*</span></label>
              <select class="select" id="housing">
                ${Object.entries(HOUSING).map(([k, v]) => `<option value="${k}">${v.ar}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="region2">${t("reg.region")}</label>
              <input class="input" id="region2" value="${REGIONS[0].name}" readonly />
            </div>
            <div class="field" style="grid-column:1/-1">
              <label class="field__label">${t("admin.regions.boundary")}</label>
              <div class="map-shell" style="min-height:180px;display:grid;place-items:center">
                <div class="u-center u-sm u-muted">
                  <span class="kpi__icon" style="margin:0 auto 8px">${icon("map-pin")}</span>
                  ${t("cov.aggregated")}
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Step 5 -->
        <section data-panel="5" class="u-hide">
          <h2 class="form-section__title">${icon("file-check")}${t("reg.step5")}</h2>
          <div class="u-col" style="gap:14px">
            <div class="alert alert--info" data-dup-status>${icon("copy")}<div>${t("reg.duplicateChecking")}</div></div>
            <label class="check">
              <input type="checkbox" data-consent />
              <span><strong>${t("reg.consent")}</strong><br /><span class="u-xs u-muted">${t("reg.consentText")}</span></span>
            </label>
            <div class="field">
              <label class="field__label">${t("reg.consentTime")}</label>
              <input class="input" readonly value="${new Date().toLocaleString("en-GB")}" dir="ltr" />
            </div>
            <div class="card" style="box-shadow:none;background:var(--c-surface-2)">
              <div class="card__body">
                <p class="u-sm u-bold u-mb-2">${t("reg.review")}</p>
                <dl class="dl" data-review></dl>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div class="card__foot" style="justify-content:space-between">
        <button type="button" class="btn btn--outline" data-prev disabled>${icon("arrow-right")}${t("common.previous")}</button>
        <div class="u-row">
          <span class="u-xs u-muted" data-step-label>${t("common.step")} 1 ${t("common.ofSteps")} 5</span>
          <button type="button" class="btn btn--primary" data-next>${t("common.next")}${icon("arrow-left")}</button>
          <button type="submit" class="btn btn--primary u-hide" data-submit>${icon("save")}${t("reg.submit")}</button>
        </div>
      </div>
    </div>
  </form>`;
}

function memberRowHtml(index) {
  return `<div class="card" style="box-shadow:none" data-member>
    <div class="card__body" style="padding:12px">
      <div class="form-grid form-grid--3">
        <div class="field">
          <label class="field__label">${t("reg.memberName")}</label>
          <input class="input" data-m-name ${index === 0 ? 'value=""' : ""} placeholder="${t("reg.memberName")}" />
        </div>
        <div class="field">
          <label class="field__label">${t("reg.memberRel")}</label>
          <select class="select" data-m-rel>
            <option>رب الأسرة</option><option>الزوجة</option><option>ابن</option><option>ابنة</option><option>الأب</option><option>الأم</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">${t("reg.memberAge")}</label>
          <input class="input" type="number" min="0" max="120" data-m-age />
        </div>
        <div class="field">
          <label class="field__label">${t("reg.memberGender")}</label>
          <select class="select" data-m-gender><option value="male">${t("reg.male")}</option><option value="female">${t("reg.female")}</option></select>
        </div>
        <div class="field">
          <label class="field__label">${t("reg.memberVuln")}</label>
          <select class="select" data-m-vuln>
            <option>—</option><option>طفل &lt; 5</option><option>مسنّ &gt; 65</option><option>إعاقة</option><option>حامل</option><option>مرض مزمن</option>
          </select>
        </div>
        <div class="field" style="justify-content:flex-end">
          <button type="button" class="btn btn--danger-ghost btn--sm" data-remove-member>${icon("trash")}${t("common.remove")}</button>
        </div>
      </div>
    </div>
  </div>`;
}

function mountRegister(root) {
  let step = 1;
  const panels = qsa("[data-panel]", root);
  const chips = qsa("[data-step-chip]", root);
  const membersHost = qs("[data-members]", root);

  const addMember = () => {
    membersHost.insertAdjacentHTML("beforeend", memberRowHtml(membersHost.children.length));
    bindMemberRemoval();
  };
  const bindMemberRemoval = () => {
    qsa("[data-remove-member]", membersHost).forEach((btn) => {
      btn.onclick = () => {
        if (membersHost.children.length <= 1) {
          toast(t("reg.needOne"), "error");
          return;
        }
        btn.closest("[data-member]").remove();
      };
    });
  };
  addMember();
  addMember();
  qs("[data-add-member]", root).addEventListener("click", addMember);

  const showStep = (n) => {
    step = n;
    panels.forEach((p) => p.classList.toggle("u-hide", Number(p.getAttribute("data-panel")) !== n));
    chips.forEach((c) => {
      const i = Number(c.getAttribute("data-step-chip"));
      c.classList.toggle("is-active", i === n);
      c.classList.toggle("is-done", i < n);
    });
    qs("[data-prev]", root).disabled = n === 1;
    qs("[data-next]", root).classList.toggle("u-hide", n === 5);
    qs("[data-submit]", root).classList.toggle("u-hide", n !== 5);
    qs("[data-step-label]", root).textContent = `${t("common.step")} ${n} ${t("common.ofSteps")} 5`;
    if (n === 5) runDuplicateCheck();
  };

  const validateStep = () => {
    if (step === 1) {
      const required = ["#headName", "#nid", "#phone"];
      for (const sel of required) {
        const el = qs(sel, root);
        if (!el.value.trim()) {
          el.setAttribute("aria-invalid", "true");
          el.focus();
          el.addEventListener("input", () => el.removeAttribute("aria-invalid"), { once: true });
          return false;
        }
      }
    }
    return true;
  };

  /** The form as the API payload (members' vulnerabilities become the household counts). */
  const collectPayload = () => {
    const head = qs("#headName", root).value.trim();
    const members = qsa("[data-member]", membersHost)
      .map((row) => {
        const vuln = qs("[data-m-vuln]", row).value;
        const rel = qs("[data-m-rel]", row).value;
        const age = qs("[data-m-age]", row).value;
        return {
          name: qs("[data-m-name]", row).value.trim() || (rel === "رب الأسرة" ? head : ""),
          relation: rel,
          age: age === "" ? null : Number(age),
          gender: qs("[data-m-gender]", row).value,
          vuln,
          disability: vuln === "إعاقة",
          chronicIllness: vuln === "مرض مزمن",
          pregnantOrNursing: vuln === "حامل",
        };
      })
      .filter((m) => m.name);
    const count = (fn) => members.filter(fn).length;
    const needs = qsa("[data-need]", root).filter((s) => ["high", "critical"].includes(s.value)).map((s) => s.getAttribute("data-need"));
    return {
      headName: head,
      nationalId: qs("#nid", root).value.trim() || null,
      phone: qs("#phone", root).value.trim() || null,
      regionId: qs("#region", root).value,
      address: qs("#address", root).value.trim() || null,
      membersCount: Math.max(Number(qs("#size", root).value) || 1, members.length || 1),
      children: count((m) => m.vuln === "طفل < 5" || (m.age !== null && m.age < 5)),
      elderly: count((m) => m.vuln === "مسنّ > 65" || (m.age !== null && m.age > 65)),
      disabled: count((m) => m.disability),
      pregnant: count((m) => m.pregnantOrNursing),
      chronic: count((m) => m.chronicIllness),
      femaleHead: qs("[data-female-headed]", root).checked,
      fatherOrphaned: qs("[data-father-orphaned]", root).checked,
      housing: HOUSING_OUT[qs("#housing", root).value],
      severity: SEV_OUT[qs("#severity", root).value],
      income: INCOME_OUT[qs("#income", root).value],
      needs,
      consent: qs("[data-consent]", root).checked,
      members: members.map(({ vuln, ...m }) => m),
    };
  };

  const runDuplicateCheck = () => {
    const status = qs("[data-dup-status]", root);
    status.className = "alert alert--info";
    status.innerHTML = `${icon("copy")}<div>${t("reg.duplicateChecking")}</div>`;
    actions
      .checkDuplicate(collectPayload())
      .then((matches) => {
        if (!matches.length) {
          status.className = "alert alert--success";
          status.innerHTML = `${icon("check-circle")}<div><div class="alert__title">لا توجد سجلات مشابهة</div>
            <div>لم يجد محرك المطابقة أسرة مسجلة بنفس الهوية أو الهاتف أو اسم قريب.</div></div>`;
          return;
        }
        const top = matches[0];
        status.className = "alert alert--warn";
        status.innerHTML = `${icon("alert-triangle")}<div>
          <div class="alert__title">${t("reg.duplicateFound")}</div>
          <div>${t("reg.duplicateText")}</div>
          ${matches
            .map(
              (m) => `<div class="u-row u-mt-2" style="gap:8px;flex-wrap:wrap">
                <span class="badge badge--${m.score >= 85 ? "danger" : "warn"}">${t("common.confidence")} ${m.score}%</span>
                <span class="badge badge--neutral">${esc(m.household.id)} · ${esc(m.household.headName)}</span>
                <span class="u-xs u-muted">${m.reasons.map((r) => esc(r.label)).join(" · ")}</span>
                <a class="btn btn--outline btn--sm" href="/households/${encodeURIComponent(m.household.id)}" data-link>${t("reg.openCompare")}</a>
              </div>`
            )
            .join("")}
          <div class="u-xs u-muted u-mt-2">الحفظ يعني «متابعة كأسرة جديدة»، وسيُضاف الزوج تلقائيًا لقائمة مراجعة التكرار (${top.score}%).</div></div>`;
      })
      .catch((e) => {
        status.className = "alert alert--danger";
        status.innerHTML = `${icon("alert-circle")}<div>${esc(apiMessage(e))}</div>`;
      });

    const review = qs("[data-review]", root);
    const region = qs("#region", root);
    review.innerHTML = `
      <dt>${t("hh.colHead")}</dt><dd>${esc(qs("#headName", root).value || "—")}</dd>
      <dt>${t("reg.phone")}</dt><dd class="num">${esc(qs("#phone", root).value || "—")}</dd>
      <dt>${t("common.region")}</dt><dd>${esc(region.options[region.selectedIndex].text)}</dd>
      <dt>${t("reg.size")}</dt><dd class="num">${qs("#size", root).value}</dd>
      <dt>${t("reg.housing")}</dt><dd>${esc(qs("#housing", root).options[qs("#housing", root).selectedIndex].text)}</dd>
      <dt>${t("reg.severity")}</dt><dd>${esc(qs("#severity", root).options[qs("#severity", root).selectedIndex].text)}</dd>`;
  };

  qs("[data-next]", root).addEventListener("click", () => {
    if (!validateStep()) return;
    if (step < 5) showStep(step + 1);
  });
  qs("[data-prev]", root).addEventListener("click", () => step > 1 && showStep(step - 1));
  qsa("[data-step-chip]", root).forEach((chip) =>
    chip.addEventListener("click", () => {
      const target = Number(chip.getAttribute("data-step-chip"));
      if (target < step) showStep(target);
    })
  );
  qs("[data-save-draft]", root)?.addEventListener("click", () => toast(t("common.saved"), "info"));
  qs("#region", root).addEventListener("change", (e) => {
    qs("#region2", root).value = e.target.options[e.target.selectedIndex].text;
  });

  qs("[data-reg-form]", root).addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!qs("[data-consent]", root).checked) {
      toast(t("reg.needConsent"), "error");
      return;
    }
    const submit = qs("[data-submit]", root);
    submit.disabled = true;
    let saved;
    try {
      // The user has seen the duplicate check on this step: saving = "continue as a new household".
      saved = await actions.createHousehold({ ...collectPayload(), confirmNew: true });
    } catch (err) {
      submit.disabled = false;
      toast(apiMessage(err), "error");
      return;
    }
    const newId = saved.id;
    qs("#page").innerHTML = `<div class="card" style="max-width:640px;margin:40px auto">
      <div class="card__body u-center" style="padding:40px 24px">
        <span class="state-icon" style="color:var(--c-success)">${icon("check-circle")}</span>
        <h1 class="state-title">${t("reg.savedTitle")}</h1>
        <p class="state-text">${t("reg.savedText", { id: newId })}</p>
        <div class="alert alert--neutral u-mt-4" style="text-align:start">${icon("history")}<div>${t("reg.savedNote")}</div></div>
        <div class="state-actions">
          <a class="btn btn--primary" href="/households/${newId}" data-link>${t("reg.viewProfile")}</a>
          <a class="btn btn--outline" href="/households/new" data-link>${t("reg.addAnother")}</a>
        </div>
      </div>
    </div>`;
  });
}

/* ---------------------------- Profile (S10) ------------------------------- */
function profileTabs(h) {
  const tabs = [
    ["overview", t("profile.overview")],
    ["members", t("profile.membersTab")],
    ["needs", t("profile.needsTab")],
    ["aid", t("profile.aidTab")],
    ["priority", t("profile.priorityTab")],
    ["history", t("profile.historyTab")],
  ];
  return `<div class="tabs" role="tablist">
    ${tabs.map(([id, label], i) => `<button class="tab ${i === 0 ? "is-active" : ""}" data-tab="${id}" role="tab">${label}</button>`).join("")}
  </div>`;
}

function overviewPanel(h) {
  const members = membersOf(h.id);
  return `<div class="u-grid u-lg-grid-2" style="gap:16px">
    <div class="u-col" style="gap:16px">
      ${card({
        title: t("profile.overview"),
        iconName: "user",
        body: `<dl class="dl">
          <dt>${t("profile.fileId")}</dt><dd class="num">${h.id}</dd>
          <dt>${t("profile.nationalId")}</dt><dd class="num" dir="ltr">${h.nid} <span class="badge badge--neutral">${t("common.masked")}</span></dd>
          <dt>${t("reg.phone")}</dt><dd class="num" dir="ltr">${h.phone}</dd>
          <dt>${t("common.region")}</dt><dd>${regionName(h.region)}</dd>
          <dt>${t("reg.size")}</dt><dd class="num">${h.size}</dd>
          <dt>${t("reg.housing")}</dt><dd>${HOUSING[h.housing]?.ar}</dd>
          <dt>${t("reg.income")}</dt><dd>${INCOME[h.income]?.ar}</dd>
          <dt>${t("reg.femaleHeaded")}</dt><dd>${h.femaleHeaded ? t("common.yes") : t("common.no")}</dd>
          <dt>${t("reg.fatherOrphaned")}</dt><dd>${h.fatherOrphaned ? t("common.yes") : t("common.no")}</dd>
          <dt>${t("profile.consent")}</dt><dd>${badge(t("profile.consentYes"), "success")}</dd>
          <dt>${t("profile.createdBy")}</dt><dd>${esc(h.createdBy || "—")} · ${fmtDate(h.created)}</dd>
        </dl>`,
      })}
    </div>
    <div class="u-col" style="gap:16px">
      ${card({
        title: t("profile.priorityTab"),
        iconName: "gauge",
        headActions: `<a class="btn btn--ghost btn--sm" href="/priority/${h.id}" data-link>${t("profile.viewPriority")}${icon("arrow-left")}</a>`,
        body: `<div class="score-hero">
          ${scoreDial(h.score, h.band)}
          <div class="u-grow">
            ${priorityPill(h.score, h.band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}
            <p class="u-sm u-soft u-mt-2">${t("prio.daysSince", { n: h.priority.days })}</p>
            <div class="u-col u-mt-3" style="gap:8px">
              ${h.priority.factors
                .slice(0, 3)
                .map(
                  (f) => `<div class="bar-row">
                    <div class="bar-row__head"><span class="bar-row__label u-xs">${f.ar}</span><span class="bar-row__value u-xs num">${f.contribution}</span></div>
                    ${progressBar((f.contribution / f.weight) * 100)}
                  </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
        ${h.override ? `<div class="alert alert--warn u-mt-4">${icon("edit")}<div><strong>${t("prio.overriddenBy")}: ${h.override.by}</strong><div class="u-xs">${h.override.reason}</div></div></div>` : ""}`,
      })}
      ${card({
        title: t("profile.aidTab"),
        iconName: "package",
        body: `<div class="kv-strip">
          <div class="kv-strip__item"><span class="kv-strip__label">${t("profile.aidCount")}</span><span class="kv-strip__value num">${AID_RECORDS.filter((a) => a.household === h.id).length}</span></div>
          <div class="kv-strip__item"><span class="kv-strip__label">${t("hh.colLastAid")}</span><span class="kv-strip__value">${fmtDate(h.lastAid)}</span></div>
          <div class="kv-strip__item"><span class="kv-strip__label">${t("profile.daysSince")}</span><span class="kv-strip__value num">${h.priority.days}</span></div>
        </div>`,
        footer: `<a class="btn btn--ghost btn--sm" href="/aid?q=${h.id}" data-link>${t("nav.aid")}${icon("arrow-left")}</a>`,
      })}
      ${card({
        title: t("profile.membersTab"),
        iconName: "users",
        body: `<div>${members
          .slice(0, 4)
          .map(
            (m) => `<div class="member-row">
              <span class="avatar avatar--sm ${m.gender === "female" ? "avatar--gold" : ""}">${m.name.slice(0, 1)}</span>
              <div class="u-grow"><div class="member-row__name">${m.name}</div><div class="member-row__meta">${m.rel} · ${m.age}</div></div>
              ${m.vuln !== "—" ? badge(m.vuln, "warn") : ""}
            </div>`
          )
          .join("")}</div>`,
      })}
    </div>
  </div>`;
}

function membersPanel(h) {
  const members = membersOf(h.id);
  return card({
    title: t("profile.membersTab"),
    sub: t("profile.memberCount", { n: members.length }),
    iconName: "users",
    flush: true,
    body: `<div class="table-wrap"><table class="table" style="min-width:560px">
      <thead><tr>
        <th>${t("common.name")}</th><th>${t("reg.memberRel")}</th><th>${t("reg.memberAge")}</th><th>${t("reg.memberGender")}</th><th>${t("reg.memberVuln")}</th>
      </tr></thead>
      <tbody>${members
        .map(
          (m) => `<tr>
            <td class="is-strong">${m.name}</td>
            <td>${m.rel}</td>
            <td class="num">${m.age}</td>
            <td>${m.gender === "female" ? t("reg.female") : t("reg.male")}</td>
            <td>${m.vuln !== "—" ? badge(m.vuln, "warn") : '<span class="u-muted">—</span>'}</td>
          </tr>`
        )
        .join("")}</tbody>
    </table></div>`,
  });
}

function needsPanel(h) {
  const needs = [
    { label: "سلة غذائية", sev: h.severity, note: "احتياج متكرر شهري" },
    { label: "مياه شرب", sev: h.housing === "shelter" || h.housing === "camp" ? "critical" : "high", note: "نقص في الإمداد اليومي" },
    { label: "حزمة نظافة", sev: "medium", note: "كل 3 أشهر" },
    { label: "مساعدة نقدية", sev: h.income === "none" ? "critical" : "medium", note: "لتغطية الإيجار" },
  ];
  return `<div class="u-grid u-lg-grid-2" style="gap:16px">
    ${card({
      title: t("profile.needsTab"),
      iconName: "heart",
      body: `<div class="u-col" style="gap:14px">
        ${needs
          .map((n) => {
            const tone = n.sev === "critical" ? "danger" : n.sev === "high" ? "warn" : "info";
            return `<div class="u-row u-row--between" style="gap:12px;padding-bottom:12px;border-bottom:1px solid var(--c-border)">
              <div><div class="u-sm u-bold">${n.label}</div><div class="u-xs u-muted">${n.note}</div></div>
              ${badge(SEVERITY[n.sev].ar, tone, true)}
            </div>`;
          })
          .join("")}
      </div>`,
    })}
    ${card({
      title: t("reg.severity"),
      iconName: "activity",
      body: `<div class="u-row" style="gap:16px;align-items:flex-start">
        ${scoreDial(75, "critical")}
        <div class="u-sm u-soft">
          <p>${t("prio.advisoryNote")}</p>
          <div class="u-mt-3">${badge(SEVERITY[h.severity].ar, "danger", true)}</div>
        </div>
      </div>`,
    })}
  </div>`;
}

function aidPanel(h) {
  const rows = AID_RECORDS.filter((a) => a.household === h.id);
  if (!rows.length) return card({ title: t("profile.aidTab"), body: emptyState({ title: t("profile.noAid"), iconName: "package" }) });
  return card({
    title: t("profile.aidTab"),
    iconName: "package",
    flush: true,
    body: `<div class="table-wrap"><table class="table" style="min-width:640px">
      <thead><tr><th>${t("aid.colRecord")}</th><th>${t("aid.colType")}</th><th>${t("aid.colQty")}</th><th>${t("aid.colDate")}</th><th>${t("aid.colOrg")}</th><th>${t("common.status")}</th></tr></thead>
      <tbody>${rows
        .map(
          (a) => `<tr>
            <td class="is-strong num">${a.id}</td>
            <td>${aidName(a.type)}</td>
            <td class="num">${fmtNum(a.qty)}</td>
            <td>${fmtDate(a.date)}</td>
            <td>${orgName(a.org)}</td>
            <td>${badge(a.status === "delivered" ? t("aid.statusDelivered") : a.status === "pending" ? t("aid.statusPending") : t("aid.statusCancelled"), a.status === "delivered" ? "success" : a.status === "pending" ? "warn" : "danger", true)}</td>
          </tr>`
        )
        .join("")}</tbody>
    </table></div>`,
  });
}

function priorityPanel(h) {
  return `<div class="u-grid u-lg-grid-2" style="gap:16px">
    ${card({
      title: t("prio.factorBreakdown"),
      sub: t("prio.factorHint"),
      iconName: "gauge",
      body: `<div class="factor-list">
        ${h.priority.factors
          .map(
            (f) => `<div class="factor">
              <div class="factor__head">
                <span class="factor__name">${f.ar} <span class="factor__weight">${f.weight}%</span></span>
                <span class="factor__contrib">${f.contribution}</span>
              </div>
              ${progressBar((f.contribution / f.weight) * 100)}
              <span class="factor__detail">${Math.round(f.normalized * 100)}% ${t("prio.computed")}</span>
            </div>`
          )
          .join("")}
      </div>`,
      footer: `<span class="u-xs u-muted">${t("prio.weightsVersion")}: v${h.priority.weightsVersion ?? "—"}</span><a class="btn btn--ghost btn--sm" href="/priority/${h.id}" data-link>${t("common.details")}</a>`,
    })}
    ${card({
      title: t("prio.detailTitle"),
      iconName: "scale",
      body: `<div class="u-col" style="gap:14px">
        <div class="u-row u-row--between"><span class="u-sm u-soft">${t("prio.computed")}</span><strong class="num">${h.priority.total}</strong></div>
        <div class="u-row u-row--between"><span class="u-sm u-soft">${t("prio.effective")}</span><strong class="num">${h.score}</strong></div>
        <div class="u-divider" style="margin:4px 0"></div>
        <div class="u-row u-row--between"><span class="u-sm u-soft">${t("prio.band")}</span>${badge(BANDS[h.band].ar, h.band === "critical" ? "danger" : h.band === "high" ? "warn" : h.band === "medium" ? "info" : "success")}</div>
        ${h.override ? `<div class="alert alert--warn">${icon("edit")}<div><strong>${h.override.by}</strong><div class="u-xs">${h.override.reason}</div><div class="u-xs u-muted">${fmtDateTime(h.override.at)}</div></div></div>` : ""}
        <div class="alert alert--neutral">${icon("info")}<div>${t("prio.advisoryNote")}</div></div>
      </div>`,
    })}
  </div>`;
}

function historyPanel(h) {
  const items = (HOUSEHOLD_AUDIT[h.id] || []).slice(0, 8);
  return card({
    title: t("profile.historyTab"),
    iconName: "history",
    body: `<div class="timeline">
      ${items
        .map(
          (a) => `<div class="timeline__item">
            <div class="timeline__time">${fmtDateTime(a.at)}</div>
            <div class="timeline__title">${a.actionLabel}</div>
            <div class="timeline__desc">${esc(a.detail)} — ${esc(a.actor)}</div>
          </div>`
        )
        .join("")}
      <div class="timeline__item timeline__item--muted">
        <div class="timeline__time">${fmtDate(h.created)}</div>
        <div class="timeline__title">${t("common.createdAt")}</div>
        <div class="timeline__desc">${t("profile.createdBy")}: ${esc(h.createdBy || "—")}</div>
      </div>
    </div>`,
  });
}

function profileView(ctx) {
  const h = householdById(ctx.params.id);
  if (!h) {
    return `${pageHead({ title: t("profile.title"), breadcrumb: `<a href="/households" data-link>${t("nav.households")}</a> / <span class="num">${ctx.params.id}</span>` })}
      ${card({ body: emptyState({ title: t("profile.notFound"), text: t("profile.notFoundText", { id: ctx.params.id }), iconName: "user", action: `<a class="btn btn--primary" href="/households" data-link>${t("nav.households")}</a>` }) })}`;
  }
  const panels = {
    overview: overviewPanel(h),
    members: membersPanel(h),
    needs: needsPanel(h),
    aid: aidPanel(h),
    priority: priorityPanel(h),
    history: historyPanel(h),
  };

  return `${pageHead({
    title: t("profile.title"),
    breadcrumb: `<a href="/dashboard" data-link>${t("nav.dashboard")}</a> / <a href="/households" data-link>${t("nav.households")}</a> / <span aria-current="page" class="num">${h.id}</span>`,
    actions: `<button class="btn btn--outline" data-print>${icon("print")}${t("common.print")}</button>
      ${canRole(["super_admin", "org_admin", "manager", "reviewer", "field_officer"]) ? `<button class="btn btn--outline" data-reassess>${icon("refresh")}طلب إعادة تقييم</button>` : ""}
      ${canRole(["super_admin", "org_admin"]) ? `<button class="btn btn--danger-ghost" data-erase>${icon("trash")}حذف البيانات بطلب الأسرة</button>` : ""}
      ${canRole(["super_admin", "org_admin", "reviewer", "field_officer"]) ? `<button class="btn btn--primary" data-edit>${icon("edit")}${t("profile.edit")}</button>` : ""}`,
  })}

  <div class="profile-head u-mb-4">
    <span class="avatar avatar--lg">${h.head.slice(0, 1)}</span>
    <div class="profile-head__main">
      <div class="identity__name">${h.head}</div>
      <div class="identity__meta u-mt-1">
        <span class="num">${h.id}</span><span>·</span><span>${regionName(h.region)}</span><span>·</span>
        <span>${t("profile.memberCount", { n: h.size })}</span><span>·</span>
        <span class="num" dir="ltr">${h.phone}</span>
      </div>
      <div class="u-row u-row--wrap u-mt-2" style="gap:6px">
        ${priorityPill(h.score, h.band, { critical: BANDS.critical.ar, high: BANDS.high.ar, medium: BANDS.medium.ar, low: BANDS.low.ar })}
        ${badge(t("hh.statusActive"), "success", true)}
        ${badge(HOUSING[h.housing]?.ar, "neutral")}
        ${h.femaleHeaded ? badge(t("reg.femaleHeaded"), "gold") : ""}
      </div>
    </div>
    <div class="profile-head__aside">
      <div class="kv-strip__item"><span class="kv-strip__label">${t("hh.colLastAid")}</span><span class="kv-strip__value">${fmtDate(h.lastAid)}</span></div>
      <div class="kv-strip__item"><span class="kv-strip__label">${t("profile.daysSince")}</span><span class="kv-strip__value num">${h.priority.days}</span></div>
    </div>
  </div>

  ${profileTabs(h)}
  <div class="u-mt-4" data-tab-panels>${panels.overview}</div>`;
}

function mountProfile(root, ctx) {
  const h = householdById(ctx.params.id);
  if (!h) return;
  const panels = {
    overview: overviewPanel(h),
    members: membersPanel(h),
    needs: needsPanel(h),
    aid: aidPanel(h),
    priority: priorityPanel(h),
    history: historyPanel(h),
  };
  const host = qs("[data-tab-panels]", root);
  qsa("[data-tab]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      qsa("[data-tab]", root).forEach((b) => b.classList.toggle("is-active", b === btn));
      host.innerHTML = panels[btn.getAttribute("data-tab")];
    });
  });
  qs("[data-print]", root)?.addEventListener("click", () => window.print());

  // SRS §10.4 "قابلية الاعتراض": any household can ask, through staff, to be re-assessed.
  qs("[data-reassess]", root)?.addEventListener("click", () =>
    confirmDialog({
      title: "طلب إعادة تقييم",
      text: "يصل الطلب إلى المراجعين، ويُعاد حساب المؤشر بعد تحديث التقييم.",
      requireReason: true,
      reasonLabel: "سبب الطلب",
      placeholder: "مثال: تغيّر وضع السكن بعد النزوح الأخير.",
      onConfirm: async (reason) => {
        try {
          await actions.requestReassessment(h.id, reason);
          toast("أُرسل طلب إعادة التقييم إلى المراجعين.");
        } catch (e) {
          toast(apiMessage(e), "error");
        }
      },
    })
  );

  // NFR-08: delete the household's personal data at its request (irreversible; aid totals stay anonymous).
  qs("[data-erase]", root)?.addEventListener("click", () =>
    confirmDialog({
      title: "حذف بيانات الأسرة نهائيًا",
      text: `ستُحذف البيانات الشخصية لـ ${h.head} (الاسم، الهوية، الهاتف، العنوان، الأفراد) نهائيًا ولا يمكن التراجع. تبقى سجلات المساعدات مجهولة الهوية لصحة الإحصاءات.`,
      tone: "danger",
      confirmLabel: "حذف نهائي",
      requireReason: true,
      reasonLabel: "مرجع طلب الأسرة",
      onConfirm: async (reason) => {
        try {
          await actions.eraseHousehold(h.id, reason);
        } catch (e) {
          toast(apiMessage(e), "error");
          return;
        }
        toast("تم حذف بيانات الأسرة.");
        navigate("/households");
      },
    })
  );
  qs("[data-edit]", root)?.addEventListener("click", () => {
    openModal({
      title: t("profile.edit"),
      sub: `${h.head} · ${h.id}`,
      body: `<div class="form-grid form-grid--2">
        <div class="field"><label class="field__label">${t("reg.phone")}</label><input class="input" value="${/•/.test(h.phone) ? "" : esc(h.phone)}" placeholder="${esc(h.phone)}" dir="ltr" data-e-phone /></div>
        <div class="field"><label class="field__label">${t("reg.size")}</label><input class="input" type="number" min="1" value="${h.size}" data-e-size /></div>
        <div class="field"><label class="field__label">${t("reg.housing")}</label>
          <select class="select" data-e-housing>${Object.entries(HOUSING).map(([k, v]) => `<option value="${k}" ${k === h.housing ? "selected" : ""}>${v.ar}</option>`).join("")}</select>
        </div>
        <div class="field"><label class="field__label">${t("reg.severity")}</label>
          <select class="select" data-e-severity>${Object.entries(SEVERITY).map(([k, v]) => `<option value="${k}" ${k === h.severity ? "selected" : ""}>${v.ar}</option>`).join("")}</select>
        </div>
        <div class="field" style="grid-column:1/-1"><label class="field__label">${t("common.notes")}</label><textarea class="textarea" data-e-reason placeholder="سبب التعديل (يُحفظ في سجل التدقيق)"></textarea></div>
      </div>
      <div class="alert alert--neutral u-mt-4">${icon("history")}<div>${t("reg.savedNote")}</div></div>`,
      footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
        <button class="btn btn--primary" data-save>${t("common.save")}</button>`,
      onMount: (el, close) => {
        el.querySelector("[data-save]").addEventListener("click", async () => {
          const phone = el.querySelector("[data-e-phone]").value.trim();
          const payload = {
            membersCount: Number(el.querySelector("[data-e-size]").value) || h.size,
            housing: HOUSING_OUT[el.querySelector("[data-e-housing]").value],
            severity: SEV_OUT[el.querySelector("[data-e-severity]").value],
            reason: el.querySelector("[data-e-reason]").value.trim() || undefined,
            ...(phone ? { phone } : {}),
          };
          try {
            await actions.updateHousehold(h.id, payload);
          } catch (err) {
            toast(apiMessage(err), "error");
            return;
          }
          close();
          toast(t("common.saved"));
          window.ADL.refresh();
        });
      },
    });
  });
}

/* --------------------------------- Router --------------------------------- */
export function render(ctx) {
  if (ctx.path === "/households/new") return registerView();
  if (ctx.params.id) return profileView(ctx);
  return listView(ctx);
}

export function mount(root, ctx) {
  if (ctx.path === "/households/new") return mountRegister(root);
  if (ctx.params.id) return mountProfile(root, ctx);
  return mountList(root, ctx);
}
