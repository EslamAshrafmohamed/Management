# نظام حجز مواعيد (Campus Booking System)

مشروع جامعي بسيط يوضح ربط **نمذجة الأعمال (BPMN/EPC/EA)** بتطبيق ويب صغير (MVP).

الفكرة: طالب يحجز موعد/مورد (مكتبة جامعية أو عيادة)، الموظف يراجع الطلب، والنظام يؤكد أو يرفض الحجز.

## هيكل المشروع

```text
booking-system-ea/
├── README.md
├── docs/
│   ├── bizagi/        # BPMN (عملية الحجز) - ملفات ولقطات
│   ├── aris/          # EPC / Value Chain (المنظور التنظيمي)
│   ├── ea/            # UML/Architecture (Use Case, Class, Component)
│   ├── lucidchart/    # ERD / Sequence Diagram
│   └── visio/         # Deployment / Network Diagram
└── src/
    ├── index.html     # واجهة المستخدم
    ├── styles.css     # التنسيق
    ├── app.js         # منطق الحجز (حفظ/عرض/تأكيد/إلغاء)
    └── data.json      # بيانات أولية نموذجية
```

## ربط الرسومات بالكود (Traceability)

| الأداة | المخطط | ما يمثله في النظام |
|---|---|---|
| Bizagi | BPMN: حجز موعد (Lanes: طالب، موظف، نظام) | تدفق `app.js`: إنشاء طلب → مراجعة الحالة → تأكيد/رفض |
| ARIS | EPC / Value Chain | ربط العملية بالأقسام (الطالب/الموظف) والبيانات (سجل الحجوزات) |
| Enterprise Architect | Use Case + Component/Class | حالات الاستخدام (حجز، عرض، إلغاء) ومكونات `UI -> Booking Logic -> Storage` |
| Lucidchart | ERD / Sequence | كيان الحجز `Booking` وتسلسل طلب الحجز من الواجهة للتخزين |
| Visio | Deployment/Network | نشر مبسط: متصفح المستخدم ↔ صفحة ويب ↔ LocalStorage (كنموذج أولي) |

## النموذج الأولي (MVP)

الواجهة في `src/` تدعم:
- إنشاء حجز (الاسم، الرقم الجامعي، النوع، التاريخ/الوقت).
- عرض قائمة الحجوزات.
- تغيير الحالة: **مؤكد / مرفوض / قيد المراجعة**.
- حذف حجز.
- حفظ البيانات محليًا في `localStorage` (مع بيانات أولية من `data.json` كنموذج).

## التشغيل محليًا

1. افتح المجلد في VS Code.
2. شغّل `src/index.html` مباشرة في المتصفح، أو استخدم امتداد Live Server.
3. جرّب إضافة حجز وتغيير حالته.

> ملاحظة: النموذج يستخدم `localStorage` للتبسيط. يمكن لاحقًا استبداله بـ API وقاعدة بيانات حقيقية بنفس نموذج البيانات.

## إدارة النسخ (Git/GitHub)

مقترح لرفع المشروع:

```bash
git init
git add .
git commit -m "Initial project structure and booking MVP"
git branch -M main
git remote add origin <YOUR_REPO_URL>
git push -u origin main
```

اقتراح Commits منظمة:
- `docs: add BPMN/ARIS/EA/Lucidchart/Visio artifacts`
- `feat: add booking MVP (HTML/CSS/JS)`
- `docs: update README with diagram-to-code mapping`

## بيانات الحجز (نموذج)

```json
{
  "id": "B-001",
  "name": "Student Name",
  "studentId": "2026001",
  "service": "Library Study Room",
  "date": "2026-12-20",
  "time": "10:00",
  "status": "pending"
}
```

## الهدف الأكاديمي

إظهار فهم كامل لدورة بسيطة:
**تحليل العملية → نمذجة → تصميم معماري → تنفيذ MVP → توثيق وتتبع على GitHub**.
