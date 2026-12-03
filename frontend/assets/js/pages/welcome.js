/* ==========================================================================
   S01 — Welcome / Entry screen
   ========================================================================== */
import { t } from "../i18n.js";
import { icon, esc } from "../ui.js";
import { fmtNum } from "../data.js";
import { request } from "../api.js";

// Real totals from GET /public/stats (no login, aggregates only). Kept between visits to this page.
let stats = null;
const stat = (k) => `<span data-stat="${k}">${stats ? fmtNum(stats[k]) : "—"}</span>`;

export function render() {
  const features = [
    { icon: "layers", title: t("welcome.f1Title"), text: t("welcome.f1Text") },
    { icon: "scale", title: t("welcome.f2Title"), text: t("welcome.f2Text") },
    { icon: "map", title: t("welcome.f3Title"), text: t("welcome.f3Text") },
    { icon: "copy", title: t("welcome.f4Title"), text: t("welcome.f4Text") },
    { icon: "truck", title: t("welcome.f5Title"), text: t("welcome.f5Text") },
    { icon: "shield", title: t("welcome.f6Title"), text: t("welcome.f6Text") },
  ];

  const steps = [
    { kicker: t("welcome.step1Kicker"), title: t("welcome.step1Title"), text: t("welcome.step1Text") },
    { kicker: t("welcome.step2Kicker"), title: t("welcome.step2Title"), text: t("welcome.step2Text") },
    { kicker: t("welcome.step3Kicker"), title: t("welcome.step3Title"), text: t("welcome.step3Text") },
  ];

  const ethics = [t("welcome.ethics1"), t("welcome.ethics2"), t("welcome.ethics3"), t("welcome.ethics4")];

  return `<div class="public">
    <header class="public-nav">
      <a href="/" class="u-row" style="gap:10px" aria-label="${esc(t("app.name"))}">
        <span class="brand__mark" style="width:38px;height:38px"><img src="assets/img/logo.png" alt="ADL" /></span>
        <span class="brand__text">
          <span class="brand__name" style="font-size:17px">${t("app.name")}</span>
          <span class="brand__sub">${t("app.tagline")}</span>
        </span>
      </a>
      <nav class="public-nav__links" aria-label="primary">
        <a href="#platform">${t("welcome.nav.platform")}</a>
        <a href="#how">${t("welcome.nav.how")}</a>
        <a href="#impact">${t("welcome.nav.impact")}</a>
        <a href="#contact">${t("welcome.nav.contact")}</a>
      </nav>
      <div class="public-nav__actions">
        <button class="btn btn--ghost btn--sm" data-lang>${icon("languages")}${t("topbar.lang")}</button>
        <a class="btn btn--primary" href="/login" data-link>${t("welcome.ctaPrimary")}</a>
      </div>
    </header>

    <section class="hero">
      <div class="hero__inner">
        <div>
          <span class="eyebrow"><span class="eyebrow__dot"></span>${t("welcome.eyebrow")}</span>
          <h1>${t("welcome.title1")} <em>${t("welcome.titleAccent")}</em>${t("welcome.title2") ? ` ${t("welcome.title2")}` : ""}</h1>
          <p class="hero__lead">${t("welcome.lead")}</p>
          <div class="hero__cta">
            <a class="btn btn--primary btn--lg" href="/login" data-link>${t("welcome.ctaPrimary")}${icon("arrow-left")}</a>
            <a class="btn btn--outline btn--lg" href="#platform">${t("welcome.ctaSecondary")}</a>
          </div>
          <p class="hero__note">${icon("lock")}${t("welcome.note")}</p>
        </div>

        <div class="hero__visual">
          <div class="hero__rings" aria-hidden="true">
            <span class="hero__ring hero__ring--2"></span>
            <span class="hero__ring hero__ring--1"></span>
            <span class="hero__ring hero__ring--3"></span>
          </div>
          <div class="float-chip float-chip--a" style="color:#9c1f1f">${icon("alert-circle")}${t("welcome.float1")}</div>
          <div class="float-chip float-chip--b" style="color:#96590a">${icon("map-pin")}${t("welcome.float2")}</div>
          <div class="hero__card">
            <div class="hero__logo"><img src="assets/img/logo.png" alt="شعار عَد ل" /></div>
            <div class="u-center">
              <div style="font-weight:700;font-size:18px;color:var(--c-primary-ink)">${t("app.name")}</div>
              <div class="u-xs u-muted u-mt-1">${t("app.tagline")}</div>
            </div>
            <div class="hero__mini">
              <div class="hero__mini-item">
                <div class="hero__mini-value num">${stat("households")}</div>
                <div class="hero__mini-label">${t("welcome.mini1")}</div>
              </div>
              <div class="hero__mini-item">
                <div class="hero__mini-value num">${stat("organizations")}</div>
                <div class="hero__mini-label">${t("welcome.mini2")}</div>
              </div>
              <div class="hero__mini-item">
                <div class="hero__mini-value num">${stat("regions")}</div>
                <div class="hero__mini-label">${t("welcome.mini3")}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="platform">
      <div class="section__inner">
        <div class="section__head">
          <p class="section__eyebrow">${t("welcome.sectionPlatformEyebrow")}</p>
          <h2 class="section__title">${t("welcome.sectionPlatformTitle")}</h2>
          <p class="section__lead">${t("welcome.sectionPlatformLead")}</p>
        </div>
        <div class="feature-grid">
          ${features
            .map(
              (f) => `<article class="feature">
                <span class="feature__icon">${icon(f.icon)}</span>
                <h3 class="feature__title">${f.title}</h3>
                <p class="feature__text">${f.text}</p>
              </article>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <section class="section" id="how" style="padding-top:0">
      <div class="section__inner">
        <div class="section__head">
          <p class="section__eyebrow">${t("welcome.sectionHowEyebrow")}</p>
          <h2 class="section__title">${t("welcome.sectionHowTitle")}</h2>
          <p class="section__lead">${t("welcome.sectionHowLead")}</p>
        </div>
        <div class="steps">
          ${steps
            .map(
              (s, i) => `<article class="step-card">
                <span class="step-card__num">${i + 1}</span>
                <p class="step-card__kicker">${s.kicker}</p>
                <h3 class="step-card__title">${s.title}</h3>
                <p class="step-card__text">${s.text}</p>
              </article>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <section class="section" id="impact" style="padding-top:0">
      <div class="section__inner">
        <div class="stats-band">
          <div><div class="stat-band__value num">${stat("organizations")}</div><div class="stat-band__label">${t("welcome.statOrgs")}</div></div>
          <div><div class="stat-band__value num">${stat("regions")}</div><div class="stat-band__label">${t("welcome.statRegions")}</div></div>
          <div><div class="stat-band__value num">${stat("households")}</div><div class="stat-band__label">${t("welcome.statHouseholds")}</div></div>
          <div><div class="stat-band__value num">6</div><div class="stat-band__label">${t("welcome.statRoles")}</div></div>
        </div>

        <div class="card u-mt-6">
          <div class="card__body">
            <div class="u-row" style="gap:12px;margin-bottom:16px">
              <span class="kpi__icon kpi__icon--gold">${icon("shield")}</span>
              <h3 style="font-size:var(--fs-md);font-weight:700">${t("welcome.ethicsTitle")}</h3>
            </div>
            <ul class="u-grid u-md-grid-2" style="gap:12px">
              ${ethics
                .map(
                  (e) => `<li class="u-row" style="gap:8px;align-items:flex-start;font-size:var(--fs-sm);color:var(--c-text-soft)">
                    <span style="color:var(--c-success);flex:0 0 auto;margin-top:2px">${icon("check-circle")}</span><span>${e}</span>
                  </li>`
                )
                .join("")}
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="section__inner">
        <div class="cta-band">
          <div>
            <h2>${t("welcome.ctaTitle")}</h2>
            <p>${t("welcome.ctaText")}</p>
          </div>
          <a class="btn btn--gold btn--lg" href="/login" data-link>${t("welcome.ctaButton")}${icon("arrow-left")}</a>
        </div>
      </div>
    </section>

    <footer class="public-foot" id="contact">
      <div class="section__inner" style="padding:0">
        <div class="u-grid u-md-grid-3" style="gap:32px">
          <div>
            <div class="u-row" style="gap:10px;margin-bottom:12px">
              <span class="brand__mark" style="width:36px;height:36px"><img src="assets/img/logo.png" alt="ADL" /></span>
              <div>
                <div style="color:#fff;font-weight:700">${t("app.name")}</div>
                <div class="u-xs" style="color:#8fa9ac">${t("app.tagline")}</div>
              </div>
            </div>
            <p class="u-sm" style="color:#9fb6b8;max-width:38ch;line-height:1.8">${t("welcome.footerNote")}</p>
          </div>
          <div>
            <p style="color:#fff;font-weight:600;margin-bottom:10px">${t("welcome.footerLinks")}</p>
            <ul class="u-col" style="gap:6px;font-size:var(--fs-sm)">
              <li><a href="/login" data-link>${t("welcome.ctaPrimary")}</a></li>
              <li><a href="/access-request" data-link>${t("login.requestAccess")}</a></li>
              <li><a href="/forgot-password" data-link>${t("login.forgot")}</a></li>
            </ul>
          </div>
          <div>
            <p style="color:#fff;font-weight:600;margin-bottom:10px">${t("welcome.footerContact")}</p>
            <ul class="u-col" style="gap:6px;font-size:var(--fs-sm)">
              <li><a href="mailto:support@adl.ps">support@adl.ps</a></li>
              <li><span dir="ltr">+970 8 282 0000</span></li>
              <li>${t("app.demo")} · ${t("app.version")}</li>
            </ul>
          </div>
        </div>
        <div style="border-top:1px solid rgba(255,255,255,.12);margin-top:28px;padding-top:16px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12px;color:#8fa9ac">
          <span>${t("app.footer")}</span>
          <span>${t("app.demoNote")}</span>
        </div>
      </div>
    </footer>
  </div>`;
}

export function mount(root) {
  request("GET", "/public/stats", undefined, { auth: false }).then(({ data }) => {
    stats = data;
    root.querySelectorAll("[data-stat]").forEach((el) => (el.textContent = fmtNum(data[el.dataset.stat])));
  }).catch(() => {});   // the page stays usable with "—" if the API is down
  root.querySelector("[data-lang]")?.addEventListener("click", () => {
    import("../i18n.js").then(({ toggleLang }) => toggleLang());
  });
}
