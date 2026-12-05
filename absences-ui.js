(() => {
  let getMembers = () => [];
  let getEvents = () => [];
  let canEdit = () => false;
  let getSupabase = () => null;
  let canManage = () => false;
  let escapeHtml = value => String(value ?? "");

  async function render() {
  const list = $("absenceList");
  const summary = $("absenceSummary");
  const memberFilter = $("absenceMemberFilter");
  const reasonFilter = $("absenceReasonFilter");
  const fromFilter = $("absenceFrom");
  const toFilter = $("absenceTo");

  if (!canManage()) {
    list.textContent = "Nur Betreuer und Administratoren dürfen die Fehlzeiten einsehen.";
    return;
  }

  const selectedMember = memberFilter.value;

  memberFilter.innerHTML =
    '<option value="">Alle Mitglieder</option>' +
    getMembers()
      .filter(member => !member.leave_date)
      .slice()
      .sort((a, b) =>
        `${a.last_name} ${a.first_name}`.localeCompare(
          `${b.last_name} ${b.first_name}`, "de"
        )
      )
      .map(member => `
        <option value="${escapeHtml(member.id)}">
          ${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}
        </option>
      `).join("");

  memberFilter.value = selectedMember;

  list.textContent = "Fehlzeiten werden geladen …";

  const { data, error } = await getSupabase()
    .from("attendance")
    .select("*")
    .eq("status", "absent")
    .order("created_at", { ascending: false });

  if (error) {
    list.textContent = "Fehler beim Laden: " + error.message;
    return;
  }

  let absences = (data || []).map(item => {
    const member = getMembers().find(entry => String(entry.id) === String(item.member_id));
    const event = getEvents().find(entry => String(entry.id) === String(item.event_id));
    return {
      ...item,
      first_name: member?.first_name || "Unbekannt",
      last_name: member?.last_name || "Mitglied",
      event_title: event?.title || "Dienst",
      event_date: event?.starts_at || item.created_at
    };
  });

  if (memberFilter.value) {
    absences = absences.filter(item =>
      String(item.member_id) === String(memberFilter.value)
    );
  }

  if (reasonFilter.value) {
  absences = absences.filter(item => {
    const reason = item.excuse_reason || "Unentschuldigt";

    return reason === reasonFilter.value ||
      reason.startsWith(reasonFilter.value + ": ");
  });
}

  if (fromFilter.value) {
    absences = absences.filter(item =>
      item.event_date >= fromFilter.value
    );
  }

  if (toFilter.value) {
    absences = absences.filter(item =>
      item.event_date.slice(0, 10) <= toFilter.value
    );
  }

  const unexcused = absences.filter(item =>
    !item.excuse_reason || item.excuse_reason === "Unentschuldigt"
  ).length;

  summary.innerHTML = `
    <p><strong>${absences.length}</strong> Fehlzeiten insgesamt</p>
    <p style="color:#ef4444;">
      <strong>${unexcused}</strong> unentschuldigte Fehlzeiten
    </p>
  `;

    list.innerHTML = absences.map(item => {
    const reason = item.excuse_reason || "Unentschuldigt";
    const isUnexcused = reason === "Unentschuldigt";

    return `
      <div class="entry">
        <div class="grow">
          <strong>${escapeHtml(item.first_name)} ${escapeHtml(item.last_name)}</strong>
          <small>${escapeHtml(item.event_title)}</small>
          <small>${escapeHtml(new Date(item.event_date).toLocaleDateString("de-DE"))}</small>

          <p style="color:${isUnexcused ? "#ef4444" : "inherit"};">
            ${escapeHtml(reason)}
          </p>

          ${canEdit() ? `<select data-absence-reason="${escapeHtml(item.id)}">
            <option value="">Bitte Grund auswählen</option>
            <option value="Krank">Krank</option>
            <option value="Urlaub">Urlaub</option>
            <option value="Feier">Feier</option>
            <option value="Abwesend">Abwesend</option>
            <option value="Unentschuldigt">Unentschuldigt</option>
          </select>

          <button type="button" class="tiny"
            data-save-absence="${escapeHtml(item.id)}">
            Grund speichern
          </button>` : ""}
        </div>
      </div>
    `;
  }).join("") || '<p class="muted">Keine Fehlzeiten gefunden.</p>';
    list.querySelectorAll("[data-save-absence]").forEach(button => {
    button.addEventListener("click", async () => {
      const absenceId = button.dataset.saveAbsence;
      const select = list.querySelector(
        `[data-absence-reason="${absenceId}"]`
      );

      const reason = select.value;

      if (!reason) {
        alert("Bitte zuerst einen Abwesenheitsgrund auswählen.");
        return;
      }

      button.disabled = true;
      button.textContent = "Wird gespeichert …";

      try {
        const { error } = await getSupabase()
          .from("attendance")
          .update({
            excuse_reason: reason
          })
          .eq("id", absenceId);

        if (error) throw error;

        await render();
      } catch (error) {
        alert("Fehler beim Speichern: " + error.message);
        button.disabled = false;
        button.textContent = "Grund speichern";
      }
    });
  });
}

  function bindFilters(render) {
    ["absenceMemberFilter", "absenceReasonFilter", "absenceFrom", "absenceTo"]
      .forEach(id => {
        document.getElementById(id)?.addEventListener("change", render);
      });
  }

  function init(options = {}) {
    getMembers = options.getMembers || (() => []);
    getEvents = options.getEvents || (() => []);
    getSupabase = options.getSupabase || (() => null);
    canManage = options.canManage || (() => false);
    canEdit = options.canEdit || (() => false);
    escapeHtml = options.escapeHtml || (value => String(value ?? ""));
  }

  window.JUVIS_ABSENCES_UI = { init, render, bindFilters };
})();
