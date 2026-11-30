
(() => {
  "use strict";

  const cfg = window.JUVIS_CONFIG || {};

  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    console.error("JUVIS Spindkontrolle: Supabase-Konfiguration fehlt.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  let currentUser = null;
  let currentRole = "member";
  let initialized = false;

  const nav = document.getElementById("nav");
  const main = document.querySelector("#appView main");

  if (!nav || !main) {
    console.error("JUVIS Spindkontrolle: Navigation oder Hauptbereich fehlt.");
    return;
  }

  // Navigation ergänzen
  if (!nav.querySelector('[data-page="lockerInspection"]')) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = "lockerInspection";
    button.innerHTML = `
      <span class="nav-icon">▣</span>
      <span class="nav-label">Spindkontrolle</span>
    `;
    button.classList.add("hidden");
    nav.insertBefore(button, document.getElementById("logout"));
  }

  // Seitenbereich ergänzen
  if (!document.getElementById("lockerInspection")) {
    const section = document.createElement("section");
    section.id = "lockerInspection";
    section.className = "page hidden";
    section.innerHTML = `
      <div class="panel">
        <h2>Spindkontrolle</h2>
        <p class="muted">
          Kontrollgänge werden einem vorhandenen Dienst zugeordnet.
          Nur Spinde mit Auffälligkeiten müssen dokumentiert werden.
        </p>

        <label for="lockerEvent">Dienst auswählen</label>
        <select id="lockerEvent">
          <option value="">Dienste werden geladen …</option>
        </select>

        <button type="button" id="lockerStartInspection">
          Kontrollgang starten
        </button>
        <p id="lockerMessage" class="muted"></p>
      </div>

      <div class="panel">
        <h2>Aktuelle Kontrollgänge</h2>
        <div id="lockerInspectionList">
          <p class="muted">Wird geladen …</p>
        </div>
      </div>
    `;
    main.appendChild(section);
  }

  const $ = id => document.getElementById(id);

  function message(text, error = false) {
    const element = $("lockerMessage");
    if (!element) return;

    element.textContent = text;
    element.classList.toggle("dangertext", error);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function updateAccess() {
    const allowed = ["admin", "leader"].includes(currentRole);
    const button = nav.querySelector('[data-page="lockerInspection"]');

    button?.classList.toggle("hidden", !allowed);

    if (!allowed && document.getElementById("lockerInspection")
      .classList.contains("hidden") === false) {
      document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("hidden", page.id !== "home");
      });
      button?.classList.remove("active");
    }
  }

  async function checkUser(user) {
    currentUser = user || null;
    currentRole = "member";

    if (!user) {
      updateAccess();
      return;
    }

    const { data, error } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("JUVIS Spindkontrolle – Rollenprüfung:", error);
      updateAccess();
      return;
    }

    currentRole = data?.role || "member";
    updateAccess();

    if (["admin", "leader"].includes(currentRole)) {
      await loadEvents();
      await loadInspections();
    }
  }

  async function loadEvents() {
    const select = $("lockerEvent");
    if (!select) return;

    const { data, error } = await db
      .from("events")
      .select("id, title, starts_at")
      .order("starts_at", { ascending: false })
      .limit(100);

    if (error) {
      select.innerHTML = '<option value="">Dienste konnten nicht geladen werden</option>';
      message("Fehler beim Laden der Dienste: " + error.message, true);
      return;
    }

    select.innerHTML =
      '<option value="">Dienst auswählen …</option>' +
      (data || []).map(event => {
        const date = event.starts_at
          ? new Date(event.starts_at).toLocaleDateString("de-DE")
          : "";

        return `
          <option value="${escapeHtml(event.id)}">
            ${escapeHtml(date)} – ${escapeHtml(event.title)}
          </option>
        `;
      }).join("");
  }

  async function loadInspections() {
    const list = $("lockerInspectionList");
    if (!list) return;

    const { data, error } = await db
      .from("locker_inspections")
      .select(`
        id,
        event_id,
        inspected_at,
        status,
        events (title, starts_at)
      `)
      .order("inspected_at", { ascending: false })
      .limit(30);

    if (error) {
      list.innerHTML = `
        <p class="dangertext">
          Kontrollgänge konnten nicht geladen werden:
          ${escapeHtml(error.message)}
        </p>
      `;
      return;
    }

    if (!data?.length) {
      list.innerHTML = '<p class="muted">Noch keine Kontrollgänge vorhanden.</p>';
      return;
    }

    list.innerHTML = data.map(item => {
      const date = new Date(item.inspected_at).toLocaleString("de-DE");
      const status = item.status === "completed"
        ? "Abgeschlossen"
        : "In Bearbeitung";

      return `
        <article class="locker-inspection-card">
          <strong>${escapeHtml(item.events?.title || "Dienst")}</strong>
          <div class="muted">${escapeHtml(date)}</div>
          <div>${status}</div>
        </article>
      `;
    }).join("");
  }

  async function startInspection() {
    if (!currentUser || !["admin", "leader"].includes(currentRole)) {
      message("Keine Berechtigung für diese Funktion.", true);
      return;
    }

    const eventId = $("lockerEvent").value;

    if (!eventId) {
      message("Bitte zuerst einen Dienst auswählen.", true);
      return;
    }

    const button = $("lockerStartInspection");
    button.disabled = true;

    const { error } = await db
      .from("locker_inspections")
      .insert({
        event_id: eventId,
        created_by: currentUser.id
      });

    button.disabled = false;

    if (error) {
      message("Kontrollgang konnte nicht gestartet werden: " + error.message, true);
      return;
    }

    message("Kontrollgang wurde gestartet.");
    await loadInspections();
  }

  $("lockerStartInspection").addEventListener("click", startInspection);

  // Bestehende Navigation verwenden
  nav.addEventListener("click", event => {

    const pageTitle = document.getElementById("pageTitle");
if (pageTitle) pageTitle.textContent = "Spindkontrolle";
    
    const button = event.target.closest('[data-page="lockerInspection"]');
    if (!button) return;

    if (!["admin", "leader"].includes(currentRole)) {
      message("Du hast keine Berechtigung für die Spindkontrolle.", true);
      return;
    }

    loadEvents();
    loadInspections();
  });

  // Anmeldung und Abmeldung beobachten
  db.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      checkUser(session?.user || null);
    }, 0);
  });

  async function initialize() {
    if (initialized) return;
    initialized = true;

    const { data, error } = await db.auth.getSession();

    if (error) {
      console.error("JUVIS Spindkontrolle – Sitzung:", error);
      return;
    }

    await checkUser(data.session?.user || null);
  }

  initialize();
})();
