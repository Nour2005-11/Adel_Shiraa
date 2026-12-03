/* ==========================================================================
   S02–S06 — Authentication screens
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc, toast, qs, qsa } from "../ui.js";
import { DEMO_ACCOUNTS, ROLES, DEMO_PASSWORD } from "../data.js";
import { login } from "../store.js";
import { api } from "../api.js";
import { navigate } from "../router.js";

function aside() {
  return `<aside class="auth__aside">
    <div class="u-row" style="gap:10px;position:relative;z-index:2">
      <span class="auth-logo-chip"><img src="assets/img/logo.png" alt="ADL" /></span>
      <div>
        <div style="font-weight:700;color:#fff;font-size:16px">${t("app.name")}</div>
        <div style="font-size:11px;color:#b9cfd1;letter-spacing:.04em">${t("app.tagline")}</div>
      </div>
    </div>

    <div class="auth-quote">
      <div class="auth-quote__mark" aria-hidden="true">”</div>
      <p>${t("login.asideQuote")}</p>
      <footer>${t("login.asideFoot")}</footer>
      <div class="auth-aside__list">
        <div class="auth-aside__item">${icon("check-circle")}<span>${t("login.aside1")}</span></div>
        <div class="auth-aside__item">${icon("check-circle")}<span>${t("login.aside2")}</span></div>
        <div class="auth-aside__item">${icon("check-circle")}<span>${t("login.aside3")}</span></div>
      </div>
    </div>

    <div style="position:relative;z-index:2;font-size:12px;color:#9fb6b8">
      ${t("app.version")} · ${t("app.demoNote")}
    </div>
  </aside>`;
}

function frame(content, { back = true } = {}) {
  return `<div class="auth">
    ${aside()}
    <div class="auth__main">
      <div class="auth__top">
        ${back ? `<a class="btn btn--ghost btn--sm" href="/" data-link>${icon("arrow-right")}${t("nav.home")}</a>` : ""}
        <div style="margin-inline-start:auto" class="u-row">
          <button class="btn btn--ghost btn--sm" data-lang>${icon("languages")}${t("topbar.lang")}</button>
        </div>
      </div>
      <div class="auth__card">${content}</div>
      <div class="u-center u-xs u-muted" style="margin-top:28px">
        ${t("app.demo")} · ${t("app.demoNote")}
      </div>
    </div>
  </div>`;
}

const logoBadge = `<span class="brand__mark" style="width:44px;height:44px;border-radius:12px"><img src="assets/img/logo.png" alt="ADL" /></span>`;

/* ---------------------------------- Login -------------------------------- */
function loginView() {
  const demoRoles = ["field_officer", "reviewer", "org_admin", "distribution_officer", "super_admin", "viewer"];
  const chips = demoRoles
    .map((r) => {
      const user = DEMO_ACCOUNTS.find((u) => u.role === r && u.status === "active");
      return `<button type="button" class="chip" data-demo="${user?.email || ""}">${t(`role.${r}`)}</button>`;
    })
    .join("");

  return `<div>
    <div class="u-row" style="gap:10px;margin-bottom:20px">
      ${logoBadge}
      <div>
        <div style="font-weight:700;color:var(--c-primary);font-size:15px">${t("app.name")}</div>
        <div class="u-xs u-muted">${t("login.badge")}</div>
      </div>
    </div>
    <h1 style="font-size:var(--fs-2xl)">${t("login.title")}</h1>
    <p class="u-soft u-mt-2" style="font-size:var(--fs-sm)">${t("login.sub")}</p>

    <form class="u-col u-mt-5" style="gap:16px" data-login-form novalidate>
      <div class="alert alert--danger u-hide" data-login-error role="alert">
        ${icon("alert-circle")}<div><div class="alert__title">${t("login.errCredentials")}</div></div>
      </div>

      <div class="field">
        <label class="field__label" for="email">${t("login.email")} <span class="req">*</span></label>
        <div class="input-group">
          <span class="input-group__icon">${icon("mail")}</span>
          <input class="input" id="email" name="email" type="email" dir="ltr" autocomplete="username"
            placeholder="${t("login.emailPlaceholder")}" required />
        </div>
        <span class="field__error u-hide" data-error="email">${icon("alert-circle")}${t("common.invalidEmail")}</span>
      </div>

      <div class="field">
        <label class="field__label" for="password">${t("login.password")} <span class="req">*</span></label>
        <div class="input-group">
          <span class="input-group__icon">${icon("lock")}</span>
          <input class="input" id="password" name="password" type="password" autocomplete="current-password"
            placeholder="${t("login.passwordPlaceholder")}" required style="padding-inline-end:44px" />
          <button type="button" class="input-group__btn" data-toggle-pw aria-label="${t("login.show")}">${icon("eye")}</button>
        </div>
        <span class="field__error u-hide" data-error="password">${icon("alert-circle")}${t("login.errRequired")}</span>
      </div>

      <div class="u-row u-row--between" style="flex-wrap:wrap;gap:8px">
        <label class="check"><input type="checkbox" name="remember" /> ${t("login.remember")}</label>
        <a href="/forgot-password" data-link class="u-sm" style="font-weight:600">${t("login.forgot")}</a>
      </div>

      <button class="btn btn--primary btn--lg btn--block" type="submit" data-submit>
        <span data-submit-label>${t("login.submit")}</span>
      </button>
    </form>

    <div class="u-divider" style="margin:22px 0"></div>

    <div>
      <div class="u-row u-row--between">
        <p class="u-sm u-bold">${t("login.demoTitle")}</p>
        <span class="badge badge--gold">${t("app.demo")}</span>
      </div>
      <p class="u-xs u-muted u-mt-1">${t("login.demoHint")}</p>
      <div class="u-row u-row--wrap u-mt-2" style="gap:6px">${chips}</div>
    </div>

    <p class="u-sm u-muted u-center u-mt-5">
      ${t("login.noAccount")} <a href="/access-request" data-link style="font-weight:600">${t("login.requestAccess")}</a>
    </p>
  </div>`;
}

function mountLogin(root) {
  const form = qs("[data-login-form]", root);
  if (!form) return;
  const pw = qs("#password", root);
  const toggle = qs("[data-toggle-pw]", root);

  toggle?.addEventListener("click", () => {
    const show = pw.type === "password";
    pw.type = show ? "text" : "password";
    toggle.innerHTML = icon(show ? "eye-off" : "eye");
    toggle.setAttribute("aria-label", show ? t("login.hide") : t("login.show"));
  });

  qsa("[data-demo]", root).forEach((chip) => {
    chip.addEventListener("click", () => {
      qs("#email", root).value = chip.getAttribute("data-demo");
      pw.value = DEMO_PASSWORD;
      qs("[data-login-error]", root).classList.add("u-hide");
    });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = qs("#email", root).value.trim();
    const password = pw.value;
    const errorBox = qs("[data-login-error]", root);
    const emailErr = qs('[data-error="email"]', root);
    const pwErr = qs('[data-error="password"]', root);
    errorBox.classList.add("u-hide");
    emailErr.classList.add("u-hide");
    pwErr.classList.add("u-hide");

    if (!email || !email.includes("@")) {
      emailErr.classList.remove("u-hide");
      qs("#email", root).setAttribute("aria-invalid", "true");
      return;
    }
    if (!password) {
      pwErr.classList.remove("u-hide");
      return;
    }

    const btn = qs("[data-submit]", root);
    btn.disabled = true;
    qs("[data-submit-label]", root).textContent = t("login.submitting");

    login(email, password).then((result) => {
      if (result.ok) {
        navigate("/dashboard");
      } else {
        btn.disabled = false;
        qs("[data-submit-label]", root).textContent = t("login.submit");
        errorBox.classList.remove("u-hide");
        errorBox.querySelector(".alert__title").textContent =
          result.error === "inactive" ? t("login.errInactive")
          : result.error === "credentials" ? t("login.errCredentials")
          : result.message;   // locked account, rate limit, server unreachable…
      }
    });
  });
}

/* ----------------------------- Access request ---------------------------- */
function accessView() {
  const roles = Object.keys(ROLES).filter((r) => r !== "super_admin");
  return `<div>
    <a href="/login" data-link class="u-row u-xs u-muted" style="gap:6px;margin-bottom:16px">${icon("arrow-right")}${t("access.backLogin")}</a>
    <h1 style="font-size:var(--fs-2xl)">${t("access.title")}</h1>
    <p class="u-soft u-mt-2" style="font-size:var(--fs-sm)">${t("access.sub")}</p>

    <div class="segmented u-mt-4" role="tablist">
      <button class="is-active" data-access-tab="invite" role="tab">${t("access.tabInvite")}</button>
      <button data-access-tab="request" role="tab">${t("access.tabRequest")}</button>
    </div>

    <div data-panel="invite" class="u-mt-4">
      <form class="u-col" style="gap:14px" data-invite-form novalidate>
        <div class="field">
          <label class="field__label" for="inviteEmail">${t("access.inviteEmail")} <span class="req">*</span></label>
          <input class="input" id="inviteEmail" type="email" dir="ltr" placeholder="name@organization.ps" required />
        </div>
        <div class="field">
          <label class="field__label" for="inviteCode">${t("access.inviteCode")} <span class="req">*</span></label>
          <input class="input" id="inviteCode" dir="ltr" placeholder="ADL-XXXX-XXXX" required />
          <span class="field__hint">${t("access.inviteHint")}</span>
        </div>
        <button class="btn btn--primary btn--lg btn--block" type="submit">${t("access.activate")}</button>
      </form>
      <div class="alert alert--info u-mt-4">${icon("info")}<div>${t("access.notice")}</div></div>
    </div>

    <div data-panel="request" class="u-mt-4 u-hide">
      <form class="u-col" style="gap:14px" data-request-form novalidate>
        <div class="field">
          <label class="field__label" for="fullName">${t("access.fullName")} <span class="req">*</span></label>
          <input class="input" id="fullName" required />
        </div>
        <div class="field">
          <label class="field__label" for="reqEmail">${t("login.email")} <span class="req">*</span></label>
          <input class="input" id="reqEmail" type="email" dir="ltr" required />
        </div>
        <div class="field">
          <label class="field__label" for="orgName">${t("access.orgName")} <span class="req">*</span></label>
          <input class="input" id="orgName" required />
        </div>
        <div class="field">
          <label class="field__label" for="reqRole">${t("access.requestedRole")}</label>
          <select class="select" id="reqRole">
            ${roles.map((r) => `<option value="${r}">${t(`role.${r}`)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="why">${t("access.why")}</label>
          <textarea class="textarea" id="why" placeholder="${t("access.whyPlaceholder")}"></textarea>
        </div>
        <label class="check"><input type="checkbox" required /> ${t("access.privacy")}</label>
        <button class="btn btn--primary btn--lg btn--block" type="submit">${t("access.submitRequest")}</button>
      </form>
      <div class="alert alert--warn u-mt-4">${icon("alert-triangle")}<div>${t("access.notice")}</div></div>
    </div>
  </div>`;
}

function mountAccess(root) {
  qsa("[data-access-tab]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      qsa("[data-access-tab]", root).forEach((b) => b.classList.toggle("is-active", b === btn));
      qsa("[data-panel]", root).forEach((p) => p.classList.toggle("u-hide", p.getAttribute("data-panel") !== btn.getAttribute("data-access-tab")));
    });
  });

  qs("[data-invite-form]", root)?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = qs("#inviteEmail", root).value.trim();
    if (!email || !email.includes("@")) return;
    navigate(`/activate-account?email=${encodeURIComponent(email)}`);
  });

  qs("[data-request-form]", root)?.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    qs(".auth__card", root).innerHTML = `<div class="state-card u-center" style="max-width:100%">
      <span class="state-icon" style="color:var(--c-success)">${icon("check-circle")}</span>
      <h1 class="state-title">${t("access.successTitle")}</h1>
      <p class="state-text">${t("access.successText")}</p>
      <div class="alert alert--neutral u-mt-4" style="text-align:start">${icon("clock")}<div><strong>${t("access.pending")}</strong></div></div>
      <div class="state-actions"><a class="btn btn--outline" href="/login" data-link>${t("access.backLogin")}</a></div>
    </div>`;
    applyLangHooks(root);
  });
}

/* ------------------------------- Activation ------------------------------ */
const PW_RULES = [
  { id: "len", test: (v) => v.length >= 10, label: "activate.req1" },
  { id: "case", test: (v) => /[a-z]/.test(v) && /[A-Z]/.test(v), label: "activate.req2" },
  { id: "num", test: (v) => /\d/.test(v), label: "activate.req3" },
  { id: "sym", test: (v) => /[^\w\s]/.test(v), label: "activate.req4" },
];

/** Sets the password with the e-mailed token (invitation or reset). Returns null or an error message. */
async function submitPassword(ctx, password, root) {
  if (!ctx.query.token || !ctx.query.email) return "الرابط غير مكتمل. افتح الرابط الذي وصلك بالبريد كما هو.";
  try {
    await api.post("/auth/set-password", { email: ctx.query.email, token: ctx.query.token, password, password_confirmation: password });
    return null;
  } catch (e) {
    if (e.code === "INVALID_TOKEN") return "expired";
    return Object.values(e.details?.fields || {})[0]?.[0] || e.message;
  }
}

function activateView(ctx) {
  const email = ctx.query.email || "—";
  const expired = ctx.query.expired === "1";
  if (expired) {
    return `<div class="u-center">
      <span class="state-icon" style="color:var(--c-warning)">${icon("clock")}</span>
      <h1 class="state-title">${t("access.expiredTitle")}</h1>
      <p class="state-text">${t("access.expiredText")}</p>
      <div class="state-actions"><a class="btn btn--primary" href="/login" data-link>${t("access.backLogin")}</a></div>
    </div>`;
  }
  return `<div>
    <h1 style="font-size:var(--fs-2xl)">${t("activate.title")}</h1>
    <p class="u-soft u-mt-2" style="font-size:var(--fs-sm)">${t("activate.sub")}</p>
    <form class="u-col u-mt-5" style="gap:16px" data-activate-form novalidate>
      <div class="field">
        <label class="field__label" for="actEmail">${t("activate.email")}</label>
        <input class="input" id="actEmail" value="${esc(email)}" dir="ltr" readonly />
      </div>
      <div class="field">
        <label class="field__label" for="newPw">${t("activate.new")} <span class="req">*</span></label>
        <div class="input-group">
          <span class="input-group__icon">${icon("lock")}</span>
          <input class="input" id="newPw" type="password" autocomplete="new-password" required style="padding-inline-end:44px" />
          <button type="button" class="input-group__btn" data-toggle-pw>${icon("eye")}</button>
        </div>
      </div>
      <div class="field">
        <label class="field__label" for="confirmPw">${t("activate.confirm")} <span class="req">*</span></label>
        <input class="input" id="confirmPw" type="password" autocomplete="new-password" required />
        <span class="field__error u-hide" data-mismatch>${icon("alert-circle")}${t("common.mustMatch")}</span>
      </div>
      <div class="card" style="box-shadow:none;background:var(--c-surface-2)">
        <div class="card__body" style="padding:14px 16px">
          <p class="u-sm u-bold u-mb-2">${t("activate.requirements")}</p>
          <ul class="u-col" style="gap:6px">
            ${PW_RULES.map(
              (r) => `<li class="u-row u-sm" data-rule="${r.id}" style="gap:8px;color:var(--c-text-muted)">
                <span data-rule-icon>${icon("dot")}</span><span>${t(r.label)}</span>
              </li>`
            ).join("")}
          </ul>
        </div>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">${t("activate.submit")}</button>
    </form>
  </div>`;
}

function mountActivate(root, ctx) {
  const pw = qs("#newPw", root);
  const confirm = qs("#confirmPw", root);
  if (!pw) return;

  qs("[data-toggle-pw]", root)?.addEventListener("click", (e) => {
    const show = pw.type === "password";
    pw.type = show ? "text" : "password";
    e.currentTarget.innerHTML = icon(show ? "eye-off" : "eye");
  });

  pw.addEventListener("input", () => {
    PW_RULES.forEach((r) => {
      const li = qs(`[data-rule="${r.id}"]`, root);
      const ok = r.test(pw.value);
      li.style.color = ok ? "var(--c-success)" : "var(--c-text-muted)";
      qs("[data-rule-icon]", li).innerHTML = icon(ok ? "check-circle" : "dot");
    });
  });

  qs("[data-activate-form]", root).addEventListener("submit", async (e) => {
    e.preventDefault();
    const mismatch = qs("[data-mismatch]", root);
    mismatch.classList.add("u-hide");
    if (!PW_RULES.every((r) => r.test(pw.value))) {
      toast(t("activate.requirements"), "error");
      pw.focus();
      return;
    }
    if (pw.value !== confirm.value) {
      mismatch.classList.remove("u-hide");
      confirm.focus();
      return;
    }
    const err = await submitPassword(ctx, pw.value, root);
    if (err === "expired") return navigate("/activate-account?expired=1");
    if (err) return toast(err, "error");
    qs(".auth__card", root).innerHTML = `<div class="u-center">
      <span class="state-icon" style="color:var(--c-success)">${icon("check-circle")}</span>
      <h1 class="state-title">${t("activate.successTitle")}</h1>
      <p class="state-text">${t("activate.successText")}</p>
      <div class="state-actions"><a class="btn btn--primary" href="/login" data-link>${t("activate.goLogin")}</a></div>
    </div>`;
    applyLangHooks(root);
  });
}

/* ------------------------------- Forgot / reset -------------------------- */
function forgotView() {
  return `<div>
    <a href="/login" data-link class="u-row u-xs u-muted" style="gap:6px;margin-bottom:16px">${icon("arrow-right")}${t("forgot.back")}</a>
    <h1 style="font-size:var(--fs-2xl)">${t("forgot.title")}</h1>
    <p class="u-soft u-mt-2" style="font-size:var(--fs-sm)">${t("forgot.sub")}</p>
    <form class="u-col u-mt-5" style="gap:16px" data-forgot-form>
      <div class="field">
        <label class="field__label" for="fpEmail">${t("login.email")} <span class="req">*</span></label>
        <div class="input-group">
          <span class="input-group__icon">${icon("mail")}</span>
          <input class="input" id="fpEmail" type="email" dir="ltr" required placeholder="name@organization.ps" />
        </div>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">${t("forgot.submit")}</button>
    </form>
    <div class="alert alert--neutral u-mt-4">${icon("shield")}<div>${t("access.privacy")}</div></div>
  </div>`;
}

function mountForgot(root) {
  qs("[data-forgot-form]", root)?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = qs("#fpEmail", root).value.trim();
    if (!email.includes("@")) {
      qs("#fpEmail", root).setAttribute("aria-invalid", "true");
      return;
    }
    try {
      // Same answer whether or not the address exists (no account discovery).
      await api.post("/auth/forgot-password", { email });
    } catch (err) {
      toast(err.message, "error");
      return;
    }
    qs(".auth__card", root).innerHTML = `<div class="u-center">
      <span class="state-icon" style="color:var(--c-success)">${icon("mail")}</span>
      <h1 class="state-title">${t("forgot.successTitle")}</h1>
      <p class="state-text">${t("forgot.successText")}</p>
      <div class="state-actions">
        <a class="btn btn--primary" href="/login" data-link>${t("forgot.back")}</a>
      </div>
    </div>`;
    applyLangHooks(root);
  });
}

function resetView(ctx) {
  if (ctx.query.expired === "1") {
    return `<div class="u-center">
      <span class="state-icon" style="color:var(--c-warning)">${icon("clock")}</span>
      <h1 class="state-title">${t("reset.expired")}</h1>
      <div class="state-actions"><a class="btn btn--primary" href="/forgot-password" data-link>${t("forgot.submit")}</a></div>
    </div>`;
  }
  return `<div>
    <h1 style="font-size:var(--fs-2xl)">${t("reset.title")}</h1>
    <p class="u-soft u-mt-2" style="font-size:var(--fs-sm)">${t("reset.sub")}</p>
    <form class="u-col u-mt-5" style="gap:16px" data-reset-form novalidate>
      <div class="field">
        <label class="field__label" for="rpNew">${t("activate.new")} <span class="req">*</span></label>
        <div class="input-group">
          <span class="input-group__icon">${icon("lock")}</span>
          <input class="input" id="rpNew" type="password" required style="padding-inline-end:44px" />
          <button type="button" class="input-group__btn" data-toggle-pw>${icon("eye")}</button>
        </div>
      </div>
      <div class="field">
        <label class="field__label" for="rpConfirm">${t("activate.confirm")} <span class="req">*</span></label>
        <input class="input" id="rpConfirm" type="password" required />
        <span class="field__error u-hide" data-mismatch>${icon("alert-circle")}${t("common.mustMatch")}</span>
      </div>
      <ul class="u-col u-sm" style="gap:6px;color:var(--c-text-muted)">
        ${PW_RULES.map((r) => `<li class="u-row" style="gap:6px">${icon("dot")}<span>${t(r.label)}</span></li>`).join("")}
      </ul>
      <button class="btn btn--primary btn--lg btn--block" type="submit">${t("reset.submit")}</button>
    </form>
  </div>`;
}

function mountReset(root, ctx) {
  const pw = qs("#rpNew", root);
  if (!pw) return;
  qs("[data-toggle-pw]", root)?.addEventListener("click", (e) => {
    const show = pw.type === "password";
    pw.type = show ? "text" : "password";
    e.currentTarget.innerHTML = icon(show ? "eye-off" : "eye");
  });
  qs("[data-reset-form]", root).addEventListener("submit", async (e) => {
    e.preventDefault();
    const confirm = qs("#rpConfirm", root);
    const mismatch = qs("[data-mismatch]", root);
    mismatch.classList.add("u-hide");
    if (!PW_RULES.every((r) => r.test(pw.value))) {
      toast(t("activate.requirements"), "error");
      return;
    }
    if (pw.value !== confirm.value) {
      mismatch.classList.remove("u-hide");
      return;
    }
    const err = await submitPassword(ctx, pw.value, root);
    if (err === "expired") return navigate("/reset-password?expired=1");
    if (err) return toast(err, "error");
    qs(".auth__card", root).innerHTML = `<div class="u-center">
      <span class="state-icon" style="color:var(--c-success)">${icon("check-circle")}</span>
      <h1 class="state-title">${t("reset.successTitle")}</h1>
      <p class="state-text">${t("reset.successText")}</p>
      <div class="state-actions"><a class="btn btn--primary" href="/login" data-link>${t("activate.goLogin")}</a></div>
    </div>`;
    applyLangHooks(root);
  });
}

/* --------------------------------- Exports -------------------------------- */
function applyLangHooks(root) {
  qs("[data-lang]", root)?.addEventListener("click", () => {
    import("../i18n.js").then(({ toggleLang }) => toggleLang());
  });
}

export function render(ctx) {
  const path = ctx.path;
  if (path === "/access-request") return frame(accessView(), { back: true });
  if (path === "/activate-account") return frame(activateView(ctx), { back: false });
  if (path === "/forgot-password") return frame(forgotView(), { back: false });
  if (path === "/reset-password") return frame(resetView(ctx), { back: false });
  return frame(loginView(), { back: true });
}

export function mount(root, ctx) {
  applyLangHooks(root);
  const path = ctx.path;
  if (path === "/login") mountLogin(root);
  else if (path === "/access-request") mountAccess(root);
  else if (path === "/activate-account") mountActivate(root, ctx);
  else if (path === "/forgot-password") mountForgot(root);
  else if (path === "/reset-password") mountReset(root, ctx);
}
