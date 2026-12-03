/* ==========================================================================
   ADL — Shared data containers
   The arrays/objects below start with the static demo content (used by the
   public welcome page). After sign-in, store.js replaces their contents in place
   with live data from the Laravel API, so every page keeps reading the same
   exports. All records are synthetic (SRS §2.6).
   ========================================================================== */

export const DEMO_PASSWORD = "demo1234";

/* ---------------------------------- Roles -------------------------------- */
export const ROLES = {
  super_admin: { ar: "مدير النظام", en: "Super Admin", scope: "platform" },
  org_admin: { ar: "مدير مؤسسة", en: "Org Admin", scope: "organization" },
  manager: { ar: "مدير برنامج", en: "Programme Manager", scope: "organization" },
  reviewer: { ar: "مراجع", en: "Reviewer", scope: "organization" },
  field_officer: { ar: "موظف ميداني", en: "Field Officer", scope: "region" },
  distribution_officer: { ar: "موظف توزيع", en: "Distribution Officer", scope: "site" },
  viewer: { ar: "مراقب / مانح", en: "Viewer / Donor", scope: "aggregated" },
};

export const DEMO_USERS = [
  { id: "u1", name: "نور دبور", nameEn: "Nour Dabour", email: "nour@adl.ps", role: "field_officer", org: "org-prcs", regions: ["gaza", "khanyounis"], lastLogin: "2026-11-24T08:12:00", status: "active", initials: "ند" },
  { id: "u2", name: "سامي أبو شقرة", nameEn: "Sami Abu Shaqra", email: "sami@adl.ps", role: "reviewer", org: "org-prcs", regions: ["gaza"], lastLogin: "2026-11-24T07:40:00", status: "active", initials: "سأ" },
  { id: "u3", name: "ليان قاسم", nameEn: "Layan Qasem", email: "layan@adl.ps", role: "org_admin", org: "org-prcs", regions: ["gaza", "khanyounis", "rafah"], lastLogin: "2026-11-23T16:05:00", status: "active", initials: "لق" },
  { id: "u4", name: "محمود الحلبي", nameEn: "Mahmoud Alhalabi", email: "mahmoud@adl.ps", role: "distribution_officer", org: "org-prcs", regions: ["gaza"], lastLogin: "2026-11-24T06:55:00", status: "active", initials: "مح" },
  { id: "u5", name: "هبة الشريف", nameEn: "Heba Alsharif", email: "heba@adl.ps", role: "super_admin", org: "org-adl", regions: ["all"], lastLogin: "2026-11-24T09:02:00", status: "active", initials: "هش" },
  { id: "u6", name: "عمر الزعنون", nameEn: "Omar Alzaanoun", email: "omar@adl.ps", role: "field_officer", org: "org-unrwa", regions: ["khanyounis"], lastLogin: "2026-11-22T11:30:00", status: "active", initials: "عز" },
  { id: "u7", name: "رنا أبو ندى", nameEn: "Rana Abu Nada", email: "rana@adl.ps", role: "viewer", org: "org-wfp", regions: ["all"], lastLogin: "2026-11-20T10:15:00", status: "active", initials: "رأ" },
  { id: "u8", name: "خالد المصري", nameEn: "Khaled Almasri", email: "khaled@adl.ps", role: "reviewer", org: "org-unrwa", regions: ["rafah"], lastLogin: "2026-11-21T13:20:00", status: "inactive", initials: "خم" },
  { id: "u9", name: "دعاء سالم", nameEn: "Duaa Salem", email: "duaa@adl.ps", role: "field_officer", org: "org-parc", regions: ["deirbalah"], lastLogin: "2026-11-23T09:45:00", status: "invited", initials: "دس" },
];

/* Demo accounts for the login screen's quick-fill chips (kept even after DEMO_USERS is replaced by live users). */
export const DEMO_ACCOUNTS = DEMO_USERS.map((u) => ({ email: u.email, role: u.role, status: u.status }));

/* ------------------------------ Organizations ---------------------------- */
export const ORGS = [
  { id: "org-adl", name: "منظومة عَد ل", nameEn: "ADL Platform", type: "platform", status: "active", createdAt: "2026-01-12", users: 4, color: "#035966" },
  { id: "org-prcs", name: "الهلال الأحمر الفلسطيني", nameEn: "Palestine Red Crescent", type: "humanitarian", status: "active", createdAt: "2026-02-03", users: 42, color: "#C62828" },
  { id: "org-unrwa", name: "وكالة الغوث (الأونروا)", nameEn: "UNRWA", type: "un_agency", status: "active", createdAt: "2026-02-10", users: 31, color: "#0369a1" },
  { id: "org-wfp", name: "برنامج الأغذية العالمي", nameEn: "World Food Programme", type: "un_agency", status: "active", createdAt: "2026-03-01", users: 18, color: "#2E7D32" },
  { id: "org-parc", name: "جمعية الإغاثة الزراعية", nameEn: "Agricultural Relief", type: "local_ngo", status: "active", createdAt: "2026-03-18", users: 12, color: "#ED8C00" },
  { id: "org-taaruf", name: "مؤسسة التعاون", nameEn: "Taawon", type: "local_ngo", status: "inactive", createdAt: "2026-04-02", users: 7, color: "#7a8f92" },
];

export const orgName = (id) => ORGS.find((o) => o.id === id)?.name || "—";

/* --------------------------------- Regions ------------------------------- */
export const REGIONS = [
  { id: "gaza", name: "غزة", nameEn: "Gaza City", level: 1, parent: null, households: 31240, served: 24810, target: 90, boundary: true },
  { id: "jabalia", name: "جباليا", nameEn: "Jabalia", level: 1, parent: null, households: 18420, served: 10250, target: 85, boundary: true },
  { id: "khanyounis", name: "خان يونس", nameEn: "Khan Younis", level: 1, parent: null, households: 22610, served: 17940, target: 90, boundary: true },
  { id: "rafah", name: "رفح", nameEn: "Rafah", level: 1, parent: null, households: 16880, served: 14820, target: 90, boundary: true },
  { id: "deirbalah", name: "دير البلح", nameEn: "Deir al-Balah", level: 1, parent: null, households: 12470, served: 7310, target: 85, boundary: true },
  { id: "beitlahia", name: "بيت لاهيا", nameEn: "Beit Lahia", level: 1, parent: null, households: 9860, served: 4120, target: 85, boundary: false },
  { id: "ramallah", name: "رام الله", nameEn: "Ramallah", level: 1, parent: null, households: 8120, served: 6980, target: 80, boundary: true },
  { id: "hebron", name: "الخليل", nameEn: "Hebron", level: 1, parent: null, households: 6940, served: 5210, target: 80, boundary: true },
];

export const regionName = (id) => REGIONS.find((r) => r.id === id)?.name || "—";
export const coverageOf = (r) => (r && r.households ? Math.round((r.served / r.households) * 100) : 0);
export const coverageBand = (pct) => (pct >= 80 ? "good" : pct >= 60 ? "medium" : "critical");

/* -------------------------------- Aid types ------------------------------ */
export const AID_TYPES = [
  { id: "food", name: "سلة غذائية", nameEn: "Food basket", unit: "سلة" },
  { id: "flour", name: "طحين", nameEn: "Flour", unit: "كيس 50كغ" },
  { id: "water", name: "مياه شرب", nameEn: "Drinking water", unit: "لتر" },
  { id: "cash", name: "مساعدة نقدية", nameEn: "Cash assistance", unit: "شيكل" },
  { id: "hygiene", name: "حزمة نظافة", nameEn: "Hygiene kit", unit: "حزمة" },
  { id: "medical", name: "مستلزمات طبية", nameEn: "Medical supplies", unit: "حزمة" },
  { id: "shelter", name: "مواد إيواء", nameEn: "Shelter items", unit: "طقم" },
];
export const aidName = (id) => AID_TYPES.find((a) => a.id === id)?.name || "—";

export const HOUSING = {
  owned: { ar: "منزل مملوك", en: "Owned" },
  rented: { ar: "مستأجر", en: "Rented" },
  hosted: { ar: "مستضاف", en: "Hosted" },
  camp: { ar: "مخيم", en: "Camp" },
  damaged: { ar: "منزل متضرر", en: "Damaged" },
  shelter: { ar: "مركز إيواء", en: "Shelter" },
};

export const SEVERITY = {
  low: { ar: "منخفضة", en: "Low" },
  medium: { ar: "متوسطة", en: "Medium" },
  high: { ar: "مرتفعة", en: "High" },
  critical: { ar: "حرجة", en: "Critical" },
};

export const INCOME = {
  none: { ar: "بلا دخل", en: "No income" },
  very_low: { ar: "دخل ضعيف جدًا", en: "Very low" },
  low: { ar: "دخل ضعيف", en: "Low" },
  moderate: { ar: "دخل متوسط", en: "Moderate" },
};

/* ----------------------------- Priority model ---------------------------- */
export const FACTORS = [
  { key: "days_since_last_aid", weight: 25, ar: "الأيام منذ آخر مساعدة", en: "Days since last aid" },
  { key: "vulnerable_groups", weight: 20, ar: "أفراد ضمن فئات هشّة", en: "Vulnerable members" },
  { key: "household_size", weight: 15, ar: "حجم الأسرة", en: "Household size" },
  { key: "housing_status", weight: 15, ar: "حالة السكن", en: "Housing status" },
  { key: "female_headed", weight: 10, ar: "أسرة ترأسها امرأة / يتيم الأب", en: "Female-headed / father-orphaned" },
  { key: "need_severity", weight: 10, ar: "شدة الاحتياج المقيّمة", en: "Assessed need severity" },
  { key: "income", weight: 5, ar: "شريحة الدخل", en: "Income band" },
];

const HOUSING_SCORE = { owned: 0.15, rented: 0.45, hosted: 0.7, camp: 0.85, damaged: 1, shelter: 0.95 };
const SEVERITY_SCORE = { low: 0.25, medium: 0.5, high: 0.75, critical: 1 };
const INCOME_SCORE = { none: 1, very_low: 0.8, low: 0.55, moderate: 0.3 };

export function computePriority(h) {
  // Live records carry the backend's breakdown (weights version, factors) — never recompute them client-side.
  if (h?.priority?.api) return h.priority;
  const days = h.lastAid ? Math.round((new Date("2026-11-24") - new Date(h.lastAid)) / 86400000) : 365;
  const raw = {
    days_since_last_aid: Math.min(days / 180, 1),
    vulnerable_groups: Math.min(h.vulnerable / 4, 1),
    household_size: Math.min((h.size - 1) / 9, 1),
    housing_status: HOUSING_SCORE[h.housing] ?? 0.5,
    female_headed: h.femaleHeaded || h.fatherOrphaned ? 1 : 0,
    need_severity: SEVERITY_SCORE[h.severity] ?? 0.5,
    income: INCOME_SCORE[h.income] ?? 0.5,
  };
  const factors = FACTORS.map((f) => ({
    ...f,
    normalized: raw[f.key],
    contribution: +(raw[f.key] * f.weight).toFixed(1),
  }));
  const total = Math.round(factors.reduce((s, f) => s + f.contribution, 0));
  return { total, factors, days, band: priorityBand(total) };
}

export const priorityBand = (score) =>
  score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low";

export const BANDS = {
  critical: { ar: "حرجة", en: "Critical", color: "#C62828", bg: "#fdecec", icon: "alert" },
  high: { ar: "مرتفعة", en: "High", color: "#ED8C00", bg: "#fff4e2", icon: "arrow-up" },
  medium: { ar: "متوسطة", en: "Medium", color: "#0369a1", bg: "#e8f2fa", icon: "minus" },
  low: { ar: "منخفضة", en: "Low", color: "#2E7D32", bg: "#e9f5ea", icon: "check" },
};

/* -------------------------------- Households ----------------------------- */
/* [id, head, headEn, nationalId, phone, region, size, vulnerable, housing,
    severity, income, femaleHeaded, fatherOrphaned, lastAid, status, org, created, overridden] */
const RAW_HOUSEHOLDS = [
  ["H-10241", "أحمد عبد الله النجار", "Ahmed Abdullah Alnajjar", "4023•••••1", "0599•••214", "gaza", 8, 3, "shelter", "critical", "none", false, true, "2026-06-14", "active", "org-prcs", "2026-02-18"],
  ["H-10242", "فاطمة محمد أبو ندى", "Fatima Mohammed Abu Nada", "9012•••••7", "0592•••887", "khanyounis", 6, 4, "damaged", "critical", "none", true, false, "2026-07-02", "active", "org-unrwa", "2026-02-19"],
  ["H-10243", "سعيد خليل الشريف", "Saeed Khalil Alsharif", "7541•••••3", "0569•••130", "rafah", 5, 2, "rented", "high", "very_low", false, false, "2026-08-21", "active", "org-prcs", "2026-02-21"],
  ["H-10244", "مريم حسن البطش", "Mariam Hassan Albatash", "3311•••••9", "0598•••441", "jabalia", 7, 3, "camp", "high", "low", true, false, "2026-05-30", "active", "org-wfp", "2026-02-24"],
  ["H-10245", "يوسف إبراهيم مقداد", "Yousef Ibrahim Miqdad", "6620•••••5", "0597•••092", "deirbalah", 4, 1, "hosted", "medium", "low", false, false, "2026-09-12", "active", "org-parc", "2026-02-26"],
  ["H-10246", "زينب علي أبو سمرة", "Zainab Ali Abu Samra", "8801•••••2", "0593•••771", "gaza", 9, 5, "damaged", "critical", "none", true, true, "2026-04-11", "active", "org-prcs", "2026-03-01"],
  ["H-10247", "خالد سليم الغول", "Khaled Saleem Alghoul", "5512•••••8", "0595•••320", "beitlahia", 3, 0, "owned", "low", "moderate", false, false, "2026-10-25", "active", "org-unrwa", "2026-03-03"],
  ["H-10248", "سميرة فؤاد الحلبي", "Samira Fouad Alhalabi", "2201•••••6", "0599•••118", "khanyounis", 5, 2, "rented", "high", "very_low", true, false, "2026-06-28", "active", "org-wfp", "2026-03-05"],
  ["H-10249", "عبد الرحمن ياسين", "Abdulrahman Yaseen", "7710•••••4", "0568•••905", "rafah", 6, 2, "camp", "high", "low", false, true, "2026-07-19", "active", "org-unrwa", "2026-03-08"],
  ["H-10250", "نجاح محمود الأغا", "Najah Mahmoud Alagha", "4432•••••1", "0596•••633", "deirbalah", 4, 1, "shelter", "medium", "none", true, false, "2026-08-30", "active", "org-parc", "2026-03-10"],
  ["H-10251", "محمد عادل حسونة", "Mohammed Adel Hassouna", "1092•••••7", "0594•••277", "gaza", 10, 4, "damaged", "critical", "very_low", false, false, "2026-05-06", "active", "org-prcs", "2026-03-12"],
  ["H-10252", "إيمان صبحي الشوا", "Iman Subhi Alshawwa", "6623•••••3", "0591•••489", "jabalia", 5, 2, "hosted", "medium", "low", true, false, "2026-09-27", "active", "org-wfp", "2026-03-15"],
  ["H-10253", "سليمان درويش أبو راس", "Suleiman Darwish Abu Ras", "8812•••••0", "0590•••702", "khanyounis", 7, 3, "rented", "high", "very_low", false, true, "2026-07-08", "active", "org-prcs", "2026-03-17"],
  ["H-10254", "آمنة رشدي القطاوي", "Amna Rushdi Alqatawi", "3345•••••8", "0597•••156", "gaza", 2, 1, "owned", "medium", "moderate", true, false, "2026-10-02", "active", "org-parc", "2026-03-19"],
  ["H-10255", "بسام نعيم الحايك", "Bassam Naeem Alhayek", "5523•••••2", "0592•••934", "rafah", 6, 2, "damaged", "high", "none", false, false, "2026-06-01", "active", "org-unrwa", "2026-03-22"],
  ["H-10256", "لمياء جمال القدرة", "Lamia Jamal Alqadra", "7745•••••5", "0598•••610", "deirbalah", 3, 1, "camp", "medium", "low", true, false, "2026-09-05", "active", "org-wfp", "2026-03-24"],
  ["H-10257", "رأفت عمر الشمالي", "Raafat Omar Alshamali", "1123•••••9", "0595•••881", "beitlahia", 8, 3, "shelter", "critical", "none", false, true, "2026-04-24", "active", "org-prcs", "2026-03-26"],
  ["H-10258", "حنان زياد أبو ظاهر", "Hanan Ziyad Abu Zaher", "6690•••••4", "0593•••207", "jabalia", 4, 1, "hosted", "medium", "low", true, false, "2026-08-14", "active", "org-parc", "2026-03-29"],
  ["H-10259", "طلال فتحي البنا", "Talal Fathi Albanna", "4478•••••6", "0596•••395", "gaza", 5, 2, "rented", "high", "very_low", false, false, "2026-07-30", "active", "org-wfp", "2026-04-01"],
  ["H-10260", "وفاء سامي حمدان", "Wafaa Sami Hamdan", "2288•••••1", "0594•••712", "khanyounis", 6, 3, "damaged", "critical", "none", true, true, "2026-05-17", "active", "org-prcs", "2026-04-03"],
  ["H-10261", "عصام جميل شاهين", "Issam Jameel Shaheen", "7734•••••0", "0591•••268", "rafah", 4, 1, "owned", "low", "moderate", false, false, "2026-10-18", "active", "org-unrwa", "2026-04-06"],
  ["H-10262", "ريما وليد أبو العوف", "Rima Waleed Abu Alouf", "3350•••••2", "0599•••507", "gaza", 7, 3, "shelter", "high", "none", true, false, "2026-06-20", "active", "org-parc", "2026-04-08"],
  ["H-10263", "نادر حسن اللوح", "Nader Hassan Allouh", "1105•••••8", "0597•••943", "jabalia", 5, 2, "camp", "high", "very_low", false, true, "2026-07-12", "active", "org-wfp", "2026-04-10"],
  ["H-10264", "سلوى أحمد الشرباصي", "Salwa Ahmed Alsharbasi", "5566•••••3", "0592•••181", "deirbalah", 3, 0, "hosted", "medium", "low", true, false, "2026-09-19", "active", "org-unrwa", "2026-04-12"],
];

export const HOUSEHOLDS = RAW_HOUSEHOLDS.map(
  ([id, head, headEn, nid, phone, region, size, vulnerable, housing, severity, income, femaleHeaded, fatherOrphaned, lastAid, status, org, created]) => {
    const h = { id, head, headEn, nid, phone, region, size, vulnerable, housing, severity, income, femaleHeaded, fatherOrphaned, lastAid, status, org, created };
    h.priority = computePriority(h);
    h.score = h.priority.total;
    h.band = h.priority.band;
    h.override = null;
    h.consent = true;
    return h;
  }
);

/* Manual overrides applied on top of the computed score (SRS: reason + audit) */
HOUSEHOLDS[2].override = { score: 88, by: "سامي أبو شقرة", at: "2026-11-18T10:24:00", reason: "تأخر وصول المساعدة بسبب إغلاق المعبر، والأسرة لم تستلم منذ أكثر من خمسة أشهر." };
HOUSEHOLDS[2].score = 88;
HOUSEHOLDS[2].band = "critical";

HOUSEHOLDS[10].override = { score: 91, by: "هبة الشريف", at: "2026-11-20T14:02:00", reason: "تضرر السكن بشكل كامل ونزوح متكرر، تم رفع الأولوية بعد زيارة ميدانية موثّقة." };
HOUSEHOLDS[10].score = 91;
HOUSEHOLDS[10].band = "critical";

/* Households referenced by other records (duplicates, appointments, messages) that are not in the main list. */
export const EXTRA_HOUSEHOLDS = new Map();
export const householdById = (id) => HOUSEHOLDS.find((h) => h.id === id) || EXTRA_HOUSEHOLDS.get(id);
export const householdName = (id) => householdById(id)?.head || id;

/* ---------------------------------- Members ------------------------------ */
export const MEMBERS = {
  "H-10241": [
    { name: "أحمد عبد الله النجار", rel: "رب الأسرة", age: 46, gender: "male", vuln: "—" },
    { name: "هدى سعيد النجار", rel: "الزوجة", age: 41, gender: "female", vuln: "حامل" },
    { name: "محمد أحمد النجار", rel: "ابن", age: 17, gender: "male", vuln: "—" },
    { name: "سارة أحمد النجار", rel: "ابنة", age: 14, gender: "female", vuln: "—" },
    { name: "لينا أحمد النجار", rel: "ابنة", age: 9, gender: "female", vuln: "—" },
    { name: "يوسف أحمد النجار", rel: "ابن", age: 4, gender: "male", vuln: "طفل < 5" },
    { name: "آدم أحمد النجار", rel: "ابن", age: 2, gender: "male", vuln: "طفل < 5" },
    { name: "زكية النجار", rel: "الجدة", age: 71, gender: "female", vuln: "مسنّة + مرض مزمن" },
  ],
  "H-10242": [
    { name: "فاطمة محمد أبو ندى", rel: "ربة الأسرة", age: 38, gender: "female", vuln: "أرملة" },
    { name: "عبد الله أبو ندى", rel: "ابن", age: 12, gender: "male", vuln: "—" },
    { name: "مريم أبو ندى", rel: "ابنة", age: 10, gender: "female", vuln: "—" },
    { name: "هالة أبو ندى", rel: "ابنة", age: 6, gender: "female", vuln: "—" },
    { name: "كريم أبو ندى", rel: "ابن", age: 3, gender: "male", vuln: "طفل < 5" },
    { name: "سمية أبو ندى", rel: "ابنة", age: 1, gender: "female", vuln: "طفل < 5" },
  ],
};

export const membersOf = (id) => MEMBERS[id] || [];

/* Per-household change history (filled from GET /households/:id/audit). */
export const HOUSEHOLD_AUDIT = {};

/* Ranked candidates for the programme being scheduled (GET /distributions/:id/suggested). */
export const SUGGESTED = [];

/* Priority weight versions (GET /admin/priority-weights). */
export const WEIGHT_VERSIONS = [];

/* -------------------------------- Aid records ---------------------------- */
/* [id, household, type, qty, date, org, program, status, site] */
const RAW_AID = [
  ["A-50121", "H-10241", "food", 1, "2026-06-14", "org-prcs", "P-201", "delivered", "مدرسة الفاخورة"],
  ["A-50122", "H-10242", "flour", 2, "2026-07-02", "org-unrwa", "P-202", "delivered", "مركز خان يونس"],
  ["A-50123", "H-10243", "cash", 1200, "2026-08-21", "org-prcs", "P-203", "delivered", "نقطة رفح الشرقية"],
  ["A-50124", "H-10244", "food", 1, "2026-05-30", "org-wfp", "P-204", "delivered", "مخيم جباليا"],
  ["A-50125", "H-10245", "hygiene", 1, "2026-09-12", "org-parc", "P-205", "delivered", "دير البلح - الساحة"],
  ["A-50126", "H-10246", "food", 2, "2026-04-11", "org-prcs", "P-201", "delivered", "مدرسة الفاخورة"],
  ["A-50127", "H-10247", "water", 400, "2026-10-25", "org-unrwa", "P-206", "delivered", "بيت لاهيا - بئر 3"],
  ["A-50128", "H-10248", "food", 1, "2026-06-28", "org-wfp", "P-202", "delivered", "مركز خان يونس"],
  ["A-50129", "H-10249", "flour", 1, "2026-07-19", "org-unrwa", "P-203", "delivered", "نقطة رفح الشرقية"],
  ["A-50130", "H-10250", "cash", 900, "2026-08-30", "org-parc", "P-205", "delivered", "دير البلح - الساحة"],
  ["A-50131", "H-10251", "food", 2, "2026-05-06", "org-prcs", "P-201", "delivered", "مدرسة الفاخورة"],
  ["A-50132", "H-10252", "hygiene", 1, "2026-09-27", "org-wfp", "P-204", "delivered", "مخيم جباليا"],
  ["A-50133", "H-10253", "food", 1, "2026-07-08", "org-prcs", "P-202", "delivered", "مركز خان يونس"],
  ["A-50134", "H-10254", "medical", 1, "2026-10-02", "org-parc", "P-207", "delivered", "عيادة غزة الغربية"],
  ["A-50135", "H-10255", "shelter", 1, "2026-06-01", "org-unrwa", "P-203", "delivered", "نقطة رفح الشرقية"],
  ["A-50136", "H-10256", "food", 1, "2026-09-05", "org-wfp", "P-205", "delivered", "دير البلح - الساحة"],
  ["A-50137", "H-10257", "food", 2, "2026-04-24", "org-prcs", "P-208", "delivered", "بيت لاهيا - مدرسة"],
  ["A-50138", "H-10258", "hygiene", 1, "2026-08-14", "org-parc", "P-204", "delivered", "مخيم جباليا"],
  ["A-50139", "H-10259", "flour", 1, "2026-07-30", "org-wfp", "P-201", "delivered", "مدرسة الفاخورة"],
  ["A-50140", "H-10260", "food", 2, "2026-05-17", "org-prcs", "P-202", "delivered", "مركز خان يونس"],
  ["A-50141", "H-10261", "cash", 750, "2026-10-18", "org-unrwa", "P-203", "delivered", "نقطة رفح الشرقية"],
  ["A-50142", "H-10262", "food", 1, "2026-06-20", "org-parc", "P-208", "delivered", "بيت لاهيا - مدرسة"],
  ["A-50143", "H-10263", "water", 300, "2026-07-12", "org-wfp", "P-204", "delivered", "مخيم جباليا"],
  ["A-50144", "H-10264", "hygiene", 1, "2026-09-19", "org-unrwa", "P-205", "delivered", "دير البلح - الساحة"],
  ["A-50145", "H-10244", "water", 250, "2026-11-18", "org-wfp", "P-204", "delivered", "مخيم جباليا"],
  ["A-50146", "H-10251", "flour", 2, "2026-11-20", "org-prcs", "P-201", "delivered", "مدرسة الفاخورة"],
  ["A-50147", "H-10249", "food", 1, "2026-11-21", "org-unrwa", "P-203", "pending", "نقطة رفح الشرقية"],
  ["A-50148", "H-10242", "cash", 1000, "2026-11-22", "org-unrwa", "P-202", "pending", "مركز خان يونس"],
  ["A-50149", "H-10245", "food", 1, "2026-11-15", "org-parc", "P-205", "cancelled", "دير البلح - الساحة"],
  ["A-50150", "H-10253", "food", 1, "2026-11-23", "org-prcs", "P-202", "delivered", "مركز خان يونس"],
];

export const AID_RECORDS = RAW_AID.map(([id, household, type, qty, date, org, program, status, site]) => ({
  id, household, type, qty, date, org, program, status, site,
  cancelReason: status === "cancelled" ? "عدم حضور المستفيد وعدم توفر بديل في نفس الفترة." : null,
}));

/* ------------------------------ Distributions ---------------------------- */
export const DISTRIBUTIONS = [
  {
    id: "P-201", name: "توزيع سلال غذائية — غزة", aid: "food", org: "org-prcs", qty: 1200,
    site: "مدرسة الفاخورة", region: "gaza", date: "2026-11-24", start: "08:00", end: "14:00",
    capacity: 60, status: "in_progress", slots: 20, assigned: 240, attended: 186,
  },
  {
    id: "P-202", name: "طحين — خان يونس", aid: "flour", org: "org-unrwa", qty: 800,
    site: "مركز خان يونس", region: "khanyounis", date: "2026-11-24", start: "09:00", end: "15:00",
    capacity: 40, status: "in_progress", slots: 16, assigned: 320, attended: 264,
  },
  {
    id: "P-203", name: "مساعدة نقدية — رفح", aid: "cash", org: "org-prcs", qty: 450,
    site: "نقطة رفح الشرقية", region: "rafah", date: "2026-11-26", start: "10:00", end: "13:00",
    capacity: 30, status: "scheduled", slots: 12, assigned: 0, attended: 0,
  },
  {
    id: "P-204", name: "حزم نظافة — جباليا", aid: "hygiene", org: "org-wfp", qty: 600,
    site: "مخيم جباليا", region: "jabalia", date: "2026-11-27", start: "08:30", end: "12:30",
    capacity: 50, status: "scheduled", slots: 14, assigned: 0, attended: 0,
  },
  {
    id: "P-205", name: "مياه شرب — دير البلح", aid: "water", org: "org-parc", qty: 90000,
    site: "دير البلح - الساحة", region: "deirbalah", date: "2026-11-22", start: "07:00", end: "11:00",
    capacity: 80, status: "completed", slots: 18, assigned: 640, attended: 598,
  },
  {
    id: "P-206", name: "مواد إيواء — بيت لاهيا", aid: "shelter", org: "org-unrwa", qty: 300,
    site: "بيت لاهيا - مدرسة", region: "beitlahia", date: "2026-11-19", start: "09:00", end: "14:00",
    capacity: 25, status: "completed", slots: 12, assigned: 300, attended: 271,
  },
];

export const distributionById = (id) => DISTRIBUTIONS.find((d) => d.id === id);

export const PROGRAM_STATUS = {
  scheduled: { ar: "مجدول", en: "Scheduled", badge: "info" },
  in_progress: { ar: "جارٍ التنفيذ", en: "In progress", badge: "warn" },
  completed: { ar: "مكتمل", en: "Completed", badge: "success" },
  cancelled: { ar: "ملغى", en: "Cancelled", badge: "danger" },
  draft: { ar: "مسودة", en: "Draft", badge: "neutral" },
};

/* Appointments for today's distribution */
export const APPOINTMENTS = [
  { id: "AP-9001", code: "GH-4821", household: "H-10241", slot: "08:00 - 08:30", status: "attended", time: "08:07" },
  { id: "AP-9002", code: "GH-4822", household: "H-10246", slot: "08:00 - 08:30", status: "attended", time: "08:19" },
  { id: "AP-9003", code: "GH-4823", household: "H-10251", slot: "08:00 - 08:30", status: "no_show", time: null },
  { id: "AP-9004", code: "GH-4824", household: "H-10254", slot: "08:30 - 09:00", status: "attended", time: "08:41" },
  { id: "AP-9005", code: "GH-4825", household: "H-10259", slot: "08:30 - 09:00", status: "attended", time: "08:52" },
  { id: "AP-9006", code: "GH-4826", household: "H-10262", slot: "09:00 - 09:30", status: "pending", time: null },
  { id: "AP-9007", code: "GH-4827", household: "H-10244", slot: "09:00 - 09:30", status: "pending", time: null },
  { id: "AP-9008", code: "GH-4828", household: "H-10252", slot: "09:30 - 10:00", status: "pending", time: null },
  { id: "AP-9009", code: "GH-4829", household: "H-10257", slot: "09:30 - 10:00", status: "pending", time: null },
  { id: "AP-9010", code: "GH-4830", household: "H-10263", slot: "10:00 - 10:30", status: "pending", time: null },
];

/* -------------------------------- Duplicates ----------------------------- */
export const DUPLICATES = [
  {
    id: "D-3301", a: "H-10241", b: "H-10257", score: 94, status: "pending",
    reasons: [
      { field: "الاسم بعد التطبيع", value: "تشابه 96%", level: "high" },
      { field: "رقم الهوية", value: "تطابق جزئي (4 أرقام)", level: "medium" },
      { field: "رقم الهاتف", value: "تطابق كامل", level: "high" },
      { field: "المنطقة", value: "مختلفة (غزة / بيت لاهيا)", level: "low" },
      { field: "عدد الأفراد", value: "8 مقابل 8", level: "high" },
    ],
    flaggedAt: "2026-11-21T09:12:00", flaggedBy: "محرك المطابقة الآلي",
  },
  {
    id: "D-3302", a: "H-10242", b: "H-10260", score: 88, status: "pending",
    reasons: [
      { field: "الاسم بعد التطبيع", value: "تشابه 71%", level: "medium" },
      { field: "رقم الهوية", value: "لا تطابق", level: "low" },
      { field: "رقم الهاتف", value: "تشابه 88%", level: "high" },
      { field: "المنطقة", value: "متطابقة (خان يونس)", level: "high" },
      { field: "عدد الأفراد", value: "6 مقابل 6", level: "high" },
    ],
    flaggedAt: "2026-11-21T09:12:00", flaggedBy: "محرك المطابقة الآلي",
  },
  {
    id: "D-3303", a: "H-10245", b: "H-10256", score: 76, status: "pending",
    reasons: [
      { field: "الاسم بعد التطبيع", value: "تشابه 64%", level: "medium" },
      { field: "رقم الهاتف", value: "لا تطابق", level: "low" },
      { field: "المنطقة", value: "متطابقة (دير البلح)", level: "high" },
      { field: "العنوان", value: "تشابه 79%", level: "medium" },
    ],
    flaggedAt: "2026-11-20T17:40:00", flaggedBy: "محرك المطابقة الآلي",
  },
  {
    id: "D-3304", a: "H-10248", b: "H-10253", score: 69, status: "pending",
    reasons: [
      { field: "الاسم بعد التطبيع", value: "تشابه 58%", level: "low" },
      { field: "المنطقة", value: "متطابقة (خان يونس)", level: "high" },
      { field: "رقم الهاتف", value: "تشابه 72%", level: "medium" },
    ],
    flaggedAt: "2026-11-20T11:05:00", flaggedBy: "محرك المطابقة الآلي",
  },
  {
    id: "D-3305", a: "H-10247", b: "H-10261", score: 54, status: "pending",
    reasons: [
      { field: "الاسم بعد التطبيع", value: "تشابه 47%", level: "low" },
      { field: "المنطقة", value: "مختلفة", level: "low" },
      { field: "عدد الأفراد", value: "3 مقابل 4", level: "low" },
    ],
    flaggedAt: "2026-11-19T14:22:00", flaggedBy: "محرك المطابقة الآلي",
  },
  {
    id: "D-3298", a: "H-10250", b: "H-10264", score: 91, status: "merged",
    reasons: [{ field: "الاسم بعد التطبيع", value: "تشابه 93%", level: "high" }],
    flaggedAt: "2026-11-17T08:30:00", flaggedBy: "محرك المطابقة الآلي",
    decision: { by: "سامي أبو شقرة", at: "2026-11-18T10:11:00", type: "merged", note: "نفس الأسرة، تم إدخال السجل مرتين من موظفين مختلفين." },
  },
  {
    id: "D-3297", a: "H-10255", b: "H-10249", score: 47, status: "rejected",
    reasons: [{ field: "الاسم بعد التطبيع", value: "تشابه 41%", level: "low" }],
    flaggedAt: "2026-11-16T12:45:00", flaggedBy: "محرك المطابقة الآلي",
    decision: { by: "خالد المصري", at: "2026-11-17T09:02:00", type: "rejected", note: "أسرتان مختلفتان رغم تشابه الاسم، أرقام الهوية مختلفة." },
  },
];

export const duplicateById = (id) => DUPLICATES.find((d) => d.id === id);

/* ------------------------------- Notifications --------------------------- */
export const TEMPLATES = [
  {
    id: "T-1", name: "تأكيد موعد استلام", channel: "sms", active: true,
    body: "مرحبًا {name}، موعد استلام المساعدة يوم {date} الساعة {time} في {site}. رمز الاستلام: {code}. يرجى الحضور قبل الموعد بـ 15 دقيقة.",
    updatedAt: "2026-11-12",
  },
  {
    id: "T-2", name: "تذكير قبل 24 ساعة", channel: "sms", active: true,
    body: "تذكير: {name}، لديك موعد استلام غدًا {date} الساعة {time} في {site}. رمزك {code}.",
    updatedAt: "2026-11-10",
  },
  {
    id: "T-3", name: "عدم الحضور وإعادة الجدولة", channel: "sms", active: true,
    body: "{name}، لم نتمكن من تسجيل استلامك اليوم. يرجى التواصل مع مكتب {site} لإعادة الجدولة. رمزك {code}.",
    updatedAt: "2026-11-08",
  },
  {
    id: "T-4", name: "إشعار تغيير موقع التوزيع", channel: "sms", active: false,
    body: "تنبيه: تم تغيير موقع التوزيع إلى {site} يوم {date} الساعة {time}. نعتذر عن أي إزعاج.",
    updatedAt: "2026-10-30",
  },
];

export const MESSAGE_LOG = [
  { id: "M-7701", template: "T-1", recipient: "H-10241", ref: "GH-4821", status: "delivered", at: "2026-11-23T18:12:00" },
  { id: "M-7702", template: "T-1", recipient: "H-10246", ref: "GH-4822", status: "delivered", at: "2026-11-23T18:12:00" },
  { id: "M-7703", template: "T-1", recipient: "H-10251", ref: "GH-4823", status: "delivered", at: "2026-11-23T18:13:00" },
  { id: "M-7704", template: "T-2", recipient: "H-10262", ref: "GH-4826", status: "sent", at: "2026-11-24T07:05:00" },
  { id: "M-7705", template: "T-2", recipient: "H-10244", ref: "GH-4827", status: "failed", at: "2026-11-24T07:05:00" },
  { id: "M-7706", template: "T-3", recipient: "H-10251", ref: "GH-4823", status: "delivered", at: "2026-11-24T09:40:00" },
  { id: "M-7707", template: "T-2", recipient: "H-10252", ref: "GH-4828", status: "delivered", at: "2026-11-24T07:06:00" },
  { id: "M-7708", template: "T-2", recipient: "H-10257", ref: "GH-4829", status: "pending", at: "2026-11-24T09:55:00" },
];

export const MSG_STATUS = {
  delivered: { ar: "تم التسليم", en: "Delivered", badge: "success" },
  sent: { ar: "أُرسلت", en: "Sent", badge: "info" },
  pending: { ar: "بالانتظار", en: "Pending", badge: "warn" },
  failed: { ar: "فشلت", en: "Failed", badge: "danger" },
};

/* ---------------------------------- Audit -------------------------------- */
export const AUDIT = [
  { id: "AU-9912", at: "2026-11-24T09:41:00", actor: "سامي أبو شقرة", role: "reviewer", action: "merge", actionLabel: "دمج سجلين", entity: "household", entityId: "H-10250", detail: "تم دمج H-10264 داخل H-10250 بعد مراجعة بشرية." },
  { id: "AU-9911", at: "2026-11-24T09:20:00", actor: "محمود الحلبي", role: "distribution_officer", action: "confirm_receipt", actionLabel: "تأكيد استلام", entity: "appointment", entityId: "AP-9002", detail: "تم إنشاء سجل مساعدة A-50151 تلقائيًا." },
  { id: "AU-9910", at: "2026-11-24T08:12:00", actor: "نور دبور", role: "field_officer", action: "create", actionLabel: "تسجيل أسرة", entity: "household", entityId: "H-10264", detail: "تم تسجيل أسرة جديدة في دير البلح." },
  { id: "AU-9909", at: "2026-11-23T16:05:00", actor: "ليان قاسم", role: "org_admin", action: "invite", actionLabel: "دعوة مستخدم", entity: "user", entityId: "u9", detail: "دعوة موظف ميداني إلى مؤسسة الهلال الأحمر." },
  { id: "AU-9908", at: "2026-11-22T13:44:00", actor: "هبة الشريف", role: "super_admin", action: "update_weights", actionLabel: "تحديث أوزان الأولوية", entity: "config", entityId: "weights-v3", detail: "تفعيل نسخة أوزان جديدة (v3) — المجموع 100%." },
  { id: "AU-9907", at: "2026-11-22T11:02:00", actor: "سامي أبو شقرة", role: "reviewer", action: "override", actionLabel: "تجاوز مؤشر الأولوية", entity: "household", entityId: "H-10243", detail: "رفع المؤشر من 62 إلى 88 مع سبب موثّق." },
  { id: "AU-9906", at: "2026-11-21T15:30:00", actor: "محمود الحلبي", role: "distribution_officer", action: "cancel_aid", actionLabel: "إلغاء سجل مساعدة", entity: "aid_record", entityId: "A-50149", detail: "سبب الإلغاء: عدم حضور المستفيد." },
  { id: "AU-9905", at: "2026-11-21T09:12:00", actor: "النظام", role: "system", action: "duplicate_flag", actionLabel: "كشف تكرار محتمل", entity: "duplicate", entityId: "D-3301", detail: "درجة تشابه 94% — بانتظار مراجعة بشرية." },
  { id: "AU-9904", at: "2026-11-20T14:02:00", actor: "هبة الشريف", role: "super_admin", action: "override", actionLabel: "تجاوز مؤشر الأولوية", entity: "household", entityId: "H-10251", detail: "رفع المؤشر إلى 91 بعد زيارة ميدانية." },
  { id: "AU-9903", at: "2026-11-20T10:15:00", actor: "رنا أبو ندى", role: "viewer", action: "export", actionLabel: "تصدير تقرير", entity: "report", entityId: "R-2211", detail: "تصدير تقرير تغطية مجمّع (بدون بيانات شخصية)." },
  { id: "AU-9902", at: "2026-11-19T16:48:00", actor: "ليان قاسم", role: "org_admin", action: "update", actionLabel: "تعديل برنامج توزيع", entity: "distribution", entityId: "P-204", detail: "تغيير السعة من 40 إلى 50." },
  { id: "AU-9901", at: "2026-11-19T09:00:00", actor: "النظام", role: "system", action: "coverage_calc", actionLabel: "احتساب التغطية", entity: "region", entityId: "deirbalah", detail: "تحديث نسبة التغطية إلى 59%." },
];

export const ACTION_TYPES = ["create", "update", "merge", "override", "export", "confirm_receipt", "cancel_aid", "invite", "update_weights", "duplicate_flag"];

/* -------------------------------- Dashboard ------------------------------ */
export const MONTHLY = [
  { m: "ديسمبر", reg: 6200, served: 4100 },
  { m: "يناير", reg: 7400, served: 5200 },
  { m: "فبراير", reg: 9100, served: 6600 },
  { m: "مارس", reg: 11200, served: 8100 },
  { m: "أبريل", reg: 10400, served: 8900 },
  { m: "مايو", reg: 12600, served: 9400 },
  { m: "يونيو", reg: 11800, served: 10200 },
  { m: "يوليو", reg: 9800, served: 8600 },
  { m: "أغسطس", reg: 8600, served: 7400 },
  { m: "سبتمبر", reg: 7900, served: 6900 },
  { m: "أكتوبر", reg: 8300, served: 7100 },
  { m: "نوفمبر", reg: 4600, served: 3900 },
];

export const KPI = {
  households: 116290,
  served: 96420,
  pendingDuplicates: 6,
  gapRegions: 2,
  newThisMonth: 4610,
  servedRate: 82.9,
  avgScore: 61,
  todayAppointments: 240,
};

/* --------------------------------- Reports ------------------------------- */
export const REPORT_ROWS = [
  { region: "غزة", registered: 31240, served: 24810, coverage: 79, programs: 14, lastAid: "2026-11-24" },
  { region: "جباليا", registered: 18420, served: 10250, coverage: 56, programs: 8, lastAid: "2026-11-23" },
  { region: "خان يونس", registered: 22610, served: 17940, coverage: 79, programs: 11, lastAid: "2026-11-24" },
  { region: "رفح", registered: 16880, served: 14820, coverage: 88, programs: 9, lastAid: "2026-11-23" },
  { region: "دير البلح", registered: 12470, served: 7310, coverage: 59, programs: 6, lastAid: "2026-11-22" },
  { region: "بيت لاهيا", registered: 9860, served: 4120, coverage: 42, programs: 4, lastAid: "2026-11-19" },
  { region: "رام الله", registered: 8120, served: 6980, coverage: 86, programs: 7, lastAid: "2026-11-21" },
  { region: "الخليل", registered: 6940, served: 5210, coverage: 75, programs: 5, lastAid: "2026-11-20" },
];

export const AID_MIX = [
  { label: "سلال غذائية", value: 38, color: "#035966" },
  { label: "طحين", value: 24, color: "#0e7a89" },
  { label: "مياه", value: 16, color: "#4a9aa6" },
  { label: "نقدي", value: 12, color: "#d5b177" },
  { label: "أخرى", value: 10, color: "#c9d6d7" },
];

/* --------------------------- Map polygons (schematic) -------------------- */
export const MAP_SHAPES = {
  jabalia: "M96 40 L168 28 L196 78 L182 138 L120 150 L84 104 Z",
  gaza: "M120 150 L182 138 L214 178 L206 236 L150 252 L116 206 Z",
  beitlahia: "M28 66 L84 104 L120 150 L116 206 L60 196 L26 138 Z",
  deirbalah: "M150 252 L206 236 L246 268 L238 326 L182 342 L146 306 Z",
  khanyounis: "M146 306 L182 342 L238 326 L262 372 L232 420 L170 424 L138 372 Z",
  rafah: "M170 424 L232 420 L262 372 L296 396 L288 458 L222 476 L166 462 Z",
  ramallah: "M330 96 L392 84 L418 126 L402 174 L344 180 L318 138 Z",
  hebron: "M344 180 L402 174 L430 214 L420 274 L360 282 L336 236 Z",
};

/* ------------------------------- Current user ---------------------------- */
const SESSION_KEY = "adl.session";

export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Stores the signed-in user (already mapped to the frontend's shape by store.js). */
export function setSession(user) {
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify({ user, at: Date.now() }));
  else localStorage.removeItem(SESSION_KEY);
}

export function sessionUser() {
  return getSession()?.user || null;
}
/* Sign-in lives in store.js (it calls the API and loads data). */

/* ------------------------------- Formatting ------------------------------ */
export const fmtNum = (n) => new Intl.NumberFormat("en-US").format(n);
export const fmtDate = (iso, lang = "ar") => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    day: "2-digit", month: "short", year: "numeric", numberingSystem: "latn",
  }).format(d);
};
export const fmtDateTime = (iso, lang = "ar") => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = fmtDate(iso, lang);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${date} · ${time}`;
};
export const daysAgo = (iso) => {
  if (!iso) return "—";
  return Math.max(0, Math.round((Date.now() - new Date(iso)) / 86400000));
};
export const ageOf = (iso) => Math.round((Date.now() - new Date(iso)) / 86400000);
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const isoDaysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
