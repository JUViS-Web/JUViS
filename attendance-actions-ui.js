(() => {
  const $ = id => document.getElementById(id);
  let canManage = () => false;
  let canEditExisting = () => false;
  let canRequestCorrection = () => false;
  let getAttendance = () => [];
  let showMessage = () => {};
  let getSupabase = () => null;
  let getUserId = () => null;
  let getCurrentEventId = () => null;
  let setCurrentEventId = () => {};
  let reload = async () => {};
  let render = () => {};
  let renderServiceBook = async () => {};
  let showPage = () => {};

  function bindControls() {
    $("memberSearch").oninput = render;
    if ($("attendanceEvent")) $("attendanceEvent").onchange = render;

    $("attendanceOpenServiceBook").onclick = () => {
      const eventId = $("attendanceEvent").value;
      if (!eventId) {
        $("attendanceMessage").textContent = "Bitte zuerst einen Dienst auswählen.";
        return;
      }
      setCurrentEventId(eventId);
      showPage("serviceBook");
      renderServiceBook();
    };

    $("saveAttendance").onclick = saveAttendance;
    $("saveServiceBookAttendance").onclick = saveServiceBookAttendance;
  }

  async function saveAttendance() {
    if (!canManage()) {
      showMessage("Nur Betreuer und Administratoren dürfen Anwesenheit speichern.");
      return;
    }
    const eventId = $("attendanceEvent").value;
    if (!eventId) {
      $("attendanceMessage").textContent = "Bitte zuerst einen Dienst auswählen.";
      return;
    }
    const selects = [...document.querySelectorAll("[data-attendance-member]")];
    if (!selects.length) {
      $("attendanceMessage").textContent = "Keine Mitglieder zum Speichern gefunden.";
      return;
    }
    const button = $("saveAttendance");
    button.disabled = true;
    $("attendanceMessage").textContent = "Anwesenheit wird gespeichert …";
    try {
      for (const select of selects) {
        const memberId = select.dataset.attendanceMember;
        const status = select.value;
        const lateInput = document.querySelector(`[data-late-minutes-input="${memberId}"]`);
        const reasonInput = document.querySelector(`[data-excuse-reason="${memberId}"]`);
        const lateMinutes = Number(lateInput?.value || 0);
        const excuseReason = reasonInput?.value.trim() || "";
        const existing = getAttendance().find(record =>
          String(record.event_id) === String(eventId) &&
          String(record.member_id) === String(memberId)
        );
        if (!Number.isInteger(lateMinutes) || lateMinutes < 0 ||
            (status === "late" && lateMinutes < 1) ||
            (status !== "late" && lateMinutes > 0)) {
          throw new Error("Bitte prüfe den Anwesenheitsstatus und die Verspätungsminuten.");
        }
        if (!status) {
          const { error } = await getSupabase().from("attendance").delete()
            .eq("event_id", eventId).eq("member_id", memberId);
          if (error) throw error;
          continue;
        }
        if (existing && !canEditExisting()) {
          const unchanged = existing.status === status &&
            Number(existing.late_minutes || 0) === lateMinutes &&
            String(existing.excuse_reason || "") === String(status === "absent" ? excuseReason : "");
          if (unchanged) continue;
          if (!canRequestCorrection()) {
            throw new Error("Ein bestehender Eintrag darf nicht direkt geändert werden.");
          }
          const note = await window.JF_DIALOG.prompt("Begründung für die gewünschte Korrektur (optional):", "");
          if (note === null) continue;
          const { error } = await getSupabase().from("attendance_correction_requests").insert({
            event_id: eventId,
            member_id: memberId,
            requested_by: getUserId(),
            current_status: existing.status,
            proposed_status: status,
            proposed_late_minutes: lateMinutes,
            proposed_excuse_reason: status === "absent" ? excuseReason : null,
            request_note: note.trim() || null
          });
          if (error) throw error;
          continue;
        }

        const query = existing
          ? getSupabase().from("attendance").update({
              status, late_minutes: lateMinutes,
              excuse_reason: status === "absent" ? excuseReason : null,
              recorded_by: getUserId()
            }).eq("event_id", eventId).eq("member_id", memberId)
          : getSupabase().from("attendance").insert({
              event_id: eventId, member_id: memberId, status,
              late_minutes: lateMinutes,
              excuse_reason: status === "absent" ? excuseReason : null,
              recorded_by: getUserId()
            });
        const { error } = await query;
        if (error) throw error;
      }
      await reload();
      await renderServiceBook();
      $("attendanceMessage").textContent = "Anwesenheit erfolgreich gespeichert.";
    } catch (error) {
      $("attendanceMessage").textContent = "Fehler beim Speichern: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  async function saveServiceBookAttendance() {
    const button = $("saveServiceBookAttendance");
    const message = $("serviceBookAttendanceMessage");
    const eventId = getCurrentEventId();
    if (!canEditExisting()) {
      message.textContent = "Diese Anwesenheitskontrolle ist nur zur Ansicht verfügbar. Korrekturen müssen beantragt werden.";
      return;
    }
    if (!eventId) {
      message.textContent = "Kein Dienst ausgewählt.";
      return;
    }
    const entries = [...$("serviceBookAttendanceList").querySelectorAll("[data-service-book-entry]")];
    if (!entries.length) {
      message.textContent = "Keine Mitglieder zum Speichern gefunden.";
      return;
    }
    button.disabled = true;
    message.textContent = "Anwesenheit wird gespeichert …";
    try {
      for (const entry of entries) {
        const memberId = entry.dataset.serviceBookEntry;
        const status = entry.dataset.status ||
          (entry.classList.contains("status-absent") ? "absent" :
           entry.classList.contains("status-late") ? "late" : "present");
        const lateValue = entry.querySelector("[data-service-book-late]").value.trim();
        const reason = entry.querySelector("[data-service-book-reason]").value.trim();
        const lateMinutes = lateValue === "" ? 0 : Number(lateValue);
        if (status === "late" && (!Number.isInteger(lateMinutes) || lateMinutes < 1)) {
          throw new Error("Bitte trage für verspätete Mitglieder eine gültige Minutenzahl ein.");
        }
        const { error } = await getSupabase().from("attendance").upsert({
          event_id: eventId,
          member_id: memberId,
          status,
          late_minutes: status === "late" ? lateMinutes : 0,
          excuse_reason: status === "absent" ? (reason || "Unentschuldigt") : null,
          recorded_by: getUserId()
        }, { onConflict: "event_id,member_id" });
        if (error) throw error;
      }
      await reload();
      await renderServiceBook();
      message.textContent = "Anwesenheit erfolgreich gespeichert.";
    } catch (error) {
      message.textContent = "Fehler beim Speichern: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function init(options = {}) {
    canManage = options.canManage || canManage;
    canEditExisting = options.canEditExisting || canEditExisting;
    canRequestCorrection = options.canRequestCorrection || canRequestCorrection;
    getAttendance = options.getAttendance || getAttendance;
    showMessage = options.showMessage || showMessage;
    getSupabase = options.getSupabase || getSupabase;
    getUserId = options.getUserId || getUserId;
    getCurrentEventId = options.getCurrentEventId || getCurrentEventId;
    setCurrentEventId = options.setCurrentEventId || setCurrentEventId;
    reload = options.reload || reload;
    render = options.render || render;
    renderServiceBook = options.renderServiceBook || renderServiceBook;
    showPage = options.showPage || showPage;
    bindControls();
  }

  window.JUVIS_ATTENDANCE_ACTIONS = { init, saveAttendance, saveServiceBookAttendance };
})();