(() => {
  let getEvents = () => [];
  let getSupabase = () => null;
  let canManage = () => false;
  let canView = () => false;
  let escapeHtml = value => String(value ?? "");
  let renderAttendance = () => {};
  let renderServiceBookAttendance = () => {};

  async function render() {
  const eventId = window.currentServiceBookEventId;

  const title = $("serviceBookTitle");
  const info = $("serviceBookInfo");
  const entries = $("serviceBookEntries");
  const form = $("serviceBookForm");

  if (!eventId) {
    title.textContent = "Kein Dienst ausgewählt";
    return;
  }

  if (!canView()) {
    info.textContent = "Du hast keine Berechtigung, das Dienstbuch einzusehen.";
    form.hidden = true;
    return;
  }

  form.hidden = !canManage();

  const service = getEvents().find(
    event => String(event.id) === String(eventId)
  );

  if (!service) {
    title.textContent = "Dienst nicht gefunden";
    return;
  }

  title.textContent = service.title;

  info.textContent =
    `${new Date(service.starts_at).toLocaleString("de-DE")}` +
    (service.location ? ` · ${service.location}` : "");

  const attendanceEvent = $("attendanceEvent");

if (attendanceEvent) {
  attendanceEvent.innerHTML =
    `<option value="${escapeHtml(eventId)}">${escapeHtml(service.title)}</option>`;

  attendanceEvent.value = String(eventId);
}

renderAttendance();
renderServiceBookAttendance();
  
  entries.textContent = "Dienstbucheinträge werden geladen …";

  const { data, error } = await getSupabase()
    .from("service_book_entries")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });

  if (error) {
    entries.textContent = "Fehler beim Laden: " + error.message;
    return;
  }

  entries.innerHTML = (data || []).map(entry => `
  <div class="entry">
    <div class="grow">
      <small>${escapeHtml(new Date(entry.created_at).toLocaleString("de-DE"))}</small>
      <p style="white-space:pre-wrap;">${escapeHtml(entry.entry)}</p>
    </div>

${canManage() ? `
    <button type="button" class="tiny"
      data-edit-service-entry="${escapeHtml(entry.id)}">
      Bearbeiten
    </button>

    <button type="button" class="tiny"
      data-delete-service-entry="${escapeHtml(entry.id)}">
      Löschen
    </button>
    ` : ""}
  </div>
`).join("") || '<p class="muted">Noch keine Einträge vorhanden.</p>';
}

  function bindBackButton(showPage) {
    const button = document.getElementById("serviceBookBack");
    if (button) button.onclick = () => showPage("events");
  }

  function init(options = {}) {
    getEvents = options.getEvents || (() => []);
    getSupabase = options.getSupabase || (() => null);
    canManage = options.canManage || (() => false);
    canView = options.canView || (() => false);
    escapeHtml = options.escapeHtml || (value => String(value ?? ""));
    renderAttendance = options.renderAttendance || (() => {});
    renderServiceBookAttendance = options.renderServiceBookAttendance || (() => {});
  }

  window.JUVIS_SERVICE_BOOK_UI = { init, render, bindBackButton };
})();
