/* ==========================================================================
   ADL — UI kit: icons, DOM helpers, modals, toasts, charts
   ========================================================================== */
import { t } from "./i18n.js";

/* ---------------------------------- Icons -------------------------------- */
const P = {
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  "user-plus": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h4"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M14 9h4l4 4v4a1 1 0 0 1-1 1h-2"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  copy: '<rect width="13" height="13" x="9" y="9" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15"/><path d="M15 6v15"/>',
  bell: '<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  building: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  "map-pin": '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  "check-circle": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  "x-circle": '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  "alert-triangle": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  "alert-circle": '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  filter: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  "eye-off": '<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m2 2 20 20"/>',
  edit: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 15.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  "arrow-left": '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  "arrow-up": '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  "arrow-down": '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  "arrow-up-right": '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-up": '<path d="m18 15-6-6-6 6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-first": '<path d="m17 18-6-6 6-6"/><path d="M7 6v12"/>',
  "chevron-last": '<path d="m7 18 6-6-6-6"/><path d="M17 6v12"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  phone: '<path d="M13.83 19A15.9 15.9 0 0 1 2 7.17 2 2 0 0 1 3.17 5h3.09a1 1 0 0 1 1 .83c.08.68.24 1.35.47 2a1 1 0 0 1-.23 1.05L6.09 10.9a16 16 0 0 0 6 6l2.02-1.41a1 1 0 0 1 1.05-.23c.65.23 1.32.39 2 .47a1 1 0 0 1 .83 1v3.09A2 2 0 0 1 13.83 19"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  "log-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  "external-link": '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  "file-text": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  print: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect width="12" height="8" x="6" y="14" rx="1"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.7 4.4a2 2 0 0 0 2 0L20.7 7"/><path d="m7.5 4.27 9 5.15"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  sparkles: '<path d="M9.94 14.06 12 21l2.06-6.94L21 12l-6.94-2.06L12 3 9.94 9.94 3 12z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  dot: '<circle cx="12" cy="12" r="4"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  "file-check": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
  wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
  wifi_off: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="m2 2 20 20"/>',
};

export function icon(name, cls = "") {
  const path = P[name] || P.dot;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

/* ------------------------------- DOM helpers ----------------------------- */
export function h(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

export function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ------------------------------- Components ------------------------------ */
export function badge(text, tone = "neutral", dot = false) {
  return `<span class="badge badge--${tone}">${dot ? '<span class="badge__dot"></span>' : ""}${esc(text)}</span>`;
}

const BAND_TONE = { critical: "danger", high: "warn", medium: "info", low: "success" };

export function priorityPill(score, band, labels = {}) {
  const tone = BAND_TONE[band] || "neutral";
  const color = { critical: "#C62828", high: "#ED8C00", medium: "#0369a1", low: "#2E7D32" }[band];
  const bg = { critical: "#fdecec", high: "#fff4e2", medium: "#e8f2fa", low: "#e9f5ea" }[band];
  const label = labels[band] || band;
  return `<span class="priority-pill" style="color:${color};background:${bg};border-color:${color}33">
    <span class="priority-pill__score">${score}</span>
    <span aria-hidden="true">·</span>
    <span>${esc(label)}</span>
  </span>`;
}

export function kpi({ label, value, iconName, tone = "", meta = "", delta = null }) {
  const deltaHtml =
    delta === null
      ? ""
      : `<span class="kpi__delta kpi__delta--${delta >= 0 ? "up" : "down"}">${icon(delta >= 0 ? "arrow-up" : "arrow-down")}${Math.abs(delta)}%</span>`;
  return `<article class="kpi">
    <div class="kpi__top">
      <span class="kpi__label">${esc(label)}</span>
      <span class="kpi__icon ${tone ? `kpi__icon--${tone}` : ""}">${icon(iconName)}</span>
    </div>
    <div class="kpi__value num">${value}</div>
    <div class="kpi__meta">${deltaHtml}${meta ? `<span>${esc(meta)}</span>` : ""}</div>
  </article>`;
}

export function card({ title, sub, headActions = "", body, footer = "", flush = false, iconName = "" }) {
  return `<section class="card">
    ${title || headActions ? `<header class="card__head">
      <div>
        <h2 class="card__title">${iconName ? icon(iconName) : ""}${esc(title || "")}</h2>
        ${sub ? `<p class="card__sub">${esc(sub)}</p>` : ""}
      </div>
      ${headActions ? `<div class="u-row">${headActions}</div>` : ""}
    </header>` : ""}
    <div class="card__body ${flush ? "card__body--flush" : ""}">${body}</div>
    ${footer ? `<footer class="card__foot">${footer}</footer>` : ""}
  </section>`;
}

export function pageHead({ title, desc = "", actions = "", breadcrumb = "" }) {
  return `<div class="page-head">
    <div>
      ${breadcrumb ? `<nav class="breadcrumb" aria-label="breadcrumb">${breadcrumb}</nav>` : ""}
      <h1 class="page-head__title">${esc(title)}</h1>
      ${desc ? `<p class="page-head__desc">${desc}</p>` : ""}
    </div>
    ${actions ? `<div class="page-head__actions">${actions}</div>` : ""}
  </div>`;
}

export function emptyState({ title, text = "", iconName = "file-text", action = "" }) {
  return `<div class="empty">
    <span class="empty__icon">${icon(iconName)}</span>
    <p class="empty__title">${esc(title)}</p>
    ${text ? `<p class="empty__text">${esc(text)}</p>` : ""}
    ${action ? `<div class="u-mt-3">${action}</div>` : ""}
  </div>`;
}

export function pagination({ page = 1, pages = 1, total = 0, shown = 0, label = "" }) {
  const nums = [];
  for (let i = 1; i <= pages; i++) nums.push(i);
  return `<div class="pagination">
    <span class="pagination__info">${esc(label || `${shown} / ${total}`)}</span>
    <button class="pagination__btn" data-page="prev" aria-label="${t("common.previous")}" ${page === 1 ? "disabled" : ""}>${icon("chevron-right")}</button>
    ${nums.map((n) => `<button class="pagination__btn ${n === page ? "is-active" : ""}" data-page="${n}">${n}</button>`).join("")}
    <button class="pagination__btn" data-page="next" aria-label="${t("common.next")}" ${page === pages ? "disabled" : ""}>${icon("chevron-left")}</button>
  </div>`;
}

/* --------------------------------- Modal --------------------------------- */
let openModals = 0;

export function openModal({ title, sub = "", body, footer = "", wide = false, narrow = false, onMount }) {
  const scrim = h(`<div class="modal-scrim" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal ${wide ? "modal--wide" : ""} ${narrow ? "modal--narrow" : ""}">
      <header class="modal__head">
        <div class="u-grow">
          <h2 class="modal__title">${esc(title)}</h2>
          ${sub ? `<p class="modal__sub">${esc(sub)}</p>` : ""}
        </div>
        <button class="icon-btn" data-close aria-label="${t("common.close")}">${icon("x")}</button>
      </header>
      <div class="modal__body">${body}</div>
      ${footer ? `<footer class="modal__foot">${footer}</footer>` : ""}
    </div>
  </div>`);

  const close = () => {
    scrim.remove();
    openModals = Math.max(0, openModals - 1);
    if (!openModals) document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);
  scrim.addEventListener("click", (e) => {
    if (e.target === scrim || e.target.closest("[data-close]")) close();
  });
  document.body.appendChild(scrim);
  openModals += 1;
  document.body.style.overflow = "hidden";
  if (onMount) onMount(scrim, close);
  const focusable = scrim.querySelector("input, select, textarea, button:not([data-close])");
  if (focusable) setTimeout(() => focusable.focus(), 60);
  return { el: scrim, close };
}

export function confirmDialog({ title, text, confirmLabel = t("common.confirm"), tone = "primary", requireReason = false, reasonLabel = t("common.reason"), placeholder = "", onConfirm }) {
  const id = `reason-${Date.now()}`;
  const body = `<p class="u-soft" style="line-height:1.8">${esc(text)}</p>
    ${
      requireReason
        ? `<div class="field u-mt-4">
            <label class="field__label" for="${id}">${esc(reasonLabel)} <span class="req">*</span></label>
            <textarea class="textarea" id="${id}" placeholder="${esc(placeholder)}" data-reason></textarea>
            <span class="field__error u-hide" data-reason-error>${icon("alert-circle")}${esc(t("common.reasonRequired"))}</span>
          </div>`
        : ""
    }`;

  const modal = openModal({
    title,
    body,
    narrow: true,
    footer: `<button class="btn btn--ghost" data-close>${t("common.cancel")}</button>
      <button class="btn ${tone === "danger" ? "btn--danger" : "btn--primary"}" data-confirm>${esc(confirmLabel)}</button>`,
    onMount: (el, close) => {
      el.querySelector("[data-confirm]").addEventListener("click", () => {
        const reasonEl = el.querySelector("[data-reason]");
        if (requireReason && reasonEl && reasonEl.value.trim().length < 8) {
          el.querySelector("[data-reason-error]").classList.remove("u-hide");
          reasonEl.focus();
          return;
        }
        onConfirm(reasonEl ? reasonEl.value.trim() : null);
        close();
      });
    },
  });
  return modal;
}

/* --------------------------------- Toasts -------------------------------- */
export function toast(message, type = "success") {
  let host = qs(".toasts");
  if (!host) {
    host = h('<div class="toasts" role="status" aria-live="polite"></div>');
    document.body.appendChild(host);
  }
  const iconName = type === "error" ? "alert-circle" : type === "info" ? "info" : "check-circle";
  const el = h(`<div class="toast toast--${type}">${icon(iconName)}<span>${esc(message)}</span></div>`);
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    el.style.transition = "all 200ms";
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

/* -------------------------------- CSV export ----------------------------- */
export function exportCsv(filename, headers, rows) {
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* --------------------------------- Charts -------------------------------- */
export function lineChart({ data, height = 240, keys, labels, colors }) {
  const W = 720;
  const H = height;
  const pad = { top: 16, right: 12, bottom: 28, left: 40 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;
  const max = Math.max(...data.flatMap((d) => keys.map((k) => d[k]))) * 1.12;
  const x = (i) => pad.left + (iw * i) / (data.length - 1);
  const y = (v) => pad.top + ih - (v / max) * ih;

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((p) => {
      const yy = pad.top + ih * p;
      const val = Math.round(max * (1 - p));
      return `<line x1="${pad.left}" x2="${W - pad.right}" y1="${yy}" y2="${yy}" stroke="#e2e7e7" stroke-dasharray="${p === 1 ? "0" : "3 4"}"/>
        <text x="${pad.left - 8}" y="${yy + 3}" text-anchor="end" font-size="10" fill="#7a8f92">${val >= 1000 ? Math.round(val / 1000) + "k" : val}</text>`;
    })
    .join("");

  const paths = keys.map((k, ki) => {
    const pts = data.map((d, i) => [x(i), y(d[k])]);
    const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const area = `${line} L${pts[pts.length - 1][0]},${pad.top + ih} L${pts[0][0]},${pad.top + ih} Z`;
    return `<path d="${area}" fill="${colors[ki]}" opacity="0.08"/>
      <path d="${line}" fill="none" stroke="${colors[ki]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="#fff" stroke="${colors[ki]}" stroke-width="1.8"><title>${data[i].m}: ${data[i][k]}</title></circle>`).join("")}`;
  });

  const xLabels = data
    .map((d, i) => (i % 2 === 0 || i === data.length - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#7a8f92">${esc(d.m)}</text>` : ""))
    .join("");

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(labels.join(", "))}" preserveAspectRatio="xMidYMid meet">
    ${gridLines}${paths.join("")}${xLabels}
  </svg>`;
}

export function barChart({ data, height = 220, color = "#035966", labelKey = "m", valueKey = "reg" }) {
  const W = 720;
  const H = height;
  const pad = { top: 14, right: 10, bottom: 30, left: 36 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;
  const max = Math.max(...data.map((d) => d[valueKey])) * 1.1;
  const bw = (iw / data.length) * 0.56;
  const step = iw / data.length;
  const bars = data
    .map((d, i) => {
      const bh = (d[valueKey] / max) * ih;
      const xx = pad.left + step * i + (step - bw) / 2;
      const yy = pad.top + ih - bh;
      return `<rect class="chart__bar" x="${xx.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${color}">
        <title>${esc(d[labelKey])}: ${d[valueKey]}</title></rect>
        <text x="${(xx + bw / 2).toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="10" fill="#7a8f92">${esc(d[labelKey])}</text>`;
    })
    .join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" preserveAspectRatio="xMidYMid meet">${bars}</svg>`;
}

export function donut({ data, size = 180, thickness = 22, centerValue = "", centerLabel = "" }) {
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const segs = data
    .map((d) => {
      const len = (d.value / total) * circ;
      const seg = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${d.color}" stroke-width="${thickness}"
        stroke-dasharray="${len - 2} ${circ - len + 2}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${c} ${c})">
        <title>${esc(d.label)}: ${d.value}%</title></circle>`;
      offset += len;
      return seg;
    })
    .join("");
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#f1f3f3" stroke-width="${thickness}"/>
    ${segs}
    ${centerValue ? `<text x="${c}" y="${c + 2}" text-anchor="middle" class="donut__center-value">${esc(centerValue)}</text>` : ""}
    ${centerLabel ? `<text x="${c}" y="${c + 18}" text-anchor="middle" class="donut__center-label">${esc(centerLabel)}</text>` : ""}
  </svg>`;
}

export function scoreDial(score, band) {
  const size = 132;
  const r = 54;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = { critical: "#C62828", high: "#ED8C00", medium: "#0369a1", low: "#2E7D32" }[band];
  return `<div class="score-dial">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${score}/100">
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#eef1f1" stroke-width="10"/>
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"
        stroke-dasharray="${circ * pct} ${circ}" transform="rotate(-90 ${c} ${c})"/>
    </svg>
    <div class="score-dial__value">
      <div class="score-dial__num num">${score}</div>
      <div class="score-dial__of num">/ 100</div>
    </div>
  </div>`;
}

export function progressBar(pct, tone = "") {
  return `<div class="progress ${tone ? `progress--${tone}` : ""}"><div class="progress__bar" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
}

/* -------------------------- Date & time pickers -------------------------- */
/* Native date/time inputs fall back to the browser locale (often en-US), which
   looks out of place in an Arabic-first UI. These helpers render Arabic-friendly
   <option> lists instead. */
export function dateOptions(selected = "", days = 21, startIso = new Date().toISOString().slice(0, 10)) {
  const base = new Date(`${startIso}T00:00:00`);
  const fmt = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long", day: "numeric", month: "long", numberingSystem: "latn",
  });
  const out = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(base.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label = i === 0 ? `اليوم · ${fmt.format(d)}` : i === 1 ? `غدًا · ${fmt.format(d)}` : fmt.format(d);
    out.push(`<option value="${iso}" ${iso === selected ? "selected" : ""}>${label}</option>`);
  }
  return out.join("");
}

export function timeOptions(selected = "", from = 6, to = 20, step = 30) {
  const out = [];
  for (let m = from * 60; m <= to * 60; m += step) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    const v = `${hh}:${mm}`;
    out.push(`<option value="${v}" ${v === selected ? "selected" : ""}>${v}</option>`);
  }
  return out.join("");
}
