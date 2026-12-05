(() => {
  const $ = id => document.getElementById(id);
  let canManage = () => false;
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
        const { error } = await getSupabase().from("attendance").upsert({
          event_id: eventId,
          member_id: memberId,
          status,
          late_minutes: lateMinutes,
          excuse_reason: status === "absent" ? excuseReason : null,
          recorded_by: getUserId()
        }, { onConflict: "event_id,member_id" });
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
    if (!canManage()) {
      message.textContent = "Nur Betreuer und Administratoren dürfen Anwesenheit speichern.";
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