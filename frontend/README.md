# عَد ل · ADL — الواجهة الأمامية

واجهة عربية أولًا (RTL) لمنظومة تنسيق المساعدات الإنسانية، مبنية كتطبيق صفحة واحدة بدون أدوات بناء: HTML + CSS + JavaScript فقط، مقسّمة إلى ملفات منفصلة ومترابطة.

## التشغيل عبر npm

المشروع صار يدعم npm بشكل كامل، **وبدون أي اعتماديات أو `npm install`**:

```bash
cd adl
npm run dev          # ➜ http://localhost:3000
```

| الأمر | الوظيفة |
| --- | --- |
| `npm run dev` | يشغّل الخادم المحلي مع SPA fallback (المنفذ 3000، أو `PORT=8080 npm run dev`) |
| `npm start` | نفس `npm run dev` |
| `npm run preview` | معاينة نسخة الإنتاج (نفس الخادم) |
| `npm run build` | لا توجد خطوة بناء — يطبع تنبيهًا بأن المجلد الحالي هو مخرج النشر |

الخادم مكتوب في `server.mjs` باستخدام وحدات Node المدمجة فقط (`node:http`, `node:fs`)، لذلك `npm run dev` يعمل فورًا بلا `node_modules` وبلا إنترنت. لا يوجد `package-lock.json` ولا اعتماديات في `package.json`.

### اختياري — Vite مع التحديث اللحظي

لو حبيتِ HMR بدل الخادم البسيط:

```bash
npm i -D vite
npx vite            # يقرأ vite.config.mjs
```

### بدائل بدون npm إطلاقًا

- **Python:** `python3 server.py` (أو نقر مزدوج على `start.bat` في Windows / `./start.sh` في macOS وLinux)
- **VS Code:** إضافة **Live Server** ← زر يمين على `index.html`
- **نشر بدون build:** Netlify Drop أو Vercel أو Apache — ملفات `_redirects` و`vercel.json` و`.htaccess` مضمّنة

> فتح `index.html` بالنقر المزدوج مباشرة لا يعمل، لأن التطبيق يستخدم ES Modules وHistory API ويحتاج خادمًا بسيطًا (أي خادم من الأعلى يكفي).

## الربط بالواجهة الخلفية (Laravel + MySQL)

الواجهة تعمل الآن على بيانات حقيقية من `../backend` بدل البيانات الوهمية:

```bash
cd ../backend && php artisan serve     # الـ API على http://127.0.0.1:8000/api/v1
cd ../frontend && npm run dev          # الواجهة على http://localhost:3000
```

- عنوان الـ API: `<meta name="adl-api">` في `index.html`.
- `assets/js/api.js`: يرسل التوكن ويجدّده تلقائيًا.
- `assets/js/store.js`: يحمّل بيانات كل شاشة حسب دور المستخدم، ويحوّلها لنفس الشكل الذي تقرأه الصفحات من `data.js`.
- الدور يأتي من الحساب نفسه. أُزيل «تبديل الدور للعرض» لأن الخادم هو من يطبّق الصلاحيات.
- صفحة البداية (`/`) ما زالت تعرض أرقامًا توضيحية ثابتة، لأنها عامة وتظهر قبل تسجيل الدخول.

## الحساب التجريبي

كلمة المرور لكل الحسابات: **`demo1234`** (نفس الحسابات موجودة في قاعدة البيانات عبر `php artisan migrate --seed`)

| البريد | الدور |
| --- | --- |
| `heba@adl.ps` | مدير النظام (super_admin) |
| `layan@adl.ps` | مدير مؤسسة (org_admin) |
| `sami@adl.ps` | مراجع (reviewer) |
| `nour@adl.ps` | موظف ميداني (field_officer) |
| `mahmoud@adl.ps` | موظف توزيع (distribution_officer) |
| `rana@adl.ps` | مطّلع / مانح (viewer) |

تُحدَّد الصلاحيات من دور الحساب الذي يعيده الخادم؛ لا يوجد تبديل دور تجريبي من الواجهة.

## النشر على Vercel وGitHub Pages

- **Vercel:** اجعلي Root Directory هو `frontend`، وFramework Preset = Other، وBuild Command فارغًا أو `npm run build`، وOutput Directory = `.`. ملف `vercel.json` يتولى تحويل المسارات إلى `index.html`.
- **GitHub Pages:** يوجد Workflow في `.github/workflows/pages.yml` ينشر محتويات `frontend` كما هي. على GitHub اختاري Settings → Pages → Source: GitHub Actions. يستخدم التطبيق Hash Routing تلقائيًا على نطاق `github.io` لأن GitHub Pages لا يدعم SPA rewrites.
- **رابط Laravel API:** افتحي `frontend/assets/js/config.js` وتم ضبط رابط Render الحالي في `frontend/assets/js/config.js` على `https://adl-backend-80a1.onrender.com/api/v1`. إذا تغيّر عنوان الخدمة، حدّثي هذا السطر ثم أعيدي نشر الواجهة. لا تضعي مفاتيح أو كلمات مرور في هذا الملف.
- **CORS على Render:** حدّثي متغير `FRONTEND_ORIGINS` ليحتوي Origin الخاص بدومين Vercel وOrigin الخاص بـ GitHub Pages (بدون مسارات أو `/` في النهاية)، ثم أعيدي نشر خدمة Laravel.
- **Render المجاني:** قد ينام بعد فترة خمول، لذلك أول طلب بعد الخمول قد يتأخر. التحميل المتوازي في الواجهة يقلل زمن الانتظار الناتج عن طلبات API المتتابعة، لكنه لا يلغي وقت إيقاظ الخدمة.

> لا يمكن للواجهة استخدام `127.0.0.1` في الإنتاج؛ هذا العنوان يشير إلى جهاز الزائر نفسه. إذا لم يُضبط `ADL_API_URL` فستبقى الصفحات العامة ظاهرة، لكن تسجيل الدخول والبيانات الحية لن تتصل بالخادم.

## بنية الملفات

```
adl/
├─ index.html                  نقطة الدخول (روابط CSS/JS مطلقة + <base href="/">)
├─ package.json                أوامر npm (بدون أي اعتماديات)
├─ server.mjs                  خادم Node بلا اعتماديات (npm run dev)
├─ server.py                   نفس الخادم بـ Python (بديل بدون npm)
├─ vite.config.mjs             اختياري لمن يريد Vite/HMR
├─ start.bat / start.sh        تشغيل بنقرة مزدوجة
├─ _redirects / vercel.json / .htaccess   إعدادات النشر (SPA fallback)
├─ README.md
└─ assets/
   ├─ img/logo.png, favicon.png
   ├─ css/
   │  ├─ tokens.css            ألوان، مقاسات خط، مسافات، أنصاف أقطار، ظلال
   │  ├─ base.css              تهيئة، طباعة، أدوات مساعدة، شبكات، استجابة
   │  ├─ layout.css            الهيكل: شريط جانبي، شريط علوي، تنقّل عام، شاشات الدخول
   │  ├─ components.css        أزرار، حقول، بطاقات، KPI، جداول، شرائح، نوافذ، رسوم، خريطة
   │  └─ screens.css           أنماط خاصة: الواجهة التعريفية، المقارنة، الجدولة، الحالات
   └─ js/
      ├─ app.js                الهيكل، التنقّل، حماية المسارات حسب الدور
      ├─ router.js             موجّه History API بمعاملات واستعلامات
      ├─ i18n.js               قاموس عربي/إنجليزي + تبديل الاتجاه تلقائيًا
      ├─ data.js               بيانات وهمية، محرك الأولوية، المصادقة التجريبية
      ├─ ui.js                 مكوّنات واجهة، أيقونات SVG، رسوم، تصدير CSV
      └─ pages/                13 وحدة تغطي الشاشات S01–S31
         welcome · auth · dashboard · households · aid · distributions ·
         duplicates · priority · coverage · notifications · reports ·
         admin · states
```

كل صفحة تصدّر `render(ctx)` تُعيد HTML، و`mount(root, ctx)` تربط التفاعلات — بلا أي إطار عمل.

## خريطة الشاشات

| # | الشاشة | المسار | الملف |
| --- | --- | --- | --- |
| S01 | الواجهة التعريفية | `/` | `pages/welcome.js` |
| S02 | تسجيل الدخول | `/login` | `pages/auth.js` |
| S03 | طلب وصول لمؤسسة | `/access-request` | `pages/auth.js` |
| S04 | تفعيل الحساب | `/activate-account` | `pages/auth.js` |
| S05 | نسيت كلمة المرور | `/forgot-password` | `pages/auth.js` |
| S06 | إعادة تعيين كلمة المرور | `/reset-password` | `pages/auth.js` |
| S07 | لوحة التحكم | `/dashboard` | `pages/dashboard.js` |
| S08 | سجل الأسر | `/households` | `pages/households.js` |
| S09 | تسجيل أسرة (5 خطوات) | `/households/new` | `pages/households.js` |
| S10 | ملف الأسرة | `/households/H-10241` | `pages/households.js` |
| S11 | سجل المساعدات | `/aid` | `pages/aid.js` |
| S12 | برامج التوزيع | `/distributions` | `pages/distributions.js` |
| S13 | إنشاء برنامج توزيع | `/distributions/new` | `pages/distributions.js` |
| S14 | الأسر المقترحة وجدولة المواعيد | `/distributions/d1/schedule` | `pages/distributions.js` |
| S15 | توزيع اليوم | `/distributions/d1/today` | `pages/distributions.js` |
| S16 | مراجعة التكرار | `/duplicates` | `pages/duplicates.js` |
| S17 | مقارنة سجلين | `/duplicates/dup-1` | `pages/duplicates.js` |
| S18 | قائمة الأولويات | `/priority` | `pages/priority.js` |
| S19 | تفصيل مؤشر الأولوية | `/priority/H-10241` | `pages/priority.js` |
| S20 | خريطة التغطية | `/coverage` | `pages/coverage.js` |
| S21 | الإشعارات والقوالب | `/notifications` | `pages/notifications.js` |
| S22 | التقارير والتحليلات | `/reports` | `pages/reports.js` |
| S23 | إدارة المؤسسات | `/admin/organizations` | `pages/admin.js` |
| S24 | المستخدمون والأدوار | `/admin/users` | `pages/admin.js` |
| S25 | المناطق | `/admin/regions` | `pages/admin.js` |
| S26 | أوزان الأولوية | `/admin/priority-weights` | `pages/admin.js` |
| S27 | سجل التدقيق | `/admin/audit-logs` | `pages/admin.js` |
| S28 | الإعدادات | `/admin/settings` | `pages/admin.js` |
| S29 | لا تملك صلاحية (403) | `/403` | `pages/states.js` |
| S30 | الصفحة غير موجودة (404) | `/404` | `pages/states.js` |
| S31 | انتهت الجلسة | `/session-expired` | `pages/states.js` |

## نظام التصميم

| العنصر | القيمة |
| --- | --- |
| اللون الأساسي | `#035966` (وأفتح `#0e7a89`) |
| اللون الثانوي (ذهبي رملي) | `#D5B177` |
| الخلفية | `#F7F7F7` |
| خطر / تحذير / نجاح | `#C62828` / `#ED8C00` / `#2E7D32` |
| نصف القطر | `8px` (وبطاقات `12–16px`) |
| الخطوط | IBM Plex Sans Arabic للعربية، Inter للاتينية |
| الاتجاه | RTL افتراضيًا، تبديل تلقائي إلى LTR عبر زر اللغة |

الواجهة تستخدم خصائص CSS المنطقية (`inset-inline`, `margin-inline`) لذا ينعكس التخطيط كاملًا عند التبديل إلى الإنجليزية.

## قواعد العمل المطبّقة في الواجهة

- **ستة أدوار** بنطاق وصول محدد؛ أي محاولة دخول لمسار خارج الصلاحية تُظهر شاشة 403 داخل الهيكل.
- **لا تسجيل عام مفتوح**: الوصول عبر دعوة من مدير المؤسسة أو طلب وصول يخضع للمراجعة.
- **لا دمج أو حذف تلقائي**: كل قرار في شاشة المقارنة يتطلب ملاحظة سبب إلزامية، وتُسجَّل في سجل التدقيق.
- **مؤشر الأولوية للترتيب فقط**: يظهر تفصيل العوامل والأوزان، وأي تجاوز يدوي يُسجَّل باسم صاحبه وسببه؛ ولا يستبعد أي أسرة.
- **إخفاء المعرّفات الحساسة** (رقم الهوية/الهاتف) مع إمكانية الكشف للمصرّح لهم.
- **الرسائل النصية محاكاة** وموسومة بوضوح في MVP.
- **عرض المانحين مجمّعًا فقط** في التقارير والخريطة.

## ملاحظات تنفيذية

- شاشات النظام الداخلية تقرأ البيانات من Laravel API؛ الصفحة التعريفية تستخدم أرقامًا توضيحية عامة. تُحمّل الخطوط من Google Fonts.
- الرسوم البيانية (خطي، أعمدة، دونات، مؤشر أولوية) مرسومة بـ SVG داخل `ui.js` بلا مكتبات.
- الجداول الطويلة تدعم التمرير الأفقي على الشاشات الصغيرة، وشريط KPI يتحول إلى شبكة عمودين.
- التصدير إلى CSV متاح في سجل الأسر وسجل المساعدات والتقارير وسجل التدقيق.

## معاينات

مجلد `docs/` يحتوي صورًا للواجهات الرئيسية:

- `docs/preview-welcome.png` — الواجهة التعريفية (S01)
- `docs/preview-dashboard.png` — لوحة التحكم (S07)
- `docs/preview-coverage.png` — خريطة التغطية (S20)
