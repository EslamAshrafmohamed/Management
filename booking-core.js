/**
 * BookingCore — منطق الحجز النقي (Pure Business Logic)
 * ----------------------------------------------------
 * لا يعتمد على DOM أو localStorage، لذا يمكن:
 *  - تحميله في المتصفح كملف عادي (window.BookingCore) بدون build step أو ES modules.
 *  - اختباره في Node.js عبر require().
 *
 * الدوال لا تعدّل القوائم المُمرَّرة (immutable) بل تُعيد قائمة جديدة عند الحاجة.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.BookingCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** مفتاح التخزين المحلي — يبقى ثابتًا للتوافق مع البيانات المحفوظة سابقًا. */
  const STORAGE_KEY = "campus_booking_system_v1";

  const STATUSES = Object.freeze(["pending", "confirmed", "rejected"]);

  const STATUS_LABELS = Object.freeze({
    pending: "قيد المراجعة",
    confirmed: "مؤكد",
    rejected: "مرفوض",
  });

  /** الخدمات المتاحة: القيمة الداخلية (value) هي ما يُخزَّن، والتسمية (label) للعرض. */
  const SERVICES = Object.freeze([
    Object.freeze({ value: "Library Study Room", label: "غرفة دراسة - المكتبة" }),
    Object.freeze({ value: "Library Book Pickup", label: "استلام كتاب - المكتبة" }),
    Object.freeze({ value: "Clinic Appointment", label: "موعد عيادة" }),
    Object.freeze({ value: "Academic Advising", label: "إرشاد أكاديمي" }),
  ]);

  const SERVICE_LABELS = Object.freeze(
    SERVICES.reduce(function (map, service) {
      map[service.value] = service.label;
      return map;
    }, {})
  );

  /** أوقات الدوام المسموح فيها بالحجز (شاملة للطرفين). */
  const TIME_WINDOW = Object.freeze({ start: "08:00", end: "18:00" });

  const LIMITS = Object.freeze({
    nameMin: 2,
    nameMax: 60,
    studentIdPattern: /^[0-9A-Za-z-]{4,20}$/,
    noteMax: 300,
  });

  /** رسائل الأخطاء بالعربية (تُستخدم في الواجهة والاختبارات). */
  const MESSAGES = Object.freeze({
    required: "يرجى تعبئة جميع الحقول المطلوبة.",
    name: "الاسم يجب أن يتكون من 2 إلى 60 حرفًا.",
    studentId: "الرقم الجامعي غير صالح (استخدم 4-20 رمزًا: أرقام أو حروف إنجليزية أو شرطة).",
    service: "نوع الخدمة غير صالح.",
    date: "تاريخ الحجز غير صالح.",
    time: "وقت الحجز غير صالح.",
    window: "الحجز متاح فقط خلال أوقات الدوام من 08:00 إلى 18:00.",
    past: "لا يمكن حجز موعد في وقت سابق.",
    note: "الملاحظة طويلة جدًا (الحد الأقصى 300 حرف).",
    conflict: "يوجد حجز آخر لنفس الخدمة في نفس التاريخ والوقت (غير مرفوض). اختر وقتًا مختلفًا.",
    invalidStatus: "حالة الحجز غير صالحة.",
    notFound: "الحجز غير موجود.",
    confirmConflict: "لا يمكن تأكيد هذا الحجز لأنه يتعارض مع حجز مؤكد آخر لنفس الخدمة في نفس التاريخ والوقت.",
  });

  /* ------------------------------ Helpers ------------------------------ */

  function asText(value) {
    return value === null || value === undefined ? "" : String(value).trim();
  }

  function toList(list) {
    return Array.isArray(list) ? list : [];
  }

  function toDate(value, fallback) {
    return value instanceof Date && !Number.isNaN(value.getTime()) ? value : fallback;
  }

  function pad2(number) {
    return String(number).padStart(2, "0");
  }

  function isKnownService(service) {
    return Object.prototype.hasOwnProperty.call(SERVICE_LABELS, service);
  }

  /** تاريخ محلي بصيغة YYYY-MM-DD (وليس UTC حتى لا ينزاح اليوم). */
  function toISODate(date) {
    const d = toDate(date, new Date());
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function isValidDateString(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parts = value.split("-").map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    // نتحقق من عودة المكوّنات كما هي لرفض تواريخ مثل 2026-02-30.
    return (
      date.getFullYear() === parts[0] &&
      date.getMonth() === parts[1] - 1 &&
      date.getDate() === parts[2]
    );
  }

  function isValidTimeString(value) {
    return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function timeToMinutes(time) {
    const parts = time.split(":").map(Number);
    return parts[0] * 60 + parts[1];
  }

  /** يحوّل التاريخ والوقت المحليين إلى Date، أو null إذا كانا غير صالحين. */
  function parseSlot(date, time) {
    if (!isValidDateString(date) || !isValidTimeString(time)) return null;
    const d = date.split("-").map(Number);
    const t = time.split(":").map(Number);
    const slot = new Date(d[0], d[1] - 1, d[2], t[0], t[1], 0, 0);
    return Number.isNaN(slot.getTime()) ? null : slot;
  }

  /** توحيد الأرقام العربية/الفارسية إلى أرقام إنجليزية (لبحث أوضح). */
  function normalizeDigits(text) {
    return String(text)
      .replace(/[٠-٩]/g, function (digit) {
        return String("٠١٢٣٤٥٦٧٨٩".indexOf(digit));
      })
      .replace(/[۰-۹]/g, function (digit) {
        return String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit));
      });
  }

  /* ----------------------------- Validation ---------------------------- */

  /**
   * التحقق من صلاحية حجز جديد.
   * @returns {string} رسالة خطأ عربية، أو "" إذا كان الحجز صالحًا.
   */
  function validateBooking(booking, now) {
    const reference = toDate(now, new Date());
    if (!booking || typeof booking !== "object") return MESSAGES.required;

    const name = asText(booking.name);
    const studentId = asText(booking.studentId);
    const service = asText(booking.service);
    const date = asText(booking.date);
    const time = asText(booking.time);
    const note = asText(booking.note);

    // 1) الحقول المطلوبة
    if (!name || !studentId || !service || !date || !time) return MESSAGES.required;

    // 2) طول الاسم
    if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) return MESSAGES.name;

    // 3) صيغة الرقم الجامعي
    if (!LIMITS.studentIdPattern.test(studentId)) return MESSAGES.studentId;

    // 4) خدمة معروفة
    if (!isKnownService(service)) return MESSAGES.service;

    // 5) صيغة التاريخ والوقت
    if (!isValidDateString(date)) return MESSAGES.date;
    if (!isValidTimeString(time)) return MESSAGES.time;

    // 6) أوقات الدوام (08:00 – 18:00)
    const minutes = timeToMinutes(time);
    if (minutes < timeToMinutes(TIME_WINDOW.start) || minutes > timeToMinutes(TIME_WINDOW.end)) {
      return MESSAGES.window;
    }

    // 7) ليس في الماضي (نسمح بالدقيقة الحالية)
    const slot = parseSlot(date, time);
    const currentMinute = new Date(
      reference.getFullYear(),
      reference.getMonth(),
      reference.getDate(),
      reference.getHours(),
      reference.getMinutes()
    );
    if (slot.getTime() < currentMinute.getTime()) return MESSAGES.past;

    // 8) طول الملاحظة (اختيارية)
    if (note.length > LIMITS.noteMax) return MESSAGES.note;

    return "";
  }

  /* ---------------------------- Normalization -------------------------- */

  function normalizeStatus(status) {
    return STATUSES.indexOf(status) !== -1 ? status : "pending";
  }

  /** يعيد نسخة نظيفة وآمنة من أي كائن حجز (للبيانات المخزنة/المستوردة). */
  function normalizeBooking(item, now) {
    const source = item && typeof item === "object" ? item : {};
    const reference = toDate(now, new Date());

    const rawId = asText(source.id);
    const rawService = asText(source.service);
    const rawDate = asText(source.date);
    const rawTime = asText(source.time);

    const createdAtDate = source.createdAt ? new Date(source.createdAt) : null;
    const hasValidCreatedAt =
      createdAtDate instanceof Date && !Number.isNaN(createdAtDate.getTime());

    return {
      id: rawId || createBookingId(reference),
      name: asText(source.name),
      studentId: asText(source.studentId),
      service: isKnownService(rawService) ? rawService : SERVICES[0].value,
      date: isValidDateString(rawDate) ? rawDate : toISODate(reference),
      time: isValidTimeString(rawTime) ? rawTime : "09:00",
      note: asText(source.note).slice(0, LIMITS.noteMax),
      status: normalizeStatus(source.status),
      createdAt: hasValidCreatedAt ? createdAtDate.toISOString() : reference.toISOString(),
    };
  }

  /** معرّف مقروء للتقارير والعروض، مثال: B-20261218-4821 */
  function createBookingId(now, random) {
    const d = toDate(now, new Date());
    const value = typeof random === "function" ? Number(random()) : Math.random();
    const safe = Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.999999) : 0;
    const suffix = String(Math.floor(safe * 9000) + 1000);
    return "B-" + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "-" + suffix;
  }

  /* ------------------------------- Conflicts --------------------------- */

  /**
   * هل يتعارض الحجز المرشّح مع حجز آخر في القائمة؟
   * التعارض = نفس الخدمة + نفس التاريخ + نفس الوقت، مع حجز غير مرفوض.
   * الحجوزات المرفوضة لا تحجز الموعد. لا يُعد الحجز تعارضًا مع نفسه (نفس id).
   */
  function hasConflict(list, candidate) {
    if (!candidate || typeof candidate !== "object" || candidate.status === "rejected") {
      return false;
    }
    const candidateId = asText(candidate.id);
    return toList(list).some(function (b) {
      return (
        b &&
        b.status !== "rejected" &&
        b.service === candidate.service &&
        b.date === candidate.date &&
        b.time === candidate.time &&
        (!candidateId || b.id !== candidateId)
      );
    });
  }

  /**
   * التحقق من إمكانية تغيير الحالة (حارس الانتقالات).
   * القاعدة الوحيدة المانعة: تأكيد حجز يتعارض مع حجز *مؤكد* آخر
   * (الحجوزات قيد المراجعة أو المرفوضة لا تمنع التأكيد).
   * @returns {string} رسالة خطأ عربية، أو "" إذا كان الانتقال مسموحًا.
   */
  function getStatusChangeError(list, id, nextStatus) {
    if (STATUSES.indexOf(nextStatus) === -1) return MESSAGES.invalidStatus;

    const items = toList(list);
    const booking = items.find(function (b) {
      return b && b.id === id;
    });
    if (!booking) return MESSAGES.notFound;

    if (nextStatus === "confirmed") {
      const clash = items.some(function (b) {
        return (
          b &&
          b.id !== booking.id &&
          b.status === "confirmed" &&
          b.service === booking.service &&
          b.date === booking.date &&
          b.time === booking.time
        );
      });
      if (clash) return MESSAGES.confirmConflict;
    }
    return "";
  }

  function canConfirm(list, id) {
    return getStatusChangeError(list, id, "confirmed") === "";
  }

  /* ------------------------------- Mutations --------------------------- */

  /**
   * إضافة حجز جديد بعد التحقق وفحص التعارض.
   * @returns {{ok: boolean, list: Array, error: string, booking?: object}}
   */
  function addBooking(list, booking, now) {
    const items = toList(list);
    const reference = toDate(now, new Date());

    const error = validateBooking(booking, reference);
    if (error) return { ok: false, list: items, error: error };

    let candidate = normalizeBooking(booking, reference);
    if (items.some(function (b) { return b && b.id === candidate.id; })) {
      candidate = Object.assign({}, candidate, { id: createBookingId(reference) });
    }

    if (hasConflict(items, candidate)) {
      return { ok: false, list: items, error: MESSAGES.conflict };
    }

    // الأحدث أولًا في التخزين (العرض يعيد الترتيب حسب الموعد).
    return { ok: true, list: [candidate].concat(items), error: "", booking: candidate };
  }

  /**
   * تغيير حالة حجز مع الالتزام بحارس الانتقالات.
   * @returns {{ok: boolean, list: Array, error: string, booking?: object}}
   */
  function updateStatus(list, id, nextStatus) {
    const items = toList(list);
    const error = getStatusChangeError(items, id, nextStatus);
    if (error) return { ok: false, list: items, error: error };

    const nextList = items.map(function (b) {
      return b && b.id === id ? Object.assign({}, b, { status: nextStatus }) : b;
    });
    const updated = nextList.find(function (b) {
      return b && b.id === id;
    });
    return { ok: true, list: nextList, error: "", booking: updated };
  }

  /**
   * حذف حجز بالمعرّف.
   * @returns {{ok: boolean, list: Array, error: string}}
   */
  function removeBooking(list, id) {
    const items = toList(list);
    const exists = items.some(function (b) {
      return b && b.id === id;
    });
    if (!exists) return { ok: false, list: items, error: MESSAGES.notFound };

    const nextList = items.filter(function (b) {
      return b && b.id !== id;
    });
    return { ok: true, list: nextList, error: "" };
  }

  /* --------------------------- Query / View data ----------------------- */

  /**
   * تصفية الحجوزات حسب الحالة والبحث (الاسم / الرقم الجامعي / رقم الحجز).
   * @param {{status?: string, query?: string}} [options]
   */
  function filterBookings(list, options) {
    const opts = options || {};
    const status = STATUSES.indexOf(opts.status) !== -1 ? opts.status : "all";
    const needle = asText(opts.query).toLowerCase();

    return toList(list).filter(function (b) {
      if (!b) return false;
      if (status !== "all" && b.status !== status) return false;
      if (!needle) return true;

      const normalizedNeedle = normalizeDigits(needle);
      return [b.name, b.studentId, b.id].some(function (field) {
        const text = normalizeDigits(asText(field).toLowerCase());
        return text.indexOf(normalizedNeedle) !== -1;
      });
    });
  }

  /**
   * ترتيب الحجوزات حسب التاريخ/الوقت تصاعديًا، ثم الأحدث إنشاءً أولًا.
   * @param {Array} list
   * @param {"asc"|"desc"} [direction] اتجاه ترتيب الموعد
   */
  function sortBookings(list, direction) {
    const factor = direction === "desc" ? -1 : 1;
    return toList(list)
      .filter(Boolean)
      .slice()
      .sort(function (a, b) {
        const aKey = asText(a.date) + "T" + asText(a.time);
        const bKey = asText(b.date) + "T" + asText(b.time);
        if (aKey !== bKey) return aKey.localeCompare(bKey) * factor;
        return asText(b.createdAt).localeCompare(asText(a.createdAt));
      });
  }

  /** إحصاءات القائمة: total / pending / confirmed / rejected */
  function getStats(list) {
    const stats = { total: 0, pending: 0, confirmed: 0, rejected: 0 };
    toList(list).forEach(function (b) {
      if (!b) return;
      stats.total += 1;
      stats[normalizeStatus(b.status)] += 1;
    });
    return stats;
  }

  return Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    STATUSES: STATUSES,
    STATUS_LABELS: STATUS_LABELS,
    SERVICES: SERVICES,
    SERVICE_LABELS: SERVICE_LABELS,
    TIME_WINDOW: TIME_WINDOW,
    LIMITS: LIMITS,
    MESSAGES: MESSAGES,
    validateBooking: validateBooking,
    normalizeBooking: normalizeBooking,
    normalizeStatus: normalizeStatus,
    hasConflict: hasConflict,
    getStatusChangeError: getStatusChangeError,
    canConfirm: canConfirm,
    addBooking: addBooking,
    updateStatus: updateStatus,
    removeBooking: removeBooking,
    filterBookings: filterBookings,
    sortBookings: sortBookings,
    getStats: getStats,
    createBookingId: createBookingId,
    toISODate: toISODate,
  });
});
