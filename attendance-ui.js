(() => {
  let getMembers = () => [];
  let getAttendance = () => [];
  let getEventParticipants = () => [];
  let getRegistrations = () => [];
  let canManage = () => false;
  let canEditExisting = () => true;
  let requestCorrection = async () => false;
  let escapeHtml = value => String(value ?? "");
  const $ = id => document.getElementById(id);

  function render() {
  const list = $("attendanceList");
  const saveButton = $("saveAttendance");
  const eventId = $("attendanceEvent")?.value;

  if (!list) return;

  if (!canManage()) {
    list.innerHTML = '<p class="muted">Nur Betreuer und Administratoren dürfen Anwesenheit erfassen.</p>';
    if (saveButton) saveButton.hidden = true;
    return;
  }

  if (!eventId) {
    list.innerHTML = '<p class="muted">Bitte zuerst einen Dienst auswählen.</p>';
    if (saveButton) saveButton.hidden = false;
    return;
  }

  if (saveButton) saveButton.hidden = false;

  const participantIds = getEventParticipants()
    .filter(item => String(item.event_id) === String(eventId))
    .map(item => String(item.member_id));

  list.innerHTML = getMembers()
    .filter(member => !member.leave_date && participantIds.includes(String(member.id)))
    .slice()
    .sort((a, b) =>
      `${a.last_name} ${a.first_name}`.localeCompare(
        `${b.last_name} ${b.first_name}`, "de"
      )
    )
    .map(member => {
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
      const reason = record?.excuse_reason || "";

      const present = status === "present";
      const late = status === "late";
      const absent = status === "absent";

      const statusText = pendingCancellation ? "Abgemeldet" :
        late ? "Verspätet" :
        present ? "Anwesend" : "Abwesend";

      const statusColor = absent ? "#ef4444" :
        late ? "#f59e0b" : "#22c55e";

      const statusBackground = absent ? "#592327" :
        late ? "#493718" : "#183b2b";

      const subtitle = pendingCancellation
        ? (registration.reason || "Ohne Begründung")
        : late
          ? `${lateMinutes} Minuten verspätet`
          : absent
            ? (reason || "Unentschuldigt")
          : present && lateMinutes > 0
            ? `${lateMinutes} Minuten verspätet`
            : "Pünktlich";

      return `
        <div class="entry attendance-entry"
             style="touch-action:pan-y;">

          <div class="icon">♙</div>

          <div class="grow attendance-member">
            <strong class="attendance-name">
              ${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}
            </strong>

            <small class="attendance-subtitle">
              ${escapeHtml(subtitle)}
            </small>

            <div data-attendance-label
              style="
                display:inline-block;
                margin-top:7px;
                padding:6px 10px;
                border-radius:8px;
                font-weight:600;
                color:${pendingCancellation ? "#ef4444" : statusColor};
                background:${pendingCancellation ? "#592327" : statusBackground};
              ">
              ${statusText}
            </div>
          </div>

          <div class="attendance-status">
            <select
              data-attendance-member="${escapeHtml(member.id)}"
              style="display:none!important;"
              aria-hidden="true"
              tabindex="-1">
              <option value="present" ${present ? "selected" : ""}></option>
              <option value="late" ${late ? "selected" : ""}></option>
              <option value="absent" ${absent ? "selected" : ""}></option>
            </select>

            <input type="hidden"
              data-late-minutes-input="${escapeHtml(member.id)}"
              value="${lateMinutes}">

            <input type="hidden"
              data-excuse-reason="${escapeHtml(member.id)}"
              value="${escapeHtml(reason)}">

            ${record && !canEditExisting() ? `
            <button type="button" class="secondary"
              data-attendance-correction="${escapeHtml(member.id)}">
              Korrektur beantragen
            </button>
            ` : `
            <button type="button"
              class="secondary"
              data-attendance-details="${escapeHtml(member.id)}"
              title="Anwesenheit bearbeiten"
              style="font-size:22px;padding:10px 13px;">
              ◷
            </button>
            `}
          </div>
        </div>
      `;
    })
    .join("") || '<p class="muted">Keine Mitglieder vorhanden.</p>';

  const dialog = $("attendanceDialog");
  const closeButton = $("attendanceDialogClose");
  const cancelButton = $("attendanceDialogCancel");
  const saveDialogButton = $("attendanceDialogSave");
  const lateArea = $("attendanceDialogLate");
  const absentArea = $("attendanceDialogAbsent");
  const lateField = $("attendanceLateMinutes");
  const reasonField = $("attendanceExcuseReason");
  const freeTextWrap = $("attendanceFreeTextWrap");
  const freeTextField = $("attendanceFreeText");

  let activeEntry = null;

  function closeDialog() {
    if (dialog.open) dialog.close();
    activeEntry = null;
  }

  function openDialog(entry, mode) {
    activeEntry = entry;

    const name = entry.querySelector(".attendance-name").textContent.trim();
    const select = entry.querySelector("[data-attendance-member]");
    const lateInput = entry.querySelector("[data-late-minutes-input]");
    const reasonInput = entry.querySelector("[data-excuse-reason]");

    $("attendanceDialogMember").textContent = name;

    lateArea.hidden = mode !== "late";
    absentArea.hidden = mode !== "absent";

    if (mode === "late") {
      $("attendanceDialogTitle").textContent = "Verspätung eintragen";
      lateField.value = lateInput.value || "";
    } else {
      $("attendanceDialogTitle").textContent = "Abwesenheit eintragen";

      const savedReason = reasonInput.value || "";
      const isFreeText = savedReason.startsWith("Freitext: ");

      reasonField.value = isFreeText ? "Freitext" : savedReason;
      freeTextField.value = isFreeText
        ? savedReason.substring(10)
        : "";

      freeTextWrap.hidden = !isFreeText;
    }

    if (!dialog.open) dialog.showModal();
  }

  closeButton.onclick = closeDialog;
  cancelButton.onclick = closeDialog;

  reasonField.onchange = () => {
    freeTextWrap.hidden = reasonField.value !== "Freitext";
  };

  saveDialogButton.onclick = () => {
    if (!activeEntry) return;

    const select = activeEntry.querySelector("[data-attendance-member]");
    const lateInput = activeEntry.querySelector("[data-late-minutes-input]");
    const reasonInput = activeEntry.querySelector("[data-excuse-reason]");
    const subtitle = activeEntry.querySelector(".attendance-subtitle");
    const badge = activeEntry.querySelector("[data-attendance-label]");

    if (!lateArea.hidden) {
      const minutes = Number(lateField.value);

      if (!Number.isInteger(minutes) || minutes < 1) {
        $("attendanceDialogTitle").textContent =
          "Bitte gültige Verspätungsminuten eintragen";
        return;
      }

      select.value = "late";
      lateInput.value = minutes;
      reasonInput.value = "";

      subtitle.textContent = `${minutes} Minuten verspätet`;
      badge.textContent = "Verspätet";
      badge.style.color = "#f59e0b";
      badge.style.background = "#493718";

    } else {
      const reason = reasonField.value;

      if (reason === "Freitext") {
        const freeText = freeTextField.value.trim();

        if (!freeText) {
          $("attendanceDialogTitle").textContent =
            "Bitte einen Freitext eintragen";
          return;
        }

        reasonInput.value = `Freitext: ${freeText}`;
      } else {
        reasonInput.value = reason;
      }

      select.value = "absent";
      lateInput.value = "0";

      subtitle.textContent = reasonInput.value || "Unentschuldigt";
      badge.textContent = "Abwesend";
      badge.style.color = "#ef4444";
      badge.style.background = "#592327";
    }

    closeDialog();
  };

  list.querySelectorAll("[data-attendance-correction]").forEach(button => {
    button.onclick = async () => {
      const memberId = button.dataset.attendanceCorrection;
      const record = getAttendance().find(entry =>
        String(entry.event_id) === String(eventId) &&
        String(entry.member_id) === String(memberId)
      );
      if (!record || canEditExisting()) return;

      const labels = { present: "anwesend", late: "verspätet", absent: "abwesend" };
      const choice = await window.JF_DIALOG.prompt(
        "Gewünschter Status: anwesend, verspätet oder abwesend",
        labels[record.status] || "anwesend"
      );
      if (choice === null) return;
      const normalized = choice.trim().toLowerCase();
      const status = normalized === "anwesend" || normalized === "present" ? "present"
        : normalized === "verspätet" || normalized === "verspaetet" || normalized === "late" ? "late"
        : normalized === "abwesend" || normalized === "absent" ? "absent" : null;
      if (!status) {
        window.JF_DIALOG.alert("Bitte anwesend, verspätet oder abwesend eingeben.");
        return;
      }

      let lateMinutes = 0;
      let excuseReason = "";
      if (status === "late") {
        lateMinutes = Number(await window.JF_DIALOG.prompt("Wie viele Minuten Verspätung?", String(record.late_minutes || 5)));
        if (!Number.isInteger(lateMinutes) || lateMinutes < 1) return;
      }
      if (status === "absent") {
        excuseReason = await window.JF_DIALOG.prompt("Abwesenheitsgrund:", record.excuse_reason || "Unentschuldigt");
        if (excuseReason === null) return;
      }
      const note = await window.JF_DIALOG.prompt("Begründung für die gewünschte Korrektur (optional):", "");
      if (note === null) return;

      button.disabled = true;
      try {
        await requestCorrection(memberId, {
          current_status: record.status,
          proposed_status: status,
          proposed_late_minutes: lateMinutes,
          proposed_excuse_reason: status === "absent" ? excuseReason : null,
          request_note: note.trim() || null
        });
        button.textContent = "Antrag eingereicht";
      } catch (error) {
        window.JF_DIALOG.alert("Korrekturantrag fehlgeschlagen: " + error.message);
        button.disabled = false;
      }
    };
  });

  list.querySelectorAll("[data-attendance-details]").forEach(button => {
    button.onclick = () => {
      const entry = button.closest(".attendance-entry");
      const select = entry.querySelector("[data-attendance-member]");

      openDialog(entry, select.value === "absent" ? "absent" : "late");
    };
  });

  list.querySelectorAll(".attendance-entry").forEach(entry => {
    let startX = 0;
    let startY = 0;

    entry.addEventListener("touchstart", event => {
      startX = event.changedTouches[0].clientX;
      startY = event.changedTouches[0].clientY;
    }, { passive: true });

    entry.addEventListener("touchend", event => {
      if (event.target.closest("button, input, select, label")) return;
      const memberId = entry.querySelector("[data-attendance-member]")?.dataset.attendanceMember;
      const hasExistingRecord = getAttendance().some(record =>
        String(record.event_id) === String(eventId) &&
        String(record.member_id) === String(memberId)
      );
      if (hasExistingRecord && !canEditExisting()) return;

      const deltaX = event.changedTouches[0].clientX - startX;
      const deltaY = event.changedTouches[0].clientY - startY;

      if (Math.abs(deltaX) < 60 ||
          Math.abs(deltaX) < Math.abs(deltaY)) return;

      const select = entry.querySelector("[data-attendance-member]");
      const lateInput = entry.querySelector("[data-late-minutes-input]");
      const reasonInput = entry.querySelector("[data-excuse-reason]");
      const badge = entry.querySelector("[data-attendance-label]");
      const subtitle = entry.querySelector(".attendance-subtitle");

      if (deltaX < 0) {
        select.value = "absent";
        lateInput.value = "0";

        badge.textContent = "Abwesend";
        badge.style.color = "#ef4444";
        badge.style.background = "#592327";

        subtitle.textContent = reasonInput.value || "Unentschuldigt";

        openDialog(entry, "absent");

      } else {
        select.value = "present";
        lateInput.value = "0";
        reasonInput.value = "";

        badge.textContent = "Anwesend";
        badge.style.color = "#22c55e";
        badge.style.background = "#183b2b";

        subtitle.textContent = "Pünktlich";
      }
    }, { passive: true });
  });
}

  function init(options = {}) {
    getMembers = options.getMembers || (() => []);
    getAttendance = options.getAttendance || (() => []);
    getEventParticipants = options.getEventParticipants || (() => []);
    getRegistrations = options.getRegistrations || (() => []);
    canManage = options.canManage || (() => false);
    canEditExisting = options.canEditExisting || (() => true);
    requestCorrection = options.requestCorrection || (async () => false);
    escapeHtml = options.escapeHtml || (value => String(value ?? ""));
  }

  window.JUVIS_ATTENDANCE_UI = { init, render };
})();
