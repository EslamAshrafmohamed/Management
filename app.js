/**
 * Campus Booking System (MVP) — واجهة المستخدم
 * -------------------------------------------------
 * هذا الملف مسؤول فقط عن: DOM والتفاعل، localStorage، جلب البيانات الأولية.
 * جميع قواعد العمل (التحقق، التعارض، الحالات، الإحصاءات) موجودة في BookingCore
 * (src/booking-core.js) والمحمّل قبله في index.html.
 */
(function () {
  "use strict";

  const Core = window.BookingCore;
  const SEED_URL = "./data.json";

  const STATUS_CLASS = Object.freeze({
    pending: "status-pending",
    confirmed: "status-confirmed",
    rejected: "status-rejected",
  });

  const form = document.getElementById("booking-form");
  const tbody = document.getElementById("bookings-body");
  const emptyState = document.getElementById("empty-state");
  const filterSelect = document.getElementById("status-filter");
  const searchInput = document.getElementById("search");
  const messageEl = document.getElementById("form-message");
  const storageWarning = document.getElementById("storage-warning");
  const resetBtn = document.getElementById("reset-data");
  const serviceSelect = document.getElementById("service");

  const statTotal = document.getElementById("stat-total");
  const statPending = document.getElementById("stat-pending");
  const statConfirmed = document.getElementById("stat-confirmed");
  const statRejected = document.getElementById("stat-rejected");

  let bookings = [];

  if (!Core) {
    console.error("BookingCore is not loaded. Ensure booking-core.js is included before app.js.");
    showMessage("تعذر تحميل منطق النظام. تأكد من وجود الملف booking-core.js بجانب الصفحة.", "error");
    return;
  }

  init().catch(function (error) {
    console.error("Failed to initialize app:", error);
    showMessage("تعذر تحميل البيانات. حاول تحديث الصفحة.", "error");
  });

  async function init() {
    fillServices();
    bindEvents();
    setMinDateToday();
    bookings = await loadBookings();
    render();
  }

  /* ------------------------------ Setup ------------------------------ */

  function fillServices() {
    serviceSelect.replaceChildren();
    Core.SERVICES.forEach(function (service) {
      const option = createEl("option", "", service.label);
      option.value = service.value;
      serviceSelect.appendChild(option);
    });
  }

  function bindEvents() {
    form.addEventListener("submit", onSubmit);
    filterSelect.addEventListener("change", renderBookings);
    searchInput.addEventListener("input", renderBookings);

    tbody.addEventListener("change", function (event) {
      const select = event.target.closest("select[data-action='status']");
      if (!select) return;
      onChangeStatus(select.dataset.id, select.value);
    });

    tbody.addEventListener("click", function (event) {
      const button = event.target.closest("button[data-action='delete']");
      if (!button) return;
      onDelete(button.dataset.id);
    });

    resetBtn.addEventListener("click", onReset);
  }

  function setMinDateToday() {
    const dateInput = document.getElementById("date");
    if (dateInput) dateInput.min = Core.toISODate(new Date());
  }

  /* ----------------------------- Storage ----------------------------- */

  function readStorage() {
    try {
      return window.localStorage.getItem(Core.STORAGE_KEY);
    } catch (error) {
      // قد يكون التخزين محظورًا (وضع التصفح الخاص مثلًا).
      console.warn("localStorage read failed:", error);
      return null;
    }
  }

  function writeStorage(list) {
    try {
      window.localStorage.setItem(Core.STORAGE_KEY, JSON.stringify(list));
      if (storageWarning) storageWarning.hidden = true;
      return true;
    } catch (error) {
      // ممتلئ أو محظور: نُبقي التطبيق يعمل في الذاكرة ونعرض تنبيهًا.
      console.warn("localStorage write failed:", error);
      if (storageWarning) storageWarning.hidden = false;
      return false;
    }
  }

  function clearStorage() {
    try {
      window.localStorage.removeItem(Core.STORAGE_KEY);
    } catch (error) {
      console.warn("localStorage remove failed:", error);
    }
  }

  function persist() {
    return writeStorage(bookings);
  }

  async function loadBookings() {
    const raw = readStorage();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(function (item) { return Core.normalizeBooking(item); });
      } catch (error) {
        // بيانات محفوظة تالفة: نتجاهلها ونعود إلى البيانات الأولية.
        console.warn("Stored bookings are corrupted; falling back to seed data.", error);
      }
    }

    const seeded = await loadSeedData();
    writeStorage(seeded);
    return seeded;
  }

  async function loadSeedData() {
    try {
      const response = await fetch(SEED_URL, { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map(function (item) { return Core.normalizeBooking(item); });
      }
    } catch (error) {
      // بعض المتصفحات تمنع fetch عند فتح الصفحة عبر file://؛ نستخدم بيانات احتياطية مدمجة.
      console.warn("Seed data fetch failed, using fallback seed.", error);
    }
    return buildFallbackSeed();
  }

  /** بيانات احتياطية بسيطة (بتواريخ مستقبلية نسبيًا) عند تعذر قراءة data.json. */
  function buildFallbackSeed() {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const dayAfter = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);

    return [
      {
        id: Core.createBookingId(now),
        name: "طالب تجريبي",
        studentId: "2026001",
        service: "Library Study Room",
        date: Core.toISODate(tomorrow),
        time: "10:00",
        note: "حجز تجريبي افتراضي (بيانات محلية)",
        status: "confirmed",
        createdAt: now.toISOString(),
      },
      {
        id: Core.createBookingId(now),
        name: "سارة تجريبية",
        studentId: "2026002",
        service: "Clinic Appointment",
        date: Core.toISODate(dayAfter),
        time: "12:30",
        note: "",
        status: "pending",
        createdAt: now.toISOString(),
      },
    ];
  }

  /* ----------------------------- Actions ----------------------------- */

  function onSubmit(event) {
    event.preventDefault();
    clearMessage();

    const formData = new FormData(form);
    const request = {
      name: String(formData.get("name") || "").trim(),
      studentId: String(formData.get("studentId") || "").trim(),
      service: String(formData.get("service") || "").trim(),
      date: String(formData.get("date") || "").trim(),
      time: String(formData.get("time") || "").trim(),
      note: String(formData.get("note") || "").trim(),
      status: "pending",
    };

    const result = Core.addBooking(bookings, request, new Date());
    if (!result.ok) {
      showMessage(result.error, "error");
      return;
    }

    bookings = result.list;
    persist();
    render();
    form.reset();
    setMinDateToday();
    showMessage(
      "تم إرسال طلب الحجز بنجاح برقم " + result.booking.id + ". الحالة: قيد المراجعة.",
      "success"
    );
  }

  function onChangeStatus(id, nextStatus) {
    const result = Core.updateStatus(bookings, id, nextStatus);
    if (!result.ok) {
      showMessage(result.error, "error");
      render(); // إعادة الرسم تعيد ضبط القائمة المنسدلة وتعكس حالة التعارض
      return;
    }

    bookings = result.list;
    persist();
    render();
    showMessage(
      'تم تحديث حالة الحجز ' + id + ' إلى "' + Core.STATUS_LABELS[nextStatus] + '".',
      "success"
    );
  }

  function onDelete(id) {
    const booking = bookings.find(function (b) { return b.id === id; });
    if (!booking) return;

    const ok = window.confirm("هل تريد حذف الحجز " + id + " (" + booking.name + ")؟");
    if (!ok) return;

    const result = Core.removeBooking(bookings, id);
    if (!result.ok) {
      showMessage(result.error, "error");
      return;
    }

    bookings = result.list;
    persist();
    render();
    showMessage("تم حذف الحجز " + id + ".", "success");
  }

  async function onReset() {
    const ok = window.confirm(
      "سيتم حذف الحجوزات الحالية وإعادة تحميل البيانات الافتراضية. هل تريد المتابعة؟"
    );
    if (!ok) return;

    clearStorage();
    bookings = await loadSeedData();
    persist();
    filterSelect.value = "all";
    searchInput.value = "";
    render();
    showMessage("تمت إعادة ضبط البيانات الافتراضية.", "success");
  }

  /* ----------------------------- Rendering --------------------------- */

  function render() {
    renderStats();
    renderBookings();
  }

  function renderStats() {
    const stats = Core.getStats(bookings);
    statTotal.textContent = String(stats.total);
    statPending.textContent = String(stats.pending);
    statConfirmed.textContent = String(stats.confirmed);
    if (statRejected) statRejected.textContent = String(stats.rejected);
  }

  function renderBookings() {
    const visible = Core.sortBookings(
      Core.filterBookings(bookings, {
        status: filterSelect.value,
        query: searchInput.value,
      })
    );

    tbody.replaceChildren();

    if (visible.length === 0) {
      emptyState.textContent =
        bookings.length === 0
          ? "لا توجد حجوزات بعد. أضف أول حجز من النموذج."
          : "لا توجد حجوزات مطابقة لمعايير البحث.";
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    const fragment = document.createDocumentFragment();
    visible.forEach(function (booking) {
      fragment.appendChild(buildBookingRow(booking));
    });
    tbody.appendChild(fragment);
  }

  /** بناء صف الجدول بعناصر DOM ونصوص textContent (حماية تلقائية من HTML injection). */
  function buildBookingRow(booking) {
    const tr = createEl("tr");
    tr.dataset.id = booking.id;

    // الرقم + تاريخ الإنشاء
    const idCell = createEl("td");
    idCell.appendChild(createEl("strong", "", booking.id));
    idCell.appendChild(createEl("div", "muted", formatDateTime(booking.createdAt)));
    tr.appendChild(idCell);

    // الطالب
    const studentCell = createEl("td");
    studentCell.appendChild(createEl("div", "", booking.name));
    studentCell.appendChild(createEl("div", "muted", booking.studentId));
    tr.appendChild(studentCell);

    // الخدمة + الملاحظة
    const serviceCell = createEl("td");
    serviceCell.appendChild(
      createEl("div", "", Core.SERVICE_LABELS[booking.service] || booking.service)
    );
    if (booking.note) serviceCell.appendChild(createEl("div", "muted", booking.note));
    tr.appendChild(serviceCell);

    // الموعد
    const slotCell = createEl("td");
    slotCell.appendChild(createEl("div", "", formatDate(booking.date)));
    slotCell.appendChild(createEl("div", "muted", booking.time));
    tr.appendChild(slotCell);

    // الحالة
    const status = Core.normalizeStatus(booking.status);
    const statusCell = createEl("td");
    statusCell.appendChild(
      createEl("span", "badge " + (STATUS_CLASS[status] || STATUS_CLASS.pending), Core.STATUS_LABELS[status])
    );
    tr.appendChild(statusCell);

    // الإجراءات (تغيير الحالة والحذف — إجراءات جهة الموظف)
    const actionsCell = createEl("td");
    const actions = createEl("div", "row-actions");

    const statusSelect = createStatusSelect(booking);
    actions.appendChild(statusSelect);

    const deleteBtn = createEl("button", "btn btn-small", "حذف");
    deleteBtn.type = "button";
    deleteBtn.dataset.action = "delete";
    deleteBtn.dataset.id = booking.id;
    deleteBtn.setAttribute("aria-label", "حذف الحجز " + booking.id + " للطالب " + booking.name);
    actions.appendChild(deleteBtn);

    actionsCell.appendChild(actions);

    // توضيح سبب تعطيل خيار "مؤكد" عند وجود حجز مؤكد متعارض
    const confirmBlocked = status !== "confirmed" && !Core.canConfirm(bookings, booking.id);
    if (confirmBlocked) {
      const hintId = "conflict-" + booking.id;
      const hint = createEl("div", "conflict-hint", "التأكيد متوقف: يوجد حجز مؤكد في نفس الموعد");
      hint.id = hintId;
      actionsCell.appendChild(hint);
      statusSelect.setAttribute("aria-describedby", hintId);
    }

    tr.appendChild(actionsCell);
    return tr;
  }

  function createStatusSelect(booking) {
    const select = createEl("select");
    select.dataset.action = "status";
    select.dataset.id = booking.id;
    select.title = "تغيير الحالة (إجراء خاص بالموظف)";
    select.setAttribute(
      "aria-label",
      "تغيير حالة الحجز " + booking.id + " للطالب " + booking.name
    );

    const current = Core.normalizeStatus(booking.status);
    const confirmBlocked = current !== "confirmed" && !Core.canConfirm(bookings, booking.id);

    Core.STATUSES.forEach(function (status) {
      const option = createEl("option", "", Core.STATUS_LABELS[status]);
      option.value = status;
      option.selected = status === current;
      if (status === "confirmed" && confirmBlocked) {
        option.disabled = true;
        option.title = "يوجد حجز مؤكد آخر لنفس الخدمة في نفس التاريخ والوقت";
      }
      select.appendChild(option);
    });

    return select;
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  /* ----------------------------- Formatting -------------------------- */

  function formatDate(isoDate) {
    if (!isoDate) return "-";
    const parts = String(isoDate).split("-");
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return String(isoDate);
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function formatDateTime(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
    } catch (error) {
      return date.toLocaleString();
    }
  }

  /* ------------------------------ Messages --------------------------- */

  function showMessage(text, type) {
    messageEl.textContent = text;
    messageEl.className = type ? "message " + type : "message";
  }

  function clearMessage() {
    showMessage("");
  }
})();
