# عَدل | ADL — الواجهة الخلفية (Laravel 13 · MySQL / PostgreSQL + PostGIS · Redis · Python AI)

تنفيذ لوثيقة المتطلبات SRS v1.0 كـ REST API موحّد تحت `/api/v1`، والواجهة الأمامية في `../frontend` مربوطة به بالكامل (انظر «ربط الواجهة الأمامية» أدناه).

## التشغيل محليًا (WAMP / MySQL 8)

```bash
cd backend
composer install
cp .env.example .env && php artisan key:generate
# أنشئ قاعدة البيانات: CREATE DATABASE adl CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
php artisan migrate --seed          # بيانات تجريبية: ~400 أسرة بأفرادها، 8 مناطق، 6 مؤسسات، 6 برامج توزيع
php artisan serve                   # http://127.0.0.1:8000/api/v1
XDEBUG_MODE=off php artisan test    # 42 اختبارًا
```

حجم البيانات التجريبية: `ADL_SEED_HOUSEHOLDS=5000 php artisan migrate:fresh --seed` (حجم اختبار SRS، يأخذ عدة دقائق).

### حسابات العرض (كلمة المرور لكلها `demo1234`)

نفس حسابات الواجهة الأمامية في `../frontend`:

| الدور | البريد |
|---|---|
| مدير النظام `sys_admin` | heba@adl.ps |
| مدير مؤسسة `org_admin` | layan@adl.ps |
| مراجع `reviewer` | sami@adl.ps |
| موظف ميداني `field` | nour@adl.ps (غزة، خان يونس) · omar@adl.ps |
| موظف توزيع `distribution` | mahmoud@adl.ps |
| مراقب / مانح `viewer` | rana@adl.ps |
| حساب معطّل / مدعو | khaled@adl.ps · duaa@adl.ps |

المعرّفات بصيغة الواجهة نفسها: الأسر `H-10241…`، والمناطق `gaza, jabalia, khanyounis…`، والمؤسسات `org-prcs…`، وبرامج التوزيع `P-201…P-206`، وقوالب الرسائل `T-1…T-5`.

## الاستجابة والمصادقة

- كل استجابة: `{ "data": ..., "meta": {...}, "error": null }`، والخطأ: `{ "data": null, "error": { "code", "message", "details" } }` برسائل عربية.
- القوائم المرقّمة: `data` = الصفوف، `meta` = `{ total, page, pageSize, lastPage }`.
- `POST /auth/login` يعيد `accessToken` (صالح 15 دقيقة) يُرسل كـ `Authorization: Bearer ...`، و Refresh Token (7 أيام) في Cookie `adl_refresh` من نوع HttpOnly. `POST /auth/refresh` يدوّره.
- قفل الحساب 15 دقيقة بعد 5 محاولات فاشلة، و10 محاولات دخول/دقيقة لكل IP، و100 طلب/دقيقة لكل مستخدم.

## ربط الواجهة الأمامية (`../frontend`)

```bash
# الطرفية 1: الخلفية
cd backend && php artisan serve          # http://127.0.0.1:8000
# الطرفية 2: الواجهة (بدون أي تثبيت)
cd frontend && npm run dev               # http://localhost:3000
```

- عنوان الـ API في `frontend/index.html`: `<meta name="adl-api" content="http://127.0.0.1:8000/api/v1">`.
- عنوان الواجهة يجب أن يكون في `FRONTEND_ORIGINS` في `.env` (من أجل CORS). الافتراضي يشمل `localhost:3000` و`localhost:5173` ورابط Vercel.
- `frontend/assets/js/api.js`: عميل HTTP يرسل التوكن ويجدّده تلقائيًا عند 401، فإذا فشل التجديد يحوّل المستخدم إلى `/session-expired`.
- `frontend/assets/js/store.js`: يحمّل لكل شاشة ما تحتاجه فقط، وحسب صلاحيات الدور، ويحوّل البيانات إلى الشكل الذي تقرأه الصفحات (`HOUSEHOLDS`, `AID_RECORDS`, …). فيه أيضًا كل عمليات الكتابة (`actions`).

| الشاشة | المسارات المستخدمة |
|---|---|
| الدخول / الخروج | `POST /auth/login`, `/auth/refresh`, `/auth/logout` |
| سجل الأسر / ملف الأسرة | `GET /households`, `GET /households/{id}`, `GET /households/{id}/audit`, `PATCH /households/{id}` |
| تسجيل أسرة | `POST /households/check-duplicate` في الخطوة 5، ثم `POST /households` (`confirmNew: true`) |
| المساعدات | `GET /aid-records`, `POST /aid-records` (409 `RECENT_SAME_AID` ← تأكيد ← `confirm: true`), `POST /aid-records/{id}/cancel` |
| برامج التوزيع | `GET/POST/PATCH /distributions`, `GET /{id}/suggested`, `POST /{id}/schedule` + `/{id}/approve` |
| توزيع اليوم | `GET /distributions/{id}/today`, `POST /appointments/{id}/attend`, `POST /appointments/{id}/missed` |
| التكرارات | `GET /duplicates?status=all`, `POST /duplicates/{id}/merge`, `POST /duplicates/{id}/reject` |
| الأولويات | بيانات الأسر (التفصيل محسوب في الخادم)، `POST /households/{id}/priority/override` |
| التغطية / التقارير / اللوحة | `GET /coverage?from=&aidType=&org=`, `GET /reports/dashboard` |
| الإشعارات | `GET/POST/PUT /notification-templates`, `GET /notifications`, `POST /notifications/{id}/resend` |
| الإدارة | `/organizations` (+`/toggle`), `/users`, `POST/PATCH /regions`, `/admin/priority-weights`, `/audit-logs` |

**تحويل القيم** (في `store.js`): تتبع الخلفية معادلة SRS §10.2 وقيمها، والواجهة تعرض تسميات أكثر:
- **السكن:** خيمة/مركز إيواء ← `tent`، مستضاف ← `displaced_host`، متضرر/مستأجر ← `rented_damaged`، مملوك ← `owned_safe`.
- **شدة الاحتياج:** منخفضة/متوسطة/مرتفعة/حرجة ← 2/3/4/5.
- **الدخل:** بلا دخل ← 0، ضعيف جدًا ← 300، ضعيف ← 800، متوسط ← 1500 شيكل.
- **الأدوار:** `super_admin`↔`sys_admin`، `field_officer`↔`field`، `distribution_officer`↔`distribution`.

## كيف تتحقق متطلبات SRS

| المتطلب | التنفيذ |
|---|---|
| FR-03 الصلاحيات والنطاق | `role:` middleware على كل مسار (مصفوفة §9.4)، ثم `Household::visibleTo()` يقيّد النتائج. الموظف الميداني يرى مناطقه فقط، ومدير المؤسسة مناطق مؤسسته، والمراقب أرقامًا مجمّعة فقط |
| FR-08/09 البحث العربي | `ArabicNormalizer` (أ/إ/آ، ة/ه، ى/ي، التشكيل، "عبد ال") وعمود `head_name_norm`، وعلى PostgreSQL بحث تقريبي بـ `pg_trgm`. الهوية والهاتف بحث دقيق عبر HMAC |
| FR-16..20 كشف التكرار | خدمة Python `/match` أولًا، ثم نفس القواعد بـ PHP إن تعطلت (§10.5). لا دمج تلقائي، والزوج المرفوض لا يعود. الفحص الشامل يعمل في الخلفية بعد الإنشاء والتعديل والاستيراد |
| FR-21..24 مؤشر الأولوية | المعادلة والأوزان §10.2، مع التفصيل ونسخة الأوزان. إعادة الحساب بعد تعديل الأوزان تعمل في الخلفية. التجاوز بسبب إلزامي وتاريخ انتهاء |
| FR-25..28 التغطية | المخدومة ÷ المسجلة، مخزّنة 15 دقيقة وتُلغى فورًا مع كل تسليم أو تسجيل (§11.1). تُخفى المناطق الأقل من 5 أسر للمراقبين. اللوحة مخزّنة بالطريقة نفسها |
| §11.2 الجغرافيا | `GET /regions/locate?lat=&lng=`، و`GET /regions/{id}/geojson`. على PostGIS: أعمدة `geometry` مع GiST، و`ST_Contains`، و`ST_SimplifyPreserveTopology` |
| FR-29..32 المواعيد | توليد الفترات، توزيع جشع، قائمة انتظار، اعتماد قبل الإرسال، تأكيد الاستلام أو الغياب |
| §11.4 الإشعارات | `SmsProvider` + `MockSmsProvider` عبر قائمة Redis بثلاث محاولات، و**تذكير تلقائي قبل الموعد بـ 24 ساعة** (`adl:send-reminders` كل ساعة، مرة واحدة لكل موعد) |
| US-01 الجلسة | رمز 15 دقيقة، ورمز تجديد 7 أيام يُستبدل عند كل استخدام، و**تنتهي الجلسة بعد 30 دقيقة دون نشاط** (`SESSION_IDLE`) |
| «نسيت كلمة المرور» والدعوة | `POST /auth/forgot-password` (الرد نفسه سواء وُجد البريد أم لا)، و`POST /auth/reset-password`، ورابط تفعيل بالبريد للمدعوين. الشروط: 10 أحرف، حروف كبيرة وصغيرة، رقم، رمز. تغيير كلمة المرور يُنهي كل الجلسات |
| FR-35 / NFR-18 التدقيق | إضافة فقط: النموذج يرفض التعديل، وTriggers في MySQL وPostgreSQL، وعلى PostgreSQL يُسحب من `adl_app` حق UPDATE/DELETE/TRUNCATE. **لا يُكتب فيه أي اسم أو بيانات شخصية** |
| NFR-02 التشفير | الهوية والهاتف مشفّران (AES-256) مع أعمدة HMAC للبحث |
| NFR-08 الأرشفة والحذف | أرشفة غير النشط بعد 24 شهرًا. و`DELETE /households/{id}` يحذف البيانات الشخصية نهائيًا بطلب الأسرة، وتبقى سجلات المساعدة مجهولة لصحة الإحصاءات |
| §10.4 العدالة | `GET /reports/fairness?month=` يقارن نسبة الخدمة بمتوسط الأولوية حسب المنطقة والجنس وحجم الأسرة والسكن، ويعلّم الفئات المتأخرة. لقطة شهرية مجدولة (`adl:fairness-report`) |
| §10.4 إيقاف الطوارئ | `GET/PUT /admin/automation`: إيقاف كشف التكرار، أو الأولوية، أو الاقتراحات، أو الرسائل، أو خدمة Python. يعود العمل يدويًا ويُسجَّل السبب |
| §10.4 قابلية الاعتراض | `POST /households/{id}/reassessment`، ثم يبت المراجع عبر `POST /reassessments/{id}/resolve` ويُعاد حساب المؤشر |
| FR-11 الاستيراد | Excel (.xlsx) وCSV، مع معاينة الأخطاء والتشابه لكل صف قبل الحفظ |
| التوثيق | Swagger/OpenAPI تلقائي على `/docs/api` (وJSON على `/docs/api.json`)، مفتوح محليًا فقط إلا إن كان `ADL_PUBLIC_DOCS=true` |

## الخدمات المساعدة

```powershell
php artisan queue:work --tries=3          # يعالج الرسائل وفحص التكرار وإعادة الحساب (Redis)
php artisan schedule:work                 # المهام المجدولة: إعادة الحساب، التذكير، الأرشفة، تقرير العدالة
..\ai-service\start.ps1                   # خدمة الذكاء الاصطناعي على 127.0.0.1:8001
```

## الاختبارات

| النوع | الأمر | النتيجة |
|---|---|---|
| وحدة وتكامل (PHP) | `XDEBUG_MODE=off php artisan test` | 45 اختبارًا ناجحًا (الـ 43 الأولى جُرّبت أيضًا على PostgreSQL) |
| خدمة Python | `ai-service\.venv\Scripts\python -m pytest` | 6 ناجحة |
| الأداء (k6) | `../tests/load` | انظر README هناك، **NFR-09 لم يتحقق على جهاز التطوير** |
| الأمان (OWASP ZAP) | `../tests/security` | انظر README هناك |

## PostgreSQL 16 + PostGIS

**التطبيق يعمل الآن على PostgreSQL 16 + PostGIS 3.7** (أُعدّ في 3 ديسمبر 2026 عبر `scripts/setup-postgres.ps1`).
- الـ API يتصل بالمستخدم `adl_app` محدود الصلاحيات، والترحيلات تعمل بالمستخدم `adl_owner`.
- ممنوع على `adl_app` تعديل سجل التدقيق أو حذفه أو تفريغه، وجرى التحقق من ذلك فعليًا.

```powershell
php artisan adl:migrate-pg --fresh --seed   # إعادة إنشاء الجداول والبيانات التجريبية (استخدمه دائمًا بدل migrate:fresh)
```

**تنبيه:** `migrate:fresh` العادي، ومثله تشغيل الاختبارات على قاعدة `adl`، يعيد إنشاء الجداول دون سحب الصلاحيات من سجل التدقيق. أعد بعده تشغيل `adl:migrate-pg`.

**التحقق على PostgreSQL:**
- 43/43 اختبارًا.
- 211 فحصًا حيًا.
- `ST_Contains` و`ST_AsGeoJSON` مع الفهارس المكانية (GiST).
- البحث التقريبي بـ `pg_trgm`.
- ملء موقع الأسرة تلقائيًا من الإحداثيات.

إعدادات MySQL السابقة ما زالت في `.env` كتعليقات، للرجوع إليها عند الحاجة.

## ملاحظات للإنتاج

- بعد أي تعديل على `.env` نفّذ `php artisan optimize:clear` (أو `optimize` في الإنتاج).
- `ADL_REFRESH_IN_BODY=false`، و HTTPS إلزامي (NFR-01)، و`APP_DEBUG=false`.
- `ADL_PII_HMAC_KEY` بمفتاح مستقل، و`FRONTEND_ORIGINS` و`FRONTEND_URL` لنطاق الواجهة، وإعداد SMTP لرسائل الاستعادة والدعوة. في التطوير `MAIL_MAILER=log`، فتُكتب الرسائل في `storage/logs`.
- `expose_php = Off` في php.ini، وتحديث PHP لآخر إصدار من فرع 8.4.
- خادم إنتاج حقيقي (Nginx + PHP-FPM أو Octane) ثم إعادة اختبار k6.
- المرحلة 2 من الوثيقة (OCR، نموذج تعلم آلي مدرَّب، PWA دون اتصال) غير منفّذة، وهذا حسب نطاق النسخة الأولية.
