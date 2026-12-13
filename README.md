# عافية — Afia Hospital

نظام إدارة مستشفى كامل لتطبيق ويندوز، مبني بـ **Electron + React + SQLite**، يعمل بالعربي والإنجليزي مع دعم كامل للاتجاه من اليمين لليسار (RTL)، ويعمل **أوفلاين** بدون إنترنت.

Afia is a complete hospital management system for Windows (Electron + React + SQLite), bilingual Arabic/English with full RTL support, fully offline.

![لوحة التحكم](docs/screenshots/01-dashboard.png)

---

## المميزات

**لوحة تحكم حية** — إشغال الأسرّة، منتظرو الطوارئ، دخول وخروج اليوم، تحصيل اليوم، المستحقات، تنبيهات تحتاج تصرف، وآخر الحركات.

**الأقسام والأسرّة** — 8 أقسام و82 سرير، وحالات: متاح / مشغول / تنظيف / محجوز / صيانة. شاشة إشغال منفصلة للعرض على تلفزيون تتحدث كل 30 ثانية.

**الدخول والخروج** — حجز سرير لمريض، نقل بين الأسرّة، خروج بملخص. بعد الخروج يتحول السرير إلى «تنظيف» تلقائيًا.

**الطوارئ** — طابور فرز بخمس درجات خطورة، وقت انتظار محسوب لحظيًا، تعيين طبيب، بدء العلاج، تحويل لدخول، خروج.

**الأطباء والشيفتات** — جدول ورديات أسبوعي (صباحي / مسائي / ليلي / راحة) يتعدل بضغطة على الخانة ويُحفظ فورًا.

**الأوامر الطبية والتمريض** — أوامر (دواء / تحليل / أشعة / إجراء / تمريض) بأولويات (عادي / مستعجل / STAT)، مهام تمريض بالمواعيد، سجل إعطاء الدواء، وتسجيل علامات حيوية.

**الفواتير والتأمين** — بنود الفاتورة، الدفعات، حصة التأمين وحصة المريض، شركات تأمين بنسب تغطية قابلة للتعديل.

**التقارير** — إشغال، حركة يومية، إيرادات، طوارئ، أطباء، أسرّة، فواتير، وخروج — وكل تقرير يُصدَّر **CSV** (بـ UTF-8 يفتح عربي في Excel) و**PDF**.

---

## التشغيل

```bash
npm install        # يبني better-sqlite3 لنسخة Electron تلقائيًا
npm run build      # يبني الواجهة
npm start          # يشغل التطبيق
```

بناء ملفات ويندوز:

```bash
npm run dist:win
```

ينتج في `release/`:
- `Afia-Hospital-Setup-1.0.0-x64.exe` (مثبّت NSIS)
- `Afia-Hospital-Portable-1.0.0-x64.exe` (نسخة محمولة)

الريبو فيه workflow جاهز على GitHub Actions (`.github/workflows/build-windows.yml`) يبني الاتنين على tag من نوع `v*` ويرفعهم على الـRelease.

## البيانات

قاعدة بيانات SQLite حقيقية تُنشأ أول تشغيل في:
`%APPDATA%\Afia Hospital\afia-hospital.db`

ومعاها بيانات تشغيل تجريبية واقعية (64 مريض، 79 حالة دخول، 19 زيارة طوارئ، 222 أمر طبي، 40 فاتورة، 112 وردية) عشان البرنامج يبان شغال من أول ثانية.

## البنية

```
electron/main.js      النافذة، IPC، تصدير PDF (printToPDF) و CSV (حفظ بترميز UTF-8)
electron/preload.js   جسر آمن (contextBridge) — لا وصول لـ Node من الواجهة
electron/db.js        مخطط SQLite + البيانات الأولية
electron/queries.js   كل الاستعلامات والعمليات على القاعدة (SQL حقيقي)
src/                  واجهة React: 9 شاشات + مكونات + ترجمة AR/EN
test/e2e.cjs          اختبار ضغط حقيقي على الشاشات (Playwright + Electron)
```

## التحقق

البرنامج اتجرب بالضغط على الشاشات مش بالصور: سكربت `test/e2e.cjs` يفتح التطبيق الحقيقي، يحجز سرير، يعمل خروج، يسجل زيارة طوارئ ويبدأ علاجها، يكتب أمر طبي STAT، يعطي جرعة من شاشة التمريض، يسجل علامات حيوية، يسدد فاتورة، يغيّر وردية في الجدول، ويصدّر CSV و PDF — ويتأكد إن الأرقام في القاعدة اتغيرت فعلًا.

## ملاحظات

- التطبيق **غير موقّع** (unsigned)، فويندوز هيظهر تحذير SmartScreen مرة واحدة: More info ← Run anyway.
- نافذة الحفظ اليدوي لـ CSV/PDF لم تُختبر على ويندوز هنا (مسار الحفظ نفسه مُختبر تلقائيًا).
- الطباعة على طابعة ورقية لم تُختبر.

---

## English summary

Afia is an offline hospital management desktop app: live dashboard, 8 wards / 82 beds with an occupancy wall, admissions with transfer and discharge, a 5-level triage ER queue, doctors and a weekly shift rota, physician orders with a nursing administration log and vitals, invoices with insurance split and payments, and eight reports exportable to CSV and PDF. Arabic and English UI with proper RTL, all data in a real SQLite database.

## Screens

| | |
|---|---|
| ![Bed board](docs/screenshots/02-bed-board.png) | ![Occupancy wall](docs/screenshots/03-occupancy-wall.png) |
| ![Emergency](docs/screenshots/05-emergency.png) | ![Nursing](docs/screenshots/07-nursing.png) |
| ![Billing](docs/screenshots/08-billing.png) | ![Reports](docs/screenshots/12-reports.png) |
| ![Rota](docs/screenshots/11-rota.png) | ![English UI](docs/screenshots/14-dashboard-english.png) |


## لقطات مختارة | Screenshots

الصور التالية مأخوذة من بيانات تجريبية.

![لوحة التحكم](screenshots/01-dashboard.png)
*لوحة المستشفى ومؤشرات التشغيل.*

![لوحة الأسرّة](screenshots/02-bed-board.png)
*حالة الأسرّة والأقسام.*

![عرض الإشغال](screenshots/03-occupancy-wall.png)
*عرض إشغال الأسرّة.*

![الطوارئ](screenshots/05-emergency.png)
*طابور الطوارئ وحالات الفرز.*

![التمريض](screenshots/07-nursing.png)
*مهام التمريض ومتابعة الأوامر.*

![الفواتير](screenshots/08-billing.png)
*الفواتير والتحصيل.*

![التقارير](screenshots/12-reports.png)
*تقارير المستشفى.*

![لوحة التحكم بالإنجليزية](screenshots/14-dashboard-english.png)
*لوحة التحكم باللغة الإنجليزية.*
