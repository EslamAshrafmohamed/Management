# فهرس الوثائق والمخططات

هذا المجلد يجمع مخرجات النمذجة التي تشرح نظام حجز مواعيد الحرم الجامعي (مكتبة / عيادة)، ويربطها بتطبيق MVP في `src/`.

كل مجلد فرعي يحتوي على `README.md` يوضح مصدر المخطط، خطوات التوليد أو التصدير، وكيفية إعادة الرسم عند الحاجة. الملفات أدناه هي **المخرجات المتوقعة** لكل أداة؛ وجود الملف المصدر بجانب الصورة يسمح بتعديل المخطط لاحقًا.

## نظرة عامة

| المجلد | الأداة | المنظور | المخرجات |
|---|---|---|---|
| [`bizagi/`](bizagi/README.md) | Bizagi Modeler | تدفق العملية (BPMN) | `booking-process.bpmn`, `booking-process.png` |
| [`aris/`](aris/README.md) | ARIS | المنظور التنظيمي (Value Chain / EPC) | `value-chain.*`, `booking-epc.*` |
| [`ea/`](ea/README.md) | Enterprise Architect | البنية والتصميم (UML) | `use-case.*`, `class-diagram.*`, `component-diagram.*` |
| [`lucidchart/`](lucidchart/README.md) | Lucidchart | البيانات والتسلسل | `erd.*`, `sequence-booking.*` |
| [`visio/`](visio/README.md) | Microsoft Visio | النشر والشبكة | `deployment-mvp.*`, `deployment-future.*` |

## 1) Bizagi — عملية الحجز (BPMN)

- المصدر: [`bizagi/booking-process.bpmn`](bizagi/booking-process.bpmn)
- التصدير للعرض: [`bizagi/booking-process.png`](bizagi/booking-process.png)
- المحتوى: Pool واحد بثلاثة مسارات (طالب، موظف، نظام)، بداية بطلب الحجز، بوابة "الموعد متاح؟"، ونهايتان (مؤكد / مرفوض).
- الربط بالكود: إنشاء الطلب وحالات `pending / confirmed / rejected` في `src/booking-core.js` و`src/app.js`.

## 2) ARIS — المنظور التنظيمي

- سلسلة القيمة: [`aris/value-chain.png`](aris/value-chain.png) — الملف المصدر القابل للتعديل في المجلد نفسه.
- مخطط EPC: [`aris/booking-epc.png`](aris/booking-epc.png) — الملف المصدر القابل للتعديل في المجلد نفسه.
- المحتوى: ربط الأنشطة (استقبال الطلب، فحص التوفر، الاعتماد، المتابعة) بالمسؤولين والبيانات (سجل الحجوزات).
- الربط بالكود: نفس تسلسل الخطوات الذي تنفذه واجهة الحجز ومنطقها.

## 3) Enterprise Architect — UML والبنية

- حالات الاستخدام: [`ea/use-case.png`](ea/use-case.png)
- مخطط الأصناف: [`ea/class-diagram.png`](ea/class-diagram.png)
- مخطط المكونات: [`ea/component-diagram.png`](ea/component-diagram.png)
- المحتوى: الفاعلان Student و Staff، الكيان `Booking`، ومكونات `UI → Booking Logic → Storage`.
- الربط بالكود: المكونات تقابل ملفات `src/` مباشرة، و`Booking` يقابل حقول `data.json`.

## 4) Lucidchart — ERD وتسلسل الحجز

- مخطط الكيانات: [`lucidchart/erd.png`](lucidchart/erd.png)
- مخطط التسلسل: [`lucidchart/sequence-booking.png`](lucidchart/sequence-booking.png)
- المحتوى: جدول `Booking` بمفاتيحه وحقوله، وتسلسل الإرسال من الواجهة إلى التخزين ثم تحديث الحالة.
- الربط بالكود: الحقول تطابق `data.json`، والتسلسل يطابق أحداث النموذج وأزرار تغيير الحالة.

## 5) Visio — النشر

- نشر MVP: [`visio/deployment-mvp.png`](visio/deployment-mvp.png)
- نشر مستقبلي: [`visio/deployment-future.png`](visio/deployment-future.png)
- المحتوى: متصفح المستخدم ↔ استضافة ملفات ثابتة ↔ `localStorage` في MVP، ثم إضافة API وقاعدة بيانات في النسخة الموسعة.
- الربط بالكود: يفسر لماذا لا يحتاج MVP إلى خادم خلفي.

## التتبع (Traceability)

جدول التتبع الرئيسي موجود في [`README.md`](../README.md#ربط-الرسومات-بالكود). عند تغيير أي سلوك في الحجز، حدّث الجدول والمخطط المتأثر معًا حتى تبقى الوثائق مطابقة للكود.

## طرق العرض السريعة

| الامتداد | طريقة الفتح |
|---|---|
| `.bpmn` | Bizagi Modeler أو أي محرر BPMN 2.0 |
| `.drawio` | [diagrams.net](https://app.diagrams.net) |
| `.puml` | PlantUML (امتداد VS Code أو الخادم) |
| `.mmd` | Mermaid Live Editor أو امتداد Mermaid في VS Code |
| `.png` / `.pdf` | أي عارض صور أو PDF |

## قواعد التحديث

- أبقِ اسم الملف المصدر واسم التصدير متطابقين (`booking-process.bpmn` ↔ `booking-process.png`).
- صدّر الصور بدقة كافية للقراءة داخل تقرير المشروع.
- لا تضع بيانات شخصية حقيقية في أمثلة المخططات؛ استخدم بيانات وهمية.
