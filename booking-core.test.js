"use strict";

/**
 * اختبارات منطق الحجز النقي (BookingCore) — Node.js built-ins فقط.
 * التشغيل: node --test tests/booking-core.test.js
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../src/booking-core.js");

// "الآن" المرجعي: 2026-12-18 الساعة 09:00 بالتوقيت المحلي (كما يفعل المنطق في parseSlot).
const NOW = new Date(2026, 11, 18, 9, 0, 0);

function makeBooking(overrides = {}) {
  return {
    id: "B-20261218-1001",
    name: "أحمد علي",
    studentId: "20261001",
    service: "Library Study Room",
    date: "2026-12-20",
    time: "10:00",
    note: "",
    status: "pending",
    createdAt: "2026-12-18T08:00:00.000Z",
    ...overrides,
  };
}

/* ------------------------------ Constants ------------------------------ */

test("الثوابت: الحالات والخدمات والتسميات وأوقات الدوام", () => {
  assert.deepEqual(Core.STATUSES, ["pending", "confirmed", "rejected"]);
  assert.equal(Core.SERVICES.length, 4);
  for (const service of Core.SERVICES) {
    assert.equal(typeof service.value, "string");
    assert.equal(typeof service.label, "string");
    assert.ok(service.label.length > 0);
    assert.equal(Core.SERVICE_LABELS[service.value], service.label);
  }
  for (const status of Core.STATUSES) {
    assert.equal(typeof Core.STATUS_LABELS[status], "string");
  }
  assert.deepEqual({ ...Core.TIME_WINDOW }, { start: "08:00", end: "18:00" });
  assert.equal(typeof Core.STORAGE_KEY, "string");
  assert.ok(Core.STORAGE_KEY.length > 0);
});

/* ------------------------------ Validation ----------------------------- */

test("validateBooking: يقبل حجزًا مستقبليًا صالحًا (مع طرفي أوقات الدوام)", () => {
  assert.equal(Core.validateBooking(makeBooking(), NOW), "");
  assert.equal(Core.validateBooking(makeBooking({ time: "08:00" }), NOW), "");
  assert.equal(Core.validateBooking(makeBooking({ time: "18:00" }), NOW), "");
  assert.equal(Core.validateBooking(makeBooking({ studentId: "STU-2026-01" }), NOW), "");
  assert.equal(Core.validateBooking(makeBooking({ note: "ملاحظة " + "x".repeat(280) }), NOW), "");
});

test("validateBooking: يرفض الحقول المطلوبة الناقصة أو الفارغة", () => {
  for (const field of ["name", "studentId", "service", "date", "time"]) {
    const booking = makeBooking();
    delete booking[field];
    assert.equal(Core.validateBooking(booking, NOW), Core.MESSAGES.required, "missing " + field);
    assert.equal(
      Core.validateBooking(makeBooking({ [field]: "   " }), NOW),
      Core.MESSAGES.required,
      "blank " + field
    );
  }
  assert.equal(Core.validateBooking(null, NOW), Core.MESSAGES.required);
});

test("validateBooking: يتحقق من طول الاسم (2 إلى 60 حرفًا)", () => {
  assert.equal(Core.validateBooking(makeBooking({ name: "أ" }), NOW), Core.MESSAGES.name);
  assert.equal(Core.validateBooking(makeBooking({ name: "x".repeat(61) }), NOW), Core.MESSAGES.name);
  assert.equal(Core.validateBooking(makeBooking({ name: "x".repeat(60) }), NOW), "");
});

test("validateBooking: يتحقق من صيغة الرقم الجامعي", () => {
  const invalidIds = ["12", "abc", "2026 001", "2026/001", "202610011234567890123", "٢٠٢٦١٠٠١"];
  for (const studentId of invalidIds) {
    assert.equal(
      Core.validateBooking(makeBooking({ studentId }), NOW),
      Core.MESSAGES.studentId,
      studentId
    );
  }
  for (const studentId of ["2026001", "abcd", "STU-2026-01"]) {
    assert.equal(Core.validateBooking(makeBooking({ studentId }), NOW), "", studentId);
  }
});

test("validateBooking: يرفض الخدمة غير المعروفة", () => {
  assert.equal(
    Core.validateBooking(makeBooking({ service: "Unknown Service" }), NOW),
    Core.MESSAGES.service
  );
  for (const service of Core.SERVICES.map((s) => s.value)) {
    assert.equal(Core.validateBooking(makeBooking({ service }), NOW), "", service);
  }
});

test("validateBooking: يرفض صيغة التاريخ أو الوقت غير الصالحة", () => {
  const badDates = ["2026-02-30", "20-12-2026", "2026-13-01", "2026-12-2", "not-a-date"];
  for (const date of badDates) {
    assert.equal(Core.validateBooking(makeBooking({ date }), NOW), Core.MESSAGES.date, date);
  }
  const badTimes = ["25:00", "9:00", "12:60", "12:5", "10:00:00", "صباحًا"];
  for (const time of badTimes) {
    assert.equal(Core.validateBooking(makeBooking({ time }), NOW), Core.MESSAGES.time, time);
  }
});

test("validateBooking: يفرض أوقات الدوام من 08:00 إلى 18:00", () => {
  for (const time of ["00:00", "07:59", "18:01", "23:59"]) {
    assert.equal(Core.validateBooking(makeBooking({ time }), NOW), Core.MESSAGES.window, time);
  }
  assert.equal(Core.validateBooking(makeBooking({ time: "08:00" }), NOW), "");
  assert.equal(Core.validateBooking(makeBooking({ time: "18:00" }), NOW), "");
});

test("validateBooking: يرفض المواعيد الماضية ويقبل الدقيقة الحالية", () => {
  assert.equal(
    Core.validateBooking(makeBooking({ date: "2026-12-17", time: "10:00" }), NOW),
    Core.MESSAGES.past
  );
  assert.equal(
    Core.validateBooking(makeBooking({ date: "2026-12-18", time: "08:59" }), NOW),
    Core.MESSAGES.past
  );
  // نفس الدقيقة الحالية مقبولة حتى لو تجاوزت الثواني الصفر
  assert.equal(Core.validateBooking(makeBooking({ date: "2026-12-18", time: "09:00" }), NOW), "");
  const slightlyLater = new Date(2026, 11, 18, 9, 0, 45);
  assert.equal(
    Core.validateBooking(makeBooking({ date: "2026-12-18", time: "09:00" }), slightlyLater),
    ""
  );
  assert.equal(Core.validateBooking(makeBooking({ date: "2026-12-18", time: "09:01" }), NOW), "");
});

test("validateBooking: يرفض الملاحظة الأطول من 300 حرف", () => {
  assert.equal(
    Core.validateBooking(makeBooking({ note: "x".repeat(301) }), NOW),
    Core.MESSAGES.note
  );
  assert.equal(Core.validateBooking(makeBooking({ note: "x".repeat(300) }), NOW), "");
});

/* ---------------------------- Normalization ---------------------------- */

test("normalizeStatus: يحافظ على الحالات المعروفة ويحوّل غيرها إلى pending", () => {
  assert.equal(Core.normalizeStatus("pending"), "pending");
  assert.equal(Core.normalizeStatus("confirmed"), "confirmed");
  assert.equal(Core.normalizeStatus("rejected"), "rejected");
  assert.equal(Core.normalizeStatus("archived"), "pending");
  assert.equal(Core.normalizeStatus(""), "pending");
  assert.equal(Core.normalizeStatus(undefined), "pending");
});

test("normalizeBooking: ينظّف الحقول ويطبّق القيم الافتراضية", () => {
  const normalized = Core.normalizeBooking(
    {
      id: "  B-1  ",
      name: "  أحمد  ",
      studentId: " 2026001 ",
      service: "Unknown Service",
      date: "bad-date",
      time: "99:99",
      note: "  ملاحظة  ",
      status: "weird",
      createdAt: "not-a-date",
    },
    NOW
  );
  assert.deepEqual(normalized, {
    id: "B-1",
    name: "أحمد",
    studentId: "2026001",
    service: "Library Study Room",
    date: "2026-12-18",
    time: "09:00",
    note: "ملاحظة",
    status: "pending",
    createdAt: NOW.toISOString(),
  });

  // كائن فارغ/تالف: معرّف جديد وتواريخ افتراضية
  const fromNull = Core.normalizeBooking(null, NOW);
  assert.match(fromNull.id, /^B-20261218-\d{4}$/);
  assert.equal(fromNull.status, "pending");
  assert.equal(fromNull.date, "2026-12-18");
  assert.equal(fromNull.time, "09:00");
  assert.equal(fromNull.createdAt, NOW.toISOString());

  // القيم الصالحة تبقى كما هي، والملاحظة الطويلة تُقتطع إلى 300 حرف
  const kept = Core.normalizeBooking(
    makeBooking({ status: "confirmed", note: "x".repeat(305) }),
    NOW
  );
  assert.equal(kept.id, "B-20261218-1001");
  assert.equal(kept.service, "Library Study Room");
  assert.equal(kept.date, "2026-12-20");
  assert.equal(kept.time, "10:00");
  assert.equal(kept.status, "confirmed");
  assert.equal(kept.note.length, 300);
  assert.equal(kept.createdAt, "2026-12-18T08:00:00.000Z");
});

test("createBookingId: صيغة B-YYYYMMDD-NNNN وحتمية مع now/random ثابتين", () => {
  assert.equal(Core.createBookingId(new Date(2026, 0, 5, 12, 0), () => 0), "B-20260105-1000");
  assert.equal(Core.createBookingId(new Date(2026, 11, 18, 8, 0), () => 0.5), "B-20261218-5500");
  assert.equal(
    Core.createBookingId(new Date(2026, 11, 18, 8, 0), () => 0.999999),
    "B-20261218-9999"
  );
  assert.match(Core.createBookingId(), /^B-\d{8}-\d{4}$/);
});

/* ------------------------------ Conflicts ------------------------------ */

test("hasConflict: يحجز الموعد الحجز غير المرفوض فقط (بنفس الخدمة والتاريخ والوقت)", () => {
  const pending = makeBooking({ id: "A", status: "pending" });
  const confirmed = makeBooking({ id: "B", status: "confirmed" });
  const rejected = makeBooking({ id: "C", status: "rejected" });
  const candidate = makeBooking({ id: "NEW" });

  assert.equal(Core.hasConflict([pending], candidate), true);
  assert.equal(Core.hasConflict([confirmed], candidate), true);
  assert.equal(Core.hasConflict([rejected], candidate), false);
  assert.equal(Core.hasConflict([], candidate), false);

  // اختلاف الخدمة أو التاريخ أو الوقت = لا تعارض
  assert.equal(Core.hasConflict([confirmed], { ...candidate, service: "Clinic Appointment" }), false);
  assert.equal(Core.hasConflict([confirmed], { ...candidate, date: "2026-12-21" }), false);
  assert.equal(Core.hasConflict([confirmed], { ...candidate, time: "11:00" }), false);

  // الحجز لا يتعارض مع نفسه (نفس المعرّف)
  assert.equal(Core.hasConflict([confirmed], { ...confirmed }), false);
  // المرشّح المرفوض لا يتعارض
  assert.equal(Core.hasConflict([confirmed], { ...candidate, status: "rejected" }), false);
});

test("canConfirm / getStatusChangeError: لا يمنع التأكيد إلا حجز مؤكد متعارض", () => {
  const pendingA = makeBooking({ id: "A", status: "pending" });
  const pendingB = makeBooking({ id: "B", status: "pending" });
  const confirmedC = makeBooking({ id: "C", status: "confirmed" });
  const rejectedD = makeBooking({ id: "D", status: "rejected" });

  // حجز قيد المراجعة لا يمنع التأكيد
  assert.equal(Core.canConfirm([pendingA, pendingB], "B"), true);
  assert.equal(Core.getStatusChangeError([pendingA, pendingB], "B", "confirmed"), "");

  // حجز مؤكد متعارض يمنع التأكيد
  assert.equal(Core.canConfirm([confirmedC, pendingB], "B"), false);
  const error = Core.getStatusChangeError([confirmedC, pendingB], "B", "confirmed");
  assert.equal(error, Core.MESSAGES.confirmConflict);
  assert.match(error, /مؤكد/);

  // الحجز المؤكد لا يتعارض مع نفسه
  assert.equal(Core.canConfirm([confirmedC, pendingB], "C"), true);
  // المرفوض لا يمنع التأكيد
  assert.equal(Core.canConfirm([rejectedD, pendingB], "B"), true);

  // حجز غير موجود أو حالة غير صالحة
  assert.equal(Core.getStatusChangeError([pendingA], "MISSING", "confirmed"), Core.MESSAGES.notFound);
  assert.equal(Core.getStatusChangeError([pendingA], "A", "archived"), Core.MESSAGES.invalidStatus);
  assert.equal(Core.canConfirm([pendingA], "MISSING"), false);
});

/* ------------------------------- Mutations ----------------------------- */

test("updateStatus: يحدّث الحالة دون تعديل القائمة الأصلية ويسمح بالرفض/إعادة الفتح", () => {
  const list = [
    makeBooking({ id: "A" }),
    makeBooking({ id: "B", date: "2026-12-21" }),
  ];
  const result = Core.updateStatus(list, "B", "confirmed");

  assert.equal(result.ok, true);
  assert.equal(result.error, "");
  assert.equal(result.booking.status, "confirmed");
  assert.equal(result.booking.id, "B");
  assert.equal(result.list.find((b) => b.id === "B").status, "confirmed");
  assert.equal(list.find((b) => b.id === "B").status, "pending", "immutable");
  assert.notEqual(result.list, list);

  const rejected = Core.updateStatus(result.list, "B", "rejected");
  assert.equal(rejected.ok, true);
  assert.equal(rejected.booking.status, "rejected");
  assert.equal(Core.updateStatus(rejected.list, "B", "pending").ok, true);
});

test("updateStatus: يرفض تأكيد حجز متعارض مع حجز مؤكد، ويرفض الحالة/المعرّف غير الصالح", () => {
  const list = [
    makeBooking({ id: "A", status: "confirmed" }),
    makeBooking({ id: "B", status: "pending" }),
  ];

  const blocked = Core.updateStatus(list, "B", "confirmed");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, Core.MESSAGES.confirmConflict);
  assert.equal(blocked.list.find((b) => b.id === "B").status, "pending");
  assert.equal(list.find((b) => b.id === "B").status, "pending");

  // رفض الحجز المؤكد يتيح بعدها تأكيد الحجز الآخر
  const afterReject = Core.updateStatus(list, "A", "rejected");
  assert.equal(afterReject.ok, true);
  const afterConfirm = Core.updateStatus(afterReject.list, "B", "confirmed");
  assert.equal(afterConfirm.ok, true);
  assert.equal(afterConfirm.booking.status, "confirmed");

  assert.equal(Core.updateStatus(list, "B", "archived").error, Core.MESSAGES.invalidStatus);
  assert.equal(Core.updateStatus(list, "MISSING", "confirmed").error, Core.MESSAGES.notFound);
});

test("addBooking: يضيف حجزًا صالحًا في المقدمة دون تعديل القائمة الأصلية", () => {
  const original = [makeBooking({ id: "OLD", time: "11:00" })];
  const result = Core.addBooking(
    original,
    {
      name: "  سارة محمد  ",
      studentId: "20261022",
      service: "Clinic Appointment",
      date: "2026-12-21",
      time: "12:30",
      note: "  فحص دوري  ",
    },
    NOW
  );

  assert.equal(result.ok, true);
  assert.equal(result.error, "");
  assert.equal(result.list.length, 2);
  assert.equal(result.list[0].id, result.booking.id);
  assert.equal(original.length, 1, "immutable");
  assert.equal(original[0].id, "OLD");

  assert.match(result.booking.id, /^B-20261218-\d{4}$/);
  assert.equal(result.booking.name, "سارة محمد");
  assert.equal(result.booking.note, "فحص دوري");
  assert.equal(result.booking.status, "pending");
  assert.equal(result.booking.createdAt, NOW.toISOString());
});

test("addBooking: يرفض الحجز غير الصالح أو المتعارض ويولّد معرّفًا فريدًا عند التكرار", () => {
  const existing = makeBooking({ id: "OLD", status: "pending" });

  // حجز غير صالح
  const invalid = Core.addBooking([existing], makeBooking({ id: "X", studentId: "12" }), NOW);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error, Core.MESSAGES.studentId);
  assert.equal(invalid.list.length, 1);

  // تعارض مع حجز قيد المراجعة
  const conflictPending = Core.addBooking([existing], makeBooking({ id: "X" }), NOW);
  assert.equal(conflictPending.ok, false);
  assert.equal(conflictPending.error, Core.MESSAGES.conflict);

  // تعارض مع حجز مؤكد
  const conflictConfirmed = Core.addBooking(
    [{ ...existing, status: "confirmed" }],
    makeBooking({ id: "X" }),
    NOW
  );
  assert.equal(conflictConfirmed.ok, false);
  assert.equal(conflictConfirmed.error, Core.MESSAGES.conflict);

  // حجز مرفوض سابق في نفس الموعد لا يمنع الإضافة
  const afterRejected = Core.addBooking(
    [{ ...existing, status: "rejected" }],
    makeBooking({ id: "X" }),
    NOW
  );
  assert.equal(afterRejected.ok, true);
  assert.equal(afterRejected.list.length, 2);

  // معرّف مكرر مع حجز في موعد مختلف: يُولَّد معرّف جديد
  const duplicateId = Core.addBooking(
    [makeBooking({ id: "OLD", date: "2026-12-19" })],
    makeBooking({ id: "OLD", date: "2026-12-20" }),
    NOW
  );
  assert.equal(duplicateId.ok, true);
  assert.notEqual(duplicateId.booking.id, "OLD");
  assert.match(duplicateId.booking.id, /^B-20261218-\d{4}$/);
});

test("removeBooking: يحذف بالمعرّف دون تعديل الأصل ويعيد خطأً عند عدم الوجود", () => {
  const list = [
    makeBooking({ id: "A" }),
    makeBooking({ id: "B", time: "11:00" }),
  ];

  const result = Core.removeBooking(list, "A");
  assert.equal(result.ok, true);
  assert.equal(result.error, "");
  assert.deepEqual(result.list.map((b) => b.id), ["B"]);
  assert.equal(list.length, 2, "immutable");

  const missing = Core.removeBooking(list, "MISSING");
  assert.equal(missing.ok, false);
  assert.equal(missing.error, Core.MESSAGES.notFound);
  assert.equal(missing.list.length, 2);
});

/* --------------------------- Query / View data ------------------------ */

test("filterBookings: تصفية حسب الحالة والبحث (الاسم/الرقم الجامعي/رقم الحجز) معًا", () => {
  const list = [
    makeBooking({ id: "B-1001", name: "أحمد علي", studentId: "20261001", status: "pending" }),
    makeBooking({ id: "B-1002", name: "سارة محمد", studentId: "20261022", status: "confirmed" }),
    makeBooking({ id: "B-1003", name: "خالد يوسف", studentId: "STU-2026-03", status: "rejected" }),
  ];
  const ids = (items) => items.map((b) => b.id);

  assert.equal(Core.filterBookings(list).length, 3);
  assert.equal(Core.filterBookings(list, {}).length, 3);
  assert.equal(Core.filterBookings(list, { status: "all" }).length, 3);
  assert.equal(Core.filterBookings(list, { status: "unknown" }).length, 3);

  assert.deepEqual(ids(Core.filterBookings(list, { status: "confirmed" })), ["B-1002"]);
  assert.deepEqual(ids(Core.filterBookings(list, { status: "rejected" })), ["B-1003"]);

  assert.deepEqual(ids(Core.filterBookings(list, { query: "أحمد" })), ["B-1001"]);
  assert.deepEqual(ids(Core.filterBookings(list, { query: " 20261022 " })), ["B-1002"]);
  assert.deepEqual(ids(Core.filterBookings(list, { query: "stu-2026" })), ["B-1003"]);
  assert.deepEqual(ids(Core.filterBookings(list, { query: "b-1002" })), ["B-1002"]);
  // أرقام عربية في البحث تُطابق الأرقام الإنجليزية المخزّنة
  assert.deepEqual(ids(Core.filterBookings(list, { query: "٢٠٢٦١٠٢٢" })), ["B-1002"]);

  // الحالة والبحث معًا
  assert.deepEqual(ids(Core.filterBookings(list, { status: "pending", query: "سارة" })), []);
  assert.deepEqual(ids(Core.filterBookings(list, { status: "confirmed", query: "سارة" })), ["B-1002"]);
  assert.equal(list.length, 3, "immutable");
});

test("sortBookings: يرتب حسب الموعد تصاعديًا ثم الأحدث إنشاءً أولًا", () => {
  const list = [
    makeBooking({ id: "LATE", date: "2026-12-22", time: "09:00", createdAt: "2026-12-18T08:00:00.000Z" }),
    makeBooking({ id: "EARLY", date: "2026-12-19", time: "15:00", createdAt: "2026-12-18T08:00:00.000Z" }),
    makeBooking({ id: "SAME-OLD", date: "2026-12-20", time: "10:00", createdAt: "2026-12-18T08:00:00.000Z" }),
    makeBooking({ id: "SAME-NEW", date: "2026-12-20", time: "10:00", createdAt: "2026-12-18T09:00:00.000Z" }),
  ];

  assert.deepEqual(
    Core.sortBookings(list).map((b) => b.id),
    ["EARLY", "SAME-NEW", "SAME-OLD", "LATE"]
  );
  assert.deepEqual(
    Core.sortBookings(list, "desc").map((b) => b.id),
    ["LATE", "SAME-NEW", "SAME-OLD", "EARLY"]
  );
  assert.equal(list[0].id, "LATE", "immutable");
});

test("getStats: يحسب الإجمالي وعدد كل حالة (الحالة غير المعروفة تُحسب pending)", () => {
  const list = [
    makeBooking({ id: "1", status: "pending" }),
    makeBooking({ id: "2", status: "pending", time: "11:00" }),
    makeBooking({ id: "3", status: "confirmed" }),
    makeBooking({ id: "4", status: "rejected" }),
    makeBooking({ id: "5", status: "unknown-status", time: "12:00" }),
  ];
  assert.deepEqual(Core.getStats(list), { total: 5, pending: 3, confirmed: 1, rejected: 1 });
  assert.deepEqual(Core.getStats([]), { total: 0, pending: 0, confirmed: 0, rejected: 0 });
  assert.deepEqual(Core.getStats(null), { total: 0, pending: 0, confirmed: 0, rejected: 0 });
});

/* ----------------------------- Full workflow --------------------------- */

test("سير عمل متكامل: إضافة طلبين متعارضين ثم رفض الأول وتأكيد الثاني", () => {
  const slot = {
    service: "Library Study Room",
    date: "2026-12-20",
    time: "10:00",
  };

  const first = Core.addBooking(
    [],
    { ...slot, name: "أحمد علي", studentId: "20261001" },
    NOW
  );
  assert.equal(first.ok, true);
  let list = first.list;

  const secondBlocked = Core.addBooking(
    list,
    { ...slot, name: "سارة محمد", studentId: "20261022" },
    NOW
  );
  assert.equal(secondBlocked.ok, false);
  assert.equal(secondBlocked.error, Core.MESSAGES.conflict);

  const rejected = Core.updateStatus(list, first.booking.id, "rejected");
  assert.equal(rejected.ok, true);

  const second = Core.addBooking(
    rejected.list,
    { ...slot, name: "سارة محمد", studentId: "20261022" },
    NOW
  );
  assert.equal(second.ok, true);
  list = second.list;

  const confirmed = Core.updateStatus(list, second.booking.id, "confirmed");
  assert.equal(confirmed.ok, true);
  list = confirmed.list;

  assert.deepEqual(Core.getStats(list), { total: 2, pending: 0, confirmed: 1, rejected: 1 });

  // بعد التأكيد، أي طلب جديد في نفس الموعد يُرفض
  const thirdBlocked = Core.addBooking(
    list,
    { ...slot, name: "خالد يوسف", studentId: "20261045" },
    NOW
  );
  assert.equal(thirdBlocked.ok, false);
  assert.equal(thirdBlocked.error, Core.MESSAGES.conflict);
});
