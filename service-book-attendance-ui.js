(() => {
  const $ = id => document.getElementById(id);

  let getMembers = () => [];
  let getAttendance = () => [];
  let getEventParticipants = () => [];
  let getRegistrations = () => [];
  let getSupabase = () => null;
  let canManage = () => false;
  let canView = () => false;
  let escapeHtml = value => String(value ?? "");

  function renderServiceBookAttendance() {
  const list = $("serviceBookAttendanceList");
  const eventId = window.currentServiceBookEventId;

  if (!list) return;

  if (!canView()) {
    list.innerHTML = '<p class="muted">Keine Berechtigung zur Anwesenheitskontrolle.</p>';
    return;
  }

  if (!eventId) {
    list.innerHTML = '<p class="muted">Kein Dienst ausgewählt.</p>';
    return;
  }

  const dialog = $("serviceBookAttendanceDialog");
  const dialogMember = $("serviceBookAttendanceDialogMember");
  const dialogReason = $("serviceBookAttendanceExcuseReason");
  const dialogLate = $("serviceBookAttendanceLateMinutes");

  let selectedEntry = null;

  const participantIds = getEventParticipants()
    .filter(item => String(item.event_id) === String(eventId))
    .map(item => String(item.member_id));

  const members = getMembers()
    .filter(member => !member.leave_date && participantIds.includes(String(member.id)))
    .slice()
    .sort((a, b) =>
      `${a.last_name} ${a.first_name}`.localeCompare(
        `${b.last_name} ${b.first_name}`, "de"
      )
    );

  list.innerHTML = members.map(member => {
    const record = getAttendance().find(entry =>
      String(entry.event_id) === String(eventId) &&
      String(entry.member_id) === String(member.id)
    );

    const registration = getRegistrations().find(entry =>
      String(entry.event_id) === String(eventId) &&
      String(entry.member_id) === String(member.id) &&
      entry.status === "declined"
    );
    const pendingCancellation = !record && registration;
    const status = record?.status || (pendingCancellation ? "absent" : "present");
    const lateMinutes = Number(record?.late_minutes || 0);
    const reason = record?.excuse_reason || (pendingCancellation ? registration.reason || "" : "");
    const statusText = pendingCancellation ? "Abgemeldet" :
      status === "absent" ? "Abwesend" :
      status === "late" ? `Verspätet – ${lateMinutes} Minuten` :
      "Anwesend";

    return `
      <article class="sb-attendance-card status-${status}"
  data-service-book-entry="${escapeHtml(member.id)}"
  data-status="${status}">

        <div class="sb-attendance-main">
          <div class="sb-attendance-person">
            <strong>${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}</strong>
            <span class="sb-attendance-current">
              ${statusText}
            </span>
            ${pendingCancellation && reason ? `<small class="sb-attendance-reason">${escapeHtml(reason)}</small>` : ""}
          </div>

          <div class="sb-attendance-actions">
${canManage() ? `
            <button type="button"
  class="sb-attendance-note"
  aria-label="Dienstbucheintrag erstellen">
  ▤
</button>

            <button type="button"
              class="sb-attendance-clock"
              data-service-book-clock
              aria-label="Abwesenheit oder Verspätung bearbeiten">
              ◷
            </button>
            ` : ""}
          </div>
        </div>

        <input type="hidden"
          data-service-book-late
          value="${lateMinutes || ""}">

        <input type="hidden"
          data-service-book-reason
          value="${escapeHtml(reason)}">
      </article>
    `;
  }).join("") || '<p class="muted">Keine Mitglieder vorhanden.</p>';

  if (canManage()) list.querySelectorAll(".sb-attendance-note").forEach(button => {
  button.addEventListener("click", async () => {
    const entry = button.closest("[data-service-book-entry]");
    const memberId = entry.dataset.serviceBookEntry;
    const memberName = entry.querySelector(
      ".sb-attendance-person strong"
    ).textContent;

    const eventId = window.currentServiceBookEventId;
    const entries = $("memberNoteDialogEntries");

    window.currentServiceBookNoteMemberId = memberId;

    $("memberNoteDialogName").textContent = memberName;
    $("memberNoteDialogText").value = "";
    $("memberNoteDialogMessage").textContent = "";
    $("memberNoteDialogSentiment").value = "positive";

    $("memberNoteDialog").showModal();

    entries.innerHTML =
      '<p class="muted">Einträge werden geladen …</p>';

    try {
      const { data, error } = await getSupabase()
        .from("service_book_member_notes")
        .select("id, note, sentiment, created_at")
        .eq("event_id", eventId)
        .eq("member_id", memberId)
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!data || data.length === 0) {
        entries.innerHTML =
          '<p class="muted">Noch keine Einträge zu diesem Dienst vorhanden.</p>';
        return;
      }

      entries.innerHTML = data.map(note => {
        const sentimentLabel =
          note.sentiment === "positive"
            ? "Positiv"
            : note.sentiment === "negative"
              ? "Negativ"
              : "Noch nicht kategorisiert";

        const date = note.created_at
          ? new Date(note.created_at).toLocaleString("de-DE")
          : "";

        return `
          <div class="panel">
            <strong>${sentimentLabel}</strong>
            <p>${escapeHtml(note.note)}</p>
            <small class="muted">${date}</small>
          </div>
        `;
      }).join("");

    } catch (error) {
      entries.textContent =
        "Einträge konnten nicht geladen werden: " + error.message;
    }
  });
});
  
  function updateEntry(entry, status) {
    entry.classList.remove(
      "status-present", "status-late", "status-absent"
    );
    entry.classList.add("status-" + status);

    entry.dataset.status = status;

    const current = entry.querySelector(".sb-attendance-current");
    const late = Number(
      entry.querySelector("[data-service-book-late]").value || 0
    );

    current.textContent =
      status === "absent" ? "Abwesend" :
      status === "late" ? `Verspätet – ${late} Minuten` :
      "Anwesend";

    if (status === "present") {
      entry.querySelector("[data-service-book-late]").value = "";
      entry.querySelector("[data-service-book-reason]").value = "";
    }
  }

  function openAttendanceDialog(entry) {
  selectedEntry = entry;

  const name = entry.querySelector(".sb-attendance-person strong");
  dialogMember.textContent = name.textContent;

  const savedReason = entry.querySelector(
    "[data-service-book-reason]"
  ).value.trim();

  const reasonTypes = [
    "Krank",
    "Urlaub",
    "Feier",
    "Abwesend",
    "Unentschuldigt",
    "Sonstiges"
  ];

  const reasonType = $("serviceBookAttendanceReasonType");

  const matchedType = reasonTypes.find(type =>
    savedReason === type || savedReason.startsWith(type + ": ")
  );

  reasonType.value = matchedType || "";

  dialogReason.value = matchedType
    ? savedReason === matchedType
      ? ""
      : savedReason.slice(matchedType.length + 2)
    : savedReason;

  dialogLate.value =
    entry.querySelector("[data-service-book-late]").value;

  dialog.showModal();
}

  if (canManage()) list.querySelectorAll("[data-service-book-clock]").forEach(button => {
    button.addEventListener("click", () => {
      openAttendanceDialog(
        button.closest("[data-service-book-entry]")
      );
    });
  });

  $("serviceBookAttendanceDialogSave").onclick = () => {
  if (!selectedEntry) return;

  const reasonType = $("serviceBookAttendanceReasonType").value;
  const reasonText = dialogReason.value.trim();

  const lateValue = dialogLate.value.trim();
  const lateMinutes = lateValue === "" ? 0 : Number(lateValue);

  if (
    lateValue !== "" &&
    (!Number.isInteger(lateMinutes) || lateMinutes < 1)
  ) {
    window.JF_DIALOG.alert("Bitte gib eine gültige Verspätung in Minuten ein.");
    return;
  }

  let reason = "";

  if (reasonType && reasonText) {
    reason = reasonType + ": " + reasonText;
  } else if (reasonType) {
    reason = reasonType;
  } else if (reasonText) {
    reason = "Sonstiges: " + reasonText;
  }

  selectedEntry.querySelector(
    "[data-service-book-reason]"
  ).value = reason;

  selectedEntry.querySelector(
    "[data-service-book-late]"
  ).value = lateMinutes || "";

  if (lateMinutes > 0) {
    updateEntry(selectedEntry, "late");
  } else if (selectedEntry.classList.contains("status-absent")) {
    updateEntry(selectedEntry, "absent");
  }

  dialog.close();
  selectedEntry = null;
};
  
  const closeDialog = () => {
    dialog.close();
    selectedEntry = null;
  };

  $("serviceBookAttendanceDialogClose").onclick = closeDialog;
  $("serviceBookAttendanceDialogCancel").onclick = closeDialog;

  // Wischen: rechts = anwesend, links = abwesend.
  if (canManage()) list.querySelectorAll("[data-service-book-entry]").forEach(entry => {
    let startX = null;
    let startY = null;

    entry.addEventListener("pointerdown", event => {
      if (event.pointerType !== "touch") return;
      if (event.target.closest("button, input, textarea")) return;

      startX = event.clientX;
      startY = event.clientY;
    });

    entry.addEventListener("pointerup", event => {
      if (event.pointerType !== "touch" || startX === null) return;

      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;

      startX = null;
      startY = null;

      if (
        Math.abs(deltaX) < 65 ||
        Math.abs(deltaX) < Math.abs(deltaY) * 1.3
      ) return;

      if (deltaX > 0) {
        updateEntry(entry, "present");
      } else {
        updateEntry(entry, "absent");
        openAttendanceDialog(entry);
      }
    });

    entry.addEventListener("pointercancel", () => {
      startX = null;
      startY = null;
    });
  });
}

  function init(options = {}) {
    getMembers = options.getMembers || (() => []);
    getAttendance = options.getAttendance || (() => []);
    getEventParticipants = options.getEventParticipants || (() => []);
    getRegistrations = options.getRegistrations || (() => []);
    getSupabase = options.getSupabase || (() => null);
    canManage = options.canManage || (() => false);
    canView = options.canView || (() => false);
    escapeHtml = options.escapeHtml || (value => String(value ?? ""));
  }

  window.JUVIS_SERVICE_BOOK_ATTENDANCE_UI = {
    init,
    render: renderServiceBookAttendance
  };
})();
