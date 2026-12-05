/* ==========================================================================
   ADL — Live data store
   Loads data from the Laravel API, converts it to the shapes the pages already
   use (see data.js), and fills the shared containers in place. Each route asks
   only for the slices it needs; mutations invalidate slices and re-render.
   ========================================================================== */
import { api, getAll, setTokens, ApiError } from "./api.js";
import {
  HOUSEHOLDS, AID_RECORDS, DISTRIBUTIONS, APPOINTMENTS, DUPLICATES, TEMPLATES, MESSAGE_LOG, AUDIT, ORGS, DEMO_USERS,
  REGIONS, AID_TYPES, FACTORS, MONTHLY, KPI, REPORT_ROWS, AID_MIX, MEMBERS, EXTRA_HOUSEHOLDS, HOUSEHOLD_AUDIT,
  SUGGESTED, WEIGHT_VERSIONS, setSession, sessionUser, priorityBand,
} from "./data.js";

/* ------------------------------- Vocabulary ------------------------------- */
export const ROLE_IN = {
  sys_admin: "super_admin", org_admin: "org_admin", manager: "manager", reviewer: "reviewer",
  field: "field_officer", distribution: "distribution_officer", viewer: "viewer",
};
export const ROLE_OUT = Object.fromEntries(Object.entries(ROLE_IN).map(([k, v]) => [v, k]));

// Backend housing follows SRS §10.2 (4 levels); the UI has 6 labels.
const HOUSING_IN = { tent: "camp", displaced_host: "hosted", rented_damaged: "damaged", owned_safe: "owned" };
export const HOUSING_OUT = { camp: "tent", shelter: "tent", hosted: "displaced_host", damaged: "rented_damaged", rented: "rented_damaged", owned: "owned_safe" };
const sevIn = (n) => (n >= 5 ? "critical" : n >= 4 ? "high" : n >= 3 ? "medium" : "low");
export const SEV_OUT = { critical: 5, high: 4, medium: 3, low: 2 };
const incomeIn = (n) => (n == null ? "none" : n <= 0 ? "none" : n < 500 ? "very_low" : n < 1200 ? "low" : "moderate");
export const INCOME_OUT = { none: 0, very_low: 300, low: 800, moderate: 1500 };
const FACTOR_IN = {
  days: "days_since_last_aid", vulnerable: "vulnerable_groups", size: "household_size", housing: "housing_status",
  femaleHead: "female_headed", severity: "need_severity", income: "income",
};
export const FACTOR_OUT = Object.fromEntries(Object.entries(FACTOR_IN).map(([k, v]) => [v, k]));
const DIST_STATUS_IN = { draft: "draft", scheduled: "scheduled", running: "in_progress", done: "completed", cancelled: "cancelled" };
const APPT_STATUS_IN = { scheduled: "pending", attended: "attended", missed: "no_show", waitlisted: "waitlist" };
const MSG_STATUS_IN = { queued: "pending", sent: "delivered", failed: "failed" };
const ORG_COLORS = ["#035966", "#C62828", "#0369a1", "#2E7D32", "#ED8C00", "#7a8f92", "#8e44ad", "#d5b177"];
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

const fill = (arr, items) => arr.splice(0, arr.length, ...items);
const day = (iso) => (iso ? String(iso).slice(0, 10) : null);
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("");

/* --------------------------------- Mapping -------------------------------- */
export function mapHousehold(x) {
  const factors = (x.factors || []).map((f) => {
    const key = FACTOR_IN[f.key] || f.key;
    const def = FACTORS.find((d) => d.key === key);
    return {
      key, weight: f.weight, ar: def?.ar || f.label, en: def?.en || f.label,
      normalized: Number(f.value) || 0, contribution: Math.round((Number(f.contribution) || 0) * 10) / 10, note: f.note, raw: f.raw,
    };
  });
  const total = Math.round(factors.reduce((s, f) => s + f.contribution, 0));
  const daysFactor = (x.factors || []).find((f) => f.key === "days");
  const days = daysFactor ? (daysFactor.raw ?? "—") : x.lastAidDate ? Math.round((Date.now() - new Date(x.lastAidDate)) / 86400000) : "—";
  return {
    id: x.id,
    head: x.headName || "—",
    headEn: "",
    nid: x.nationalId ?? "•••",
    phone: x.phone ?? "—",
    region: x.regionId,
    size: x.membersCount ?? 0,
    vulnerable: (x.children || 0) + (x.elderly || 0) + (x.disabled || 0) + (x.pregnant || 0) + (x.chronic || 0),
    children: x.children, elderly: x.elderly, disabled: x.disabled, pregnant: x.pregnant, chronic: x.chronic,
    housing: HOUSING_IN[x.housing] || "owned",
    severity: sevIn(x.severity ?? 3),
    income: incomeIn(x.income),
    femaleHeaded: !!x.femaleHead,
    fatherOrphaned: !!x.fatherOrphaned,
    lastAid: day(x.lastAidDate),
    status: x.status,
    org: x.orgId,
    created: day(x.createdAt),
    createdBy: x.createdBy || "—",
    address: x.address,
    needs: x.needs || [],
    score: x.priorityScore ?? 0,
    band: x.priorityBand || priorityBand(x.priorityScore ?? 0),
    consent: x.consent ?? true,
    override: x.override ? { score: x.override.score, by: x.override.by, at: x.override.at, reason: x.override.reason, expiresAt: x.override.expiresAt } : null,
    priority: { api: true, total: factors.length ? total : x.priorityScore ?? 0, factors, days, band: x.priorityBand, weightsVersion: x.weightsVersion },
  };
}

function remember(h) {
  if (!HOUSEHOLDS.some((x) => x.id === h.id)) EXTRA_HOUSEHOLDS.set(h.id, h);
  return h;
}

const stubHousehold = (id, head, region, size) =>
  remember({ id, head: head || id, headEn: "", nid: "•••", phone: "—", region, size: size ?? 0, vulnerable: 0, housing: "owned",
    severity: "medium", income: "none", score: 0, band: "low", priority: { api: true, total: 0, factors: [], days: "—" } });

export const mapAid = (a) => {
  if (a.householdId && !HOUSEHOLDS.some((h) => h.id === a.householdId) && !EXTRA_HOUSEHOLDS.has(a.householdId)) {
    stubHousehold(a.householdId, a.householdName, a.regionId);
  }
  return {
    id: a.id, household: a.householdId, type: a.type, qty: a.quantity, date: day(a.date), org: a.orgId,
    program: a.distributionId || "—", status: a.status, site: a.site || "—", cancelReason: a.cancelReason, employee: a.employee,
  };
};

export const mapDistribution = (d) => ({
  id: d.id, name: d.title, aid: d.aidType, org: d.orgId, qty: d.quantity, site: d.location, region: d.regionIds?.[0], regions: d.regionIds || [],
  date: d.date, start: d.startTime, end: d.endTime, capacity: d.capacity, status: DIST_STATUS_IN[d.status] || d.status,
  slots: d.periods?.length || 0, slotMinutes: d.slotMinutes, assigned: d.invited, attended: d.attended, missed: d.missed,
  waitlisted: d.waitlisted, periods: d.periods || [], scheduleApproved: d.scheduleApproved, perHousehold: d.perHousehold,
});

export function mapAppointment(a) {
  if (a.household) stubHouseholdFromPartial(a.household);
  return {
    id: a.id, code: a.code, household: a.household?.id, slot: a.from ? `${a.from} - ${a.to}` : "—",
    status: APPT_STATUS_IN[a.status] || a.status, time: a.attendedAt ? new Date(a.attendedAt).toTimeString().slice(0, 5) : null,
  };
}

function stubHouseholdFromPartial(p) {
  const known = HOUSEHOLDS.find((h) => h.id === p.id);
  if (known) return known;
  return remember({ ...mapHousehold(p), nid: "•••", phone: "—" });
}

const reasonLevel = (w) => (w >= 25 ? "high" : w >= 10 ? "medium" : "low");
export function mapDuplicate(c) {
  if (c.left) remember(mapHousehold(c.left));
  if (c.right) remember(mapHousehold(c.right));
  return {
    id: c.id, a: c.left?.id, b: c.right?.id, score: c.score, status: c.status,
    reasons: (c.reasons || []).map((r) => ({ field: r.label, value: `+${r.weight}`, level: reasonLevel(r.weight) })),
    flaggedAt: c.createdAt, flaggedBy: "محرك المطابقة الآلي",
    decision: c.status === "pending" ? null : { by: c.decidedBy || "—", at: c.decidedAt, type: c.status, note: c.decisionReason || "" },
  };
}

export const mapUser = (u) => ({
  id: u.id, name: u.name, nameEn: "", email: u.email, role: ROLE_IN[u.role] || u.role, backendRole: u.role, org: u.orgId,
  regions: u.role === "sys_admin" ? ["all"] : u.regionIds || [], lastLogin: u.lastLogin,
  status: u.status === "disabled" ? "inactive" : u.status, initials: initials(u.name), phone: u.phone,
});

const mapOrg = (o, i) => ({
  id: o.id, name: o.name, nameEn: o.nameEn || "", type: ["platform", "humanitarian", "un_agency", "local_ngo"].includes(o.type) ? o.type : "humanitarian",
  status: o.status === "suspended" ? "inactive" : o.status || "active", createdAt: o.since, users: o.users ?? 0,
  color: ORG_COLORS[i % ORG_COLORS.length], regions: o.regions || [],
});

const mapRegion = (r) => ({
  id: r.id, name: r.name, nameEn: r.nameEn || "", level: 1, parent: r.parentId || null,
  households: r.households ?? 0, served: r.served ?? 0, target: r.targetCoverage ?? 80, boundary: r.boundary ?? !!r.polygon,
  coverage: r.coverage, criticalUnserved: r.criticalUnserved, lastDistribution: r.lastDistribution, insufficient: !!r.insufficientData,
});

const ACTION_CODES = [
  [/دمج/, "merge"], [/تجاوز/, "override"], [/أوزان/, "update_weights"], [/تأكيد استلام|تسجيل تسليم/, "confirm_receipt"],
  [/إلغاء تسليم/, "cancel_aid"], [/موظف جديد|دعوة/, "invite"], [/تصدير/, "export"], [/تكرار/, "duplicate_flag"],
  [/تسجيل أسرة|إنشاء|إضافة|استيراد/, "create"],
];
function describe(a) {
  if (a.reason) return a.reason;
  const obj = a.after || a.before;
  if (!obj) return "—";
  return Object.entries(obj).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ");
}
export const mapAudit = (a) => ({
  id: a.id, at: a.at, actor: a.actor || "النظام", role: ROLE_IN[a.role] || a.role || "system",
  action: ACTION_CODES.find(([re]) => re.test(a.action))?.[1] || "update", actionLabel: a.action,
  entity: a.entity, entityId: a.entityId || "—", detail: describe(a), before: a.before, after: a.after, reason: a.reason,
});

const mapTemplate = (tpl) => ({ id: tpl.id, name: tpl.name, channel: tpl.channel, active: !!tpl.active, body: tpl.body, updatedAt: day(tpl.updatedAt) });

function mapMessage(m) {
  if (m.householdId && !HOUSEHOLDS.some((h) => h.id === m.householdId)) stubHousehold(m.householdId, m.householdName);
  return { id: m.id, template: m.templateId, recipient: m.householdId, ref: m.distributionId || "—", status: MSG_STATUS_IN[m.status] || m.status, at: m.sentAt, phone: m.phone, body: m.body };
}

/* ---------------------------------- Access --------------------------------- */
const role = () => sessionUser()?.backendRole;
const CAN = {
  households: ["sys_admin", "org_admin", "manager", "reviewer", "field", "distribution"],
  aid: ["sys_admin", "org_admin", "manager", "reviewer", "field", "distribution"],
  distributions: ["sys_admin", "org_admin", "manager", "distribution"],
  duplicates: ["sys_admin", "reviewer"],
  coverage: ["sys_admin", "org_admin", "manager", "reviewer", "field", "viewer"],
  audit: ["sys_admin", "org_admin"],
  users: ["sys_admin", "org_admin"],
  orgs: ["sys_admin"],
  notifications: ["sys_admin", "org_admin", "manager"],
  weights: ["sys_admin", "reviewer", "manager"],
};
export const can = (what) => CAN[what]?.includes(role()) ?? true;

/* ---------------------------------- Slices --------------------------------- */
const loaded = new Set();
let dashboardData = null;

const LOADERS = {
  async lookups() {
    const { data } = await api.get("/lookups");
    fill(AID_TYPES, data.aidTypes.map((a) => ({ id: a.id, name: a.name, nameEn: a.nameEn, unit: a.unit, color: a.color, minIntervalDays: a.minIntervalDays })));
    if (!can("orgs")) fill(ORGS, data.organizations.map((o, i) => mapOrg({ ...o, type: "humanitarian", status: "active" }, i)));
  },
  async orgs() {
    if (!can("orgs")) return LOADERS.lookups();
    const { data } = await api.get("/organizations");
    fill(ORGS, data.map(mapOrg));
  },
  async regions(query = {}) {
    if (can("coverage")) {
      const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
      const { data } = await api.get(`/coverage${qs ? `?${qs}` : ""}`);
      fill(REGIONS, data.map(mapRegion));
    } else {
      const { data } = await api.get("/regions");
      fill(REGIONS, data.map(mapRegion));
    }
    rebuildReportRows();
  },
  async households() {
    if (!can("households")) return fill(HOUSEHOLDS, []);
    const { rows } = await getAll("/households?sort=priority", 500);
    fill(HOUSEHOLDS, rows.map(mapHousehold));
    HOUSEHOLDS.forEach((h) => EXTRA_HOUSEHOLDS.delete(h.id));
  },
  async aid() {
    if (!can("aid")) return fill(AID_RECORDS, []);
    const { rows } = await getAll("/aid-records", 1000);
    fill(AID_RECORDS, rows.map(mapAid));
  },
  async distributions() {
    if (!can("distributions")) return fill(DISTRIBUTIONS, []);
    const { data } = await api.get("/distributions");
    fill(DISTRIBUTIONS, data.map(mapDistribution));
    rebuildReportRows();
  },
  async duplicates() {
    if (!can("duplicates")) return fill(DUPLICATES, []);
    const { rows } = await getAll("/duplicates?status=all", 100);
    fill(DUPLICATES, rows.map(mapDuplicate));
  },
  async dashboard(query = {}) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
    const { data } = await api.get(`/reports/dashboard${qs ? `?${qs}` : ""}`);
    dashboardData = data;
    const today = new Date().toISOString().slice(0, 10);
    Object.assign(KPI, {
      households: data.households ?? 0,
      served: data.served ?? 0,
      pendingDuplicates: data.pendingDuplicates ?? 0,
      gapRegions: (data.gapRegions || []).length,
      newThisMonth: data.monthly?.at(-1)?.registered ?? 0,
      servedRate: data.coverage ?? 0,
      avgScore: HOUSEHOLDS.length ? Math.round(HOUSEHOLDS.reduce((s, h) => s + h.score, 0) / HOUSEHOLDS.length) : 0,
      todayAppointments: DISTRIBUTIONS.filter((d) => d.date === today).reduce((s, d) => s + (d.assigned || 0), 0),
    });
    fill(MONTHLY, (data.monthly || []).map((m) => ({ m: AR_MONTHS[Number(m.month.slice(5, 7)) - 1], reg: m.registered ?? 0, served: m.served ?? 0 })));
    const byType = data.byType || {};
    const total = Object.values(byType).reduce((s, v) => s + (v || 0), 0);
    fill(AID_MIX, Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([type, c]) => ({
      label: AID_TYPES.find((a) => a.id === type)?.name || type,
      value: total ? Math.round((c / total) * 100) : 0,
      color: AID_TYPES.find((a) => a.id === type)?.color || "#c9d6d7",
    })));
  },
  async audit() {
    if (!can("audit")) return fill(AUDIT, []);
    const { rows } = await getAll("/audit-logs", 200);
    fill(AUDIT, rows.map(mapAudit));
  },
  async users() {
    if (!can("users")) return fill(DEMO_USERS, []);
    const { data } = await api.get("/users");
    fill(DEMO_USERS, data.map(mapUser));
  },
  async templates() {
    if (!can("notifications")) return fill(TEMPLATES, []);
    const { data } = await api.get("/notification-templates");
    fill(TEMPLATES, data.map(mapTemplate));
  },
  async messages() {
    if (!can("notifications")) return fill(MESSAGE_LOG, []);
    const { rows } = await getAll("/notifications", 200);
    fill(MESSAGE_LOG, rows.map(mapMessage));
  },
  async weights() {
    if (!can("weights")) return;
    const { data } = await api.get("/admin/priority-weights");
    FACTORS.forEach((f) => (f.weight = data.weights[FACTOR_OUT[f.key]] ?? f.weight));
    fill(WEIGHT_VERSIONS, (data.history || []).map((v) => ({
      version: `v${v.version}`, at: v.createdAt, by: DEMO_USERS.find((u) => u.id === v.createdBy)?.name || v.createdBy || "—",
      active: v.active, total: Object.values(v.weights || {}).reduce((s, x) => s + x, 0),
    })));
  },
};

/* Governance (SRS §10.4): re-assessment requests, fairness report, emergency stop. */
export const GOVERNANCE = { reassessments: [], fairness: null, automation: null };
Object.assign(LOADERS, {
  async reassessments() {
    if (!["sys_admin", "org_admin", "reviewer"].includes(role())) return (GOVERNANCE.reassessments = []);
    GOVERNANCE.reassessments = (await api.get("/reassessments?status=pending")).data;
  },
  async fairness() {
    if (!["sys_admin", "org_admin", "manager", "reviewer"].includes(role())) return (GOVERNANCE.fairness = null);
    const r = await api.get("/reports/fairness");
    GOVERNANCE.fairness = { ...r.data, available: r.meta.available, stored: r.meta.stored };
  },
  async automation() {
    if (role() !== "sys_admin") return (GOVERNANCE.automation = null);
    GOVERNANCE.automation = (await api.get("/admin/automation")).data;
  },
});

/* Route-specific (always fresh) loaders */
async function loadHousehold(id) {
  const { data } = await api.get(`/households/${encodeURIComponent(id)}`);
  const h = mapHousehold(data);
  const i = HOUSEHOLDS.findIndex((x) => x.id === id);
  if (i >= 0) HOUSEHOLDS[i] = h;
  else remember(h);
  MEMBERS[id] = (data.members || []).map((m) => ({
    id: m.id, name: m.name, rel: m.relation || "—", age: m.age ?? "—", gender: m.gender || "male",
    vuln: [m.age != null && m.age < 5 ? "طفل < 5" : null, m.age != null && m.age > 65 ? "مسنّ > 65" : null,
      m.disability ? "إعاقة" : null, m.pregnantOrNursing ? "حامل" : null, m.chronicIllness ? "مرض مزمن" : null].filter(Boolean).join(" + ") || "—",
  }));
  if (role() !== "distribution") {
    try {
      HOUSEHOLD_AUDIT[id] = (await api.get(`/households/${encodeURIComponent(id)}/audit`)).data.map(mapAudit);
    } catch {
      HOUSEHOLD_AUDIT[id] = [];
    }
  }
}

async function loadToday(id) {
  const { data } = await api.get(`/distributions/${encodeURIComponent(id)}/today`);
  fill(APPOINTMENTS, data.map(mapAppointment).filter((a) => a.status !== "waitlist"));
}

async function loadSuggested(id) {
  const { data } = await api.get(`/distributions/${encodeURIComponent(id)}/suggested`);
  fill(SUGGESTED, data.map(mapHousehold));
}

function rebuildReportRows() {
  fill(REPORT_ROWS, REGIONS.map((r) => ({
    region: r.name,
    registered: r.households,
    served: r.served,
    coverage: r.households ? Math.round((r.served / r.households) * 100) : 0,
    programs: DISTRIBUTIONS.filter((d) => d.regions?.includes(r.id)).length,
    lastAid: r.lastDistribution || "—",
  })));
}

/* What each screen needs (slices are cached until invalidated). */
function slicesFor(path) {
  const base = ["lookups"];
  if (path === "/dashboard") return [...base, "distributions", "households", "audit"];   // dashboard data: per period, below
  if (path.startsWith("/households")) return [...base, "regions", "households", "aid"];
  if (path === "/aid") return [...base, "regions", "households", "aid"];
  if (path.startsWith("/distributions")) return [...base, "regions", "distributions", "households"];
  if (path.startsWith("/duplicates")) return [...base, "regions", "duplicates", "households"];
  if (path.startsWith("/priority")) return [...base, "regions", "households", "weights", "reassessments"];
  if (path === "/coverage") return [...base, "distributions", "dashboard"];
  if (path === "/notifications") return [...base, "households", "templates", "messages"];
  if (path === "/reports") return [...base, "distributions", "regions", "dashboard", "fairness"];
  if (path === "/admin/settings") return [...base, "automation"];
  if (path === "/admin/organizations") return [...base, "orgs"];
  if (path === "/admin/users") return [...base, "orgs", "regions", "users"];
  if (path === "/admin/regions") return [...base, "regions"];
  if (path === "/admin/priority-weights") return [...base, "users", "households", "weights"];
  if (path === "/admin/audit-logs") return [...base, "audit"];
  return base;
}

/** Start date for a period key: "30" (default) = last 30 days, "month" = this month, "year" = this year. */
export function periodFrom(range = "30") {
  const now = new Date();
  if (range === "month") return now.toISOString().slice(0, 8) + "01";
  if (range === "year") return `${now.getFullYear()}-01-01`;
  return new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
}

let firstLoad = true;

/** Load everything the route needs. Errors on optional slices are swallowed (empty data). */
export async function ensureFor(path, params = {}, query = {}) {
  if (firstLoad) {
    resetData();
    firstLoad = false;
  }
  const slices = slicesFor(path);
  // Lookups populate shared labels used by the other data mappers, so keep
  // that dependency first. The remaining route slices are independent and
  // can be requested together to avoid serial network round-trips.
  if (slices.includes("lookups") && !loaded.has("lookups")) {
    try {
      await LOADERS.lookups();
      loaded.add("lookups");
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 0)) throw e;
      console.warn('[ADL] slice "lookups" not loaded:', e.message);
      loaded.add("lookups");
    }
  }
  const pending = slices.filter((name) => name !== "lookups" && !loaded.has(name));
  await Promise.all(pending.map(async (name) => {
    try {
      await LOADERS[name]();
      loaded.add(name);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 0)) throw e;
      console.warn(`[ADL] slice "${name}" not loaded:`, e.message);
      loaded.add(name);
    }
  }));
  // Fresh, route-specific data
  if (path === "/dashboard") {
    // KPIs, coverage summary and aid mix for the selected period (30 days / this month / this year).
    await LOADERS.dashboard({ from: periodFrom(query.range) });
    fill(REGIONS, (dashboardData.regions || []).map(mapRegion));
    rebuildReportRows();
    loaded.delete("dashboard");   // other screens reload the default period
    loaded.delete("regions");
  }
  if (path === "/coverage") await LOADERS.regions({ aidType: query.aidType, org: query.org, from: query.from });
  if (params.id && path.startsWith("/households/") && path !== "/households/new") await loadHousehold(params.id);
  if (params.householdId) await loadHousehold(params.householdId);
  if (params.id && path.endsWith("/today")) await loadToday(params.id);
  if (params.id && path.endsWith("/schedule")) await loadSuggested(params.id);
}

/** Mark slices stale (all when omitted); the next ensureFor() reloads them. */
export function invalidate(slices) {
  if (!slices) loaded.clear();
  else slices.forEach((s) => loaded.delete(s));
}

export function resetData() {
  [HOUSEHOLDS, AID_RECORDS, DISTRIBUTIONS, APPOINTMENTS, DUPLICATES, TEMPLATES, MESSAGE_LOG, AUDIT, REPORT_ROWS, AID_MIX, MONTHLY, SUGGESTED, WEIGHT_VERSIONS]
    .forEach((a) => fill(a, []));
  EXTRA_HOUSEHOLDS.clear();
  Object.keys(MEMBERS).forEach((k) => delete MEMBERS[k]);
  Object.keys(HOUSEHOLD_AUDIT).forEach((k) => delete HOUSEHOLD_AUDIT[k]);
  Object.assign(KPI, { households: 0, served: 0, pendingDuplicates: 0, gapRegions: 0, newThisMonth: 0, servedRate: 0, avgScore: 0, todayAppointments: 0 });
  loaded.clear();
  dashboardData = null;
}

export const dashboard = () => dashboardData;

/* ------------------------------- Session ---------------------------------- */
export async function login(email, password) {
  try {
    const { data } = await api.post("/auth/login", { email: String(email).trim(), password });
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken || null });
    const user = mapUser(data.user);
    setSession(user);
    resetData();
    firstLoad = false;
    return { ok: true, user };
  } catch (e) {
    const error = { ACCOUNT_DISABLED: "inactive", ACCOUNT_LOCKED: "locked", INVALID_CREDENTIALS: "credentials", NETWORK: "network" }[e.code] || "other";
    return { ok: false, error, message: e.message };
  }
}

export async function logout() {
  try {
    await api.post("/auth/logout");
  } catch {
    /* token may already be invalid */
  }
  setTokens(null);
  setSession(null);
  resetData();
}

/** Re-read the signed-in user (role / regions may have changed). */
export async function refreshMe() {
  const { data } = await api.get("/auth/me");
  const user = mapUser(data);
  setSession(user);
  return user;
}

/* -------------------------------- Mutations --------------------------------
   Small helpers used by the pages. Each returns the API payload and marks the
   affected slices stale; the caller re-renders with window.ADL.refresh(). */
export const actions = {
  checkDuplicate: (payload) => api.post("/households/check-duplicate", payload).then((r) => r.data),
  createHousehold: async (payload) => {
    const r = await api.post("/households", payload);
    invalidate(["households", "duplicates", "dashboard"]);
    return r.data;
  },
  updateHousehold: async (id, payload) => {
    const r = await api.patch(`/households/${encodeURIComponent(id)}`, payload);
    invalidate(["households", "duplicates"]);
    return r.data;
  },
  recordAid: async (payload) => {
    const r = await api.post("/aid-records", payload);
    invalidate(["aid", "households", "dashboard"]);
    return r.data;
  },
  cancelAid: async (id, reason) => {
    const r = await api.post(`/aid-records/${encodeURIComponent(id)}/cancel`, { reason });
    invalidate(["aid", "households", "dashboard"]);
    return r.data;
  },
  createDistribution: async (payload) => {
    const r = await api.post("/distributions", payload);
    invalidate(["distributions"]);
    return r.data;
  },
  updateDistribution: async (id, payload) => {
    const r = await api.patch(`/distributions/${encodeURIComponent(id)}`, payload);
    invalidate(["distributions"]);
    return r.data;
  },
  schedule: async (id, householdIds) => {
    const r = await api.post(`/distributions/${encodeURIComponent(id)}/schedule`, { householdIds });
    const a = await api.post(`/distributions/${encodeURIComponent(id)}/approve`, { notify: true });
    invalidate(["distributions", "messages"]);
    return { ...r.meta, ...a.meta };
  },
  attend: async (appointmentId) => {
    const r = await api.post(`/appointments/${encodeURIComponent(appointmentId)}/attend`);
    invalidate(["distributions", "aid", "households", "dashboard"]);
    return r.data;
  },
  missed: async (appointmentId) => {
    const r = await api.post(`/appointments/${encodeURIComponent(appointmentId)}/missed`);
    invalidate(["distributions"]);
    return r.data;
  },
  resolveDuplicate: async (id, type, reason) => {
    const r = await api.post(`/duplicates/${encodeURIComponent(id)}/${type === "merged" ? "merge" : "reject"}`, { reason });
    invalidate(["duplicates", "households", "dashboard"]);
    return r.data;
  },
  overridePriority: async (id, score, reason) => {
    const r = await api.post(`/households/${encodeURIComponent(id)}/priority/override`, { score, reason });
    invalidate(["households"]);
    return r.data;
  },
  saveWeights: async (weights) => {
    const r = await api.post("/admin/priority-weights", { weights });
    invalidate(["weights", "households"]);
    return r;
  },
  saveTemplate: async (id, payload) => {
    const r = id ? await api.put(`/notification-templates/${encodeURIComponent(id)}`, payload) : await api.post("/notification-templates", payload);
    invalidate(["templates"]);
    return mapTemplate(r.data);
  },
  resendMessage: async (id) => {
    const r = await api.post(`/notifications/${encodeURIComponent(id)}/resend`);
    invalidate(["messages"]);
    return r.data;
  },
  saveOrg: async (id, payload) => {
    const r = id ? await api.patch(`/organizations/${encodeURIComponent(id)}`, payload) : await api.post("/organizations", payload);
    invalidate(["orgs", "lookups"]);
    return r.data;
  },
  toggleOrg: async (id, reason) => {
    const r = await api.post(`/organizations/${encodeURIComponent(id)}/toggle`, { reason });
    invalidate(["orgs", "lookups"]);
    return r.data;
  },
  inviteUser: async (payload) => {
    const r = await api.post("/users", payload);
    invalidate(["users", "orgs"]);
    return r;
  },
  updateUser: async (id, payload) => {
    const r = await api.patch(`/users/${encodeURIComponent(id)}`, payload);
    invalidate(["users"]);
    return r.data;
  },
  saveRegion: async (id, payload) => {
    const r = id ? await api.patch(`/regions/${encodeURIComponent(id)}`, payload) : await api.post("/regions", payload);
    invalidate(["regions"]);
    return r.data;
  },
  exportCsv: (table, filename) => api.download(`/reports/export?table=${table}`, filename),
  requestReassessment: async (id, reason) => {
    const r = await api.post(`/households/${encodeURIComponent(id)}/reassessment`, { reason });
    invalidate(["reassessments"]);
    return r.data;
  },
  resolveReassessment: async (id, payload) => {
    const r = await api.post(`/reassessments/${encodeURIComponent(id)}/resolve`, payload);
    invalidate(["reassessments", "households"]);
    return r.data;
  },
  eraseHousehold: async (id, reason) => {
    const r = await api.del(`/households/${encodeURIComponent(id)}`, { reason, confirm: true });
    invalidate(["households", "aid", "duplicates", "dashboard"]);
    return r.data;
  },
  generateFairness: async (month) => {
    const r = await api.post("/reports/fairness", month ? { month } : {});
    invalidate(["fairness"]);
    return r.data;
  },
  setAutomation: async (switches, reason) => {
    const r = await api.put("/admin/automation", { switches, reason });
    invalidate(["automation"]);
    return r.data;
  },
  /** Excel / CSV import: commit=false → preview with per-row errors and duplicates (US-07). */
  importHouseholds: async (file, commit) => {
    const form = new FormData();
    form.append("file", file);
    const r = await api.post(`/households/import?commit=${commit ? 1 : 0}`, form);
    if (commit) invalidate(["households", "duplicates", "dashboard"]);
    return r;
  },
};
