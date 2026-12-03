/* ==========================================================================
   S29 — Access denied · S30 — Not found · S31 — Session expired
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, card } from "../ui.js";

function statePage({ code, iconName, title, text, actions, tone = "var(--c-primary)" }) {
  return `<div class="state-page">
    <div class="state-card">
      ${code ? `<div class="state-code">${code}</div>` : ""}
      <span class="state-icon" style="color:${tone}">${icon(iconName)}</span>
      <h1 class="state-title">${title}</h1>
      <p class="state-text">${text}</p>
      <div class="state-actions">${actions}</div>
      <div class="u-row u-center u-mt-6" style="justify-content:center;gap:8px;opacity:.7">
        <span class="brand__mark" style="width:26px;height:26px;border-radius:7px"><img src="assets/img/logo.png" alt="ADL" /></span>
        <span class="u-xs u-muted">${t("app.name")} · ${t("app.version")}</span>
      </div>
    </div>
  </div>`;
}

export function render403() {
  return statePage({
    code: "403",
    iconName: "lock",
    title: t("state.403Title"),
    text: t("state.403Text"),
    tone: "var(--c-warning)",
    actions: `<a class="btn btn--primary" href="/dashboard" data-link>${icon("home")}${t("state.403Action")}</a>
      <a class="btn btn--outline" href="mailto:support@adl.ps">${icon("mail")}${t("state.403Contact")}</a>`,
  });
}

export function render403Card() {
  return `<div style="padding:24px 0">
    ${card({
      body: `<div class="u-center" style="padding:24px 8px">
        <span class="state-icon" style="color:var(--c-warning)">${icon("lock")}</span>
        <h2 class="state-title">${t("state.403Title")}</h2>
        <p class="state-text">${t("state.403Text")}</p>
        <div class="state-actions">
          <a class="btn btn--primary" href="/dashboard" data-link>${icon("home")}${t("state.403Action")}</a>
          <a class="btn btn--outline" href="mailto:support@adl.ps">${icon("mail")}${t("state.403Contact")}</a>
        </div>
      </div>`,
    })}
  </div>`;
}

export function render404() {
  return statePage({
    code: "404",
    iconName: "map",
    title: t("state.404Title"),
    text: t("state.404Text"),
    actions: `<a class="btn btn--primary" href="/dashboard" data-link>${icon("home")}${t("state.404Action")}</a>
      <button class="btn btn--outline" onclick="history.back()">${icon("arrow-right")}${t("state.404Back")}</button>`,
  });
}

export function renderSession() {
  return statePage({
    code: "",
    iconName: "clock",
    title: t("state.sessionTitle"),
    text: t("state.sessionText"),
    tone: "var(--c-warning)",
    actions: `<a class="btn btn--primary" href="/login" data-link>${icon("log-out")}${t("state.sessionAction")}</a>
      <a class="btn btn--outline" href="/" data-link>${t("nav.home")}</a>`,
  });
}
