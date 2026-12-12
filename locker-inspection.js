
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

  const BUCKET = "juvis-locker-evidence";
  const nav = document.getElementById("nav");
  const main = document.querySelector("#appView main");

  let currentUser = null;
  let currentRole = "member";
  let members = [];
  let activeInspectionId = null;
  let initialized = false;

  if (!nav || !main) {
    console.error("JUVIS Spindkontrolle: Navigation oder Hauptbereich fehlt.");
    return;
  }

  if (!nav.querySelector('[data-page="lockerInspection"]')) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = "lockerInspection";
    button.innerHTML = `
      <span class="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="juvis-nav-svg"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 3v18M15 8h.01M15 13l1.5 1.5L19 12"/></svg></span>
      <span class="nav-label">Spindkontrolle</span>
    `;
    button.classList.add("hidden");
    nav.insertBefore(button, document.getElementById("logout"));
  }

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
        <p id="lockerMessage" class="muted" aria-live="polite"></p>
      </div>

      <div class="panel">
        <h2>Kontrollgänge</h2>
        <div id="lockerInspectionList">
          <p class="muted">Wird geladen …</p>
        </div>
      </div>

      <div class="panel hidden" id="lockerDetailPanel">
        <div class="locker-detail-heading">
          <div>
            <h2 id="lockerDetailTitle">Kontrollgang</h2>
            <p id="lockerDetailMeta" class="muted"></p>
          </div>
          <button type="button" class="locker-secondary" id="lockerCloseDetail">
            Zurück
          </button>
        </div>

        <div id="lockerFindingFormWrap">
          <h3>Auffälligkeit dokumentieren</h3>
          <p class="muted">
            Ein Kontrollgang kann mehrere einzelne Befunde enthalten.
          </p>

          <form id="lockerFindingForm">
            <label for="lockerMember">Mitglied</label>
            <select id="lockerMember" required>
              <option value="">Mitglied auswählen …</option>
            </select>

            <label for="lockerNumber">Spindnummer</label>
            <input
              id="lockerNumber"
              type="text"
              maxlength="40"
              required
              placeholder="Spindnummer"
            >

            <label for="lockerFindingType">Art der Auffälligkeit</label>
            <select id="lockerFindingType" required>
              <option value="disorder">Unordnung</option>
              <option value="defect">Schaden / sonstiger Mangel</option>
            </select>

            <label for="lockerDescription">Beschreibung</label>
            <textarea
              id="lockerDescription"
              rows="3"
              maxlength="2000"
              required
              placeholder="Was wurde festgestellt?"
            ></textarea>

            <label for="lockerPhotos">
              Fotos (optional, maximal 10 MB je Foto)
            </label>
            <input
              id="lockerPhotos"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
            >
            <p class="muted">
              Erlaubte Formate: JPG, PNG, WebP und HEIC.
            </p>

            <button type="submit" id="lockerSaveFinding">
              Befund speichern
            </button>
          </form>
        </div>

        <div class="locker-findings-heading">
          <h3>Dokumentierte Auffälligkeiten</h3>
          <span id="lockerFindingCount" class="muted"></span>
        </div>

        <div id="lockerFindingList">
          <p class="muted">Noch keine Auffälligkeiten dokumentiert.</p>
        </div>

        <div class="locker-complete-wrap">
          <button
            type="button"
            id="lockerCompleteInspection"
            class="locker-secondary"
          >
            Kontrollgang abschließen
          </button>
        </div>
      </div>
    `;

    main.appendChild(section);
  }

  const $ = id => document.getElementById(id);
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic"
  ];

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }


function message(text, error = false) {
  const element = $("lockerMessage");

  if (!element) return;

  element.textContent = text;
  element.classList.toggle("error", error);
}

  
  function handleUnexpectedError(action, error) {
  console.error(
    "JUVIS Spindkontrolle – " + action + ":",
    error
  );

  const detail = error?.message
    ? " (" + error.message + ")"
    : "";

  message(
    action + " fehlgeschlagen. Bitte erneut versuchen." + detail,
    true
  );
}

  function isLockerStaff() {
    return ["admin", "leader", "jf_wart", "jf_stellvertreter", "betreuer"].includes(currentRole);
  }

  function canViewOwnLocker() {
    return ["member", "sonstige_funktion"].includes(currentRole);
  }

  function updateAccess() {
    const allowed = isLockerStaff() || canViewOwnLocker();
    const button = nav.querySelector('[data-page="lockerInspection"]');
    const startPanel = $("lockerStartInspection")?.closest(".panel");
    const listPanel = $("lockerInspectionList")?.closest(".panel");

    button?.classList.toggle("hidden", !allowed);
    if (startPanel) startPanel.hidden = !isLockerStaff();
    if (listPanel && canViewOwnLocker()) {
      const heading = listPanel.querySelector("h2");
      if (heading) heading.textContent = "Meine Spindkontrolle";
    }

    if (!allowed && !$("lockerInspection").classList.contains("hidden")) {
      document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("hidden", page.id !== "home");
      });

      button?.classList.remove("active");
      activeInspectionId = null;
    }
  }

  async function checkUser(user) {
  currentUser = user || null;
  currentRole = "member";

  if (!user) {
    members = [];
    activeInspectionId = null;
    updateAccess();
    return;
  }

  try {
    const { data, error } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    currentRole = data?.role || "member";
    updateAccess();

    if (isLockerStaff()) {
      await Promise.all([
        loadEvents(),
        loadMembers(),
        loadInspections()
      ]);
    } else if (canViewOwnLocker()) {
      await loadOwnLockerFindings();
    }

  } catch (error) {
    currentRole = "member";
    updateAccess();
    handleUnexpectedError("Benutzer- und Rollenprüfung", error);
  }
}
  
async function loadOwnLockerFindings() {
  const list = $("lockerInspectionList");
  const detail = $("lockerDetailPanel");
  if (detail) detail.classList.add("hidden");
  if (!list || !currentUser) return;

  list.innerHTML = '<p class="muted">Deine Spindkontrolle wird geladen …</p>';
  try {
    const { data: member, error: memberError } = await db
      .from("members")
      .select("id,first_name,last_name,locker_number")
      .eq("auth_user_id", currentUser.id)
      .maybeSingle();
    if (memberError) throw memberError;

    if (!member) {
      list.innerHTML = '<p class="muted">Dein Mitgliedsprofil ist noch nicht mit diesem Benutzerkonto verknüpft.</p>';
      return;
    }

    const { data, error } = await db
      .from("locker_findings")
      .select("id,locker_number,finding_type,description,status,resolution_note,created_at,locker_inspections(inspected_at),locker_finding_photos(id,storage_path)")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    if (!data?.length) {
      list.innerHTML = '<p class="muted">Für deinen Spind sind keine Auffälligkeiten dokumentiert.</p>';
      return;
    }

    list.innerHTML = data.map(item => {
      const kind = item.finding_type === "disorder" ? "Unordnung" : "Schaden / sonstiger Mangel";
      const date = item.locker_inspections?.inspected_at || item.created_at;
      const status = item.status === "resolved" ? "Erledigt" :
        item.status === "in_progress" ? "In Bearbeitung" : "Offen";
      return `
        <article class="entry">
          <div class="grow">
            <strong>Spind ${escapeHtml(item.locker_number)} · ${kind}</strong>
            <small>${escapeHtml(new Date(date).toLocaleDateString("de-DE"))} · ${status}</small>
            <p>${escapeHtml(item.description)}</p>
            ${item.resolution_note ? '<small>Rückmeldung: ' + escapeHtml(item.resolution_note) + '</small>' : ""}
            <small class="muted">${(item.locker_finding_photos || []).length} Foto(s) hinterlegt</small>
          </div>
        </article>
      `;
    }).join("");
  } catch (error) {
    list.innerHTML = '<p class="dangertext">Deine Spindkontrolle konnte nicht geladen werden.</p>';
    handleUnexpectedError("Eigene Spindkontrolle laden", error);
  }
}

async function loadEvents() {
  const select = $("lockerEvent");

  try {
    const { data, error } = await db
      .from("events")
      .select("id,title,starts_at")
      .order("starts_at", { ascending: false })
      .limit(100);

    if (error) throw error;

    select.innerHTML =
      '<option value="">Dienst auswählen …</option>' +
      (data || []).map(item => {
        const date = item.starts_at
          ? new Date(item.starts_at).toLocaleDateString("de-DE")
          : "";

        return `
          <option value="${escapeHtml(item.id)}">
            ${escapeHtml(date + " – " + item.title)}
          </option>
        `;
      }).join("");

  } catch (error) {
    select.innerHTML =
      '<option value="">Dienste konnten nicht geladen werden</option>';

    handleUnexpectedError("Dienste laden", error);
  }
}


  
async function loadMembers() {
  const select = $("lockerMember");

  try {
    const { data, error } = await db
      .from("members")
      .select("id,first_name,last_name,locker_number")
      .is("leave_date", null)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true });

    if (error) throw error;

    members = data || [];

    select.innerHTML =
      '<option value="">Mitglied auswählen …</option>' +
      members.map(member => `
        <option value="${escapeHtml(member.id)}">
          ${escapeHtml(member.last_name + ", " + member.first_name)}
          ${member.locker_number
            ? " · Spind " + escapeHtml(member.locker_number)
            : ""}
        </option>
      `).join("");

  } catch (error) {
    members = [];

    select.innerHTML =
      '<option value="">Mitglieder konnten nicht geladen werden</option>';

    handleUnexpectedError("Mitglieder laden", error);
  }
}


  
async function loadInspections() {
  const list = $("lockerInspectionList");

  try {
    const { data, error } = await db
      .from("locker_inspections")
      .select(`
        id,
        event_id,
        inspected_at,
        status,
        events(title,starts_at),
        locker_findings(id)
      `)
      .order("inspected_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    if (!data?.length) {
      list.innerHTML =
        '<p class="muted">Noch keine Kontrollgänge vorhanden.</p>';
      return;
    }

    list.innerHTML = data.map(item => {
      const date = new Date(item.inspected_at).toLocaleString("de-DE");
      const status = item.status === "completed"
        ? "Abgeschlossen"
        : "In Bearbeitung";

      const count = item.locker_findings?.length || 0;

      return `
        <article class="locker-inspection-card">
          <strong>${escapeHtml(item.events?.title || "Dienst")}</strong>
          <div class="muted">${escapeHtml(date)}</div>
          <div class="locker-card-meta">
            <span>${status}</span>
            <span>${count} ${count === 1 ? "Befund" : "Befunde"}</span>
          </div>
          <button
            type="button"
            class="locker-open-button"
            data-open-inspection="${escapeHtml(item.id)}"
          >
            Kontrollgang öffnen
          </button>
        </article>
      `;
    }).join("");

  } catch (error) {
    list.innerHTML =
      '<p class="dangertext">Kontrollgänge konnten nicht geladen werden.</p>';

    handleUnexpectedError("Kontrollgänge laden", error);
  }
}

  
async function startInspection() {
  if (!currentUser || !isLockerStaff()) {
    message("Keine Berechtigung für diese Funktion.", true);
    return;
  }

  const eventId = $("lockerEvent").value;

  if (!eventId) {
    message("Bitte zuerst einen Dienst auswählen.", true);
    return;
  }

  const button = $("lockerStartInspection");
  if (button.disabled) return;

  button.disabled = true;

  try {
    const { data, error } = await db
      .from("locker_inspections")
      .insert({
        event_id: eventId,
        created_by: currentUser.id
      })
      .select("id")
      .single();

    if (error) throw error;

    message("Kontrollgang wurde gestartet.");

    await loadInspections();
    await openInspection(data.id);

  } catch (error) {
    handleUnexpectedError("Kontrollgang starten", error);

  } finally {
    button.disabled = false;
  }
}


  
async function openInspection(id) {
  if (!isLockerStaff()) return;

  activeInspectionId = id;
  const panel = $("lockerDetailPanel");

  panel.classList.remove("hidden");
  $("lockerFindingList").innerHTML =
    '<p class="muted">Befunde werden geladen …</p>';

  try {
    const { data, error } = await db
      .from("locker_inspections")
      .select("id,status,inspected_at,events(title,starts_at)")
      .eq("id", id)
      .single();

    if (error) throw error;

    $("lockerDetailTitle").textContent =
      data.events?.title || "Kontrollgang";

    $("lockerDetailMeta").textContent =
      new Date(data.inspected_at).toLocaleString("de-DE") +
      (data.status === "completed"
        ? " · Abgeschlossen"
        : " · In Bearbeitung");

    const completed = data.status === "completed";

    $("lockerFindingFormWrap").classList.toggle("hidden", completed);
    $("lockerCompleteInspection").classList.toggle("hidden", completed);

    await loadFindings(id);

    panel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    handleUnexpectedError("Kontrollgang öffnen", error);
    panel.classList.add("hidden");
    activeInspectionId = null;
  }
}


  
async function loadFindings(inspectionId) {
  const list = $("lockerFindingList");

  try {
    const { data, error } = await db
      .from("locker_findings")
      .select(`
        id,
        member_id,
        locker_number,
        finding_type,
        description,
        status,
        resolution_note,
        created_at,
        locker_finding_photos(id,storage_path)
      `)
      .eq("inspection_id", inspectionId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const findings = data || [];

    $("lockerFindingCount").textContent =
      findings.length + (findings.length === 1 ? " Eintrag" : " Einträge");

    if (!findings.length) {
      list.innerHTML =
        '<p class="muted">Noch keine Auffälligkeiten dokumentiert.</p>';
      return;
    }

    list.innerHTML = findings.map(item => {
      const member = members.find(entry => entry.id === item.member_id);

      const name = member
        ? member.first_name + " " + member.last_name
        : "Mitglied";

      const type = item.finding_type === "disorder"
        ? "Unordnung"
        : "Schaden / sonstiger Mangel";

      const photos = item.locker_finding_photos || [];

      return `
        <article class="locker-finding-card"
          data-finding-id="${escapeHtml(item.id)}">
          <div class="locker-finding-top">
            <div>
              <strong>${escapeHtml(name)}</strong>
              <div class="muted">
                Spind ${escapeHtml(item.locker_number)} · ${type}
              </div>
            </div>
            <span class="locker-status-pill">
              ${statusLabel(item.status)}
            </span>
          </div>

          <p class="locker-finding-description">
            ${escapeHtml(item.description)}
          </p>

          ${photos.length
            ? `<div class="locker-photo-list"
                 data-photo-list="${escapeHtml(item.id)}">
                 Fotos werden geladen …
               </div>`
            : ""}

          <label for="lockerStatus-${escapeHtml(item.id)}">
            Bearbeitungsstatus
          </label>

          <select id="lockerStatus-${escapeHtml(item.id)}"
            class="locker-status-select">
            <option value="open"
              ${item.status === "open" ? "selected" : ""}>
              Offen
            </option>
            <option value="in_progress"
              ${item.status === "in_progress" ? "selected" : ""}>
              In Bearbeitung
            </option>
            <option value="resolved"
              ${item.status === "resolved" ? "selected" : ""}>
              Behoben
            </option>
          </select>

          <label for="lockerResolution-${escapeHtml(item.id)}">
            Lösungsvermerk (optional)
          </label>

          <textarea id="lockerResolution-${escapeHtml(item.id)}"
            class="locker-resolution"
            rows="2"
            maxlength="2000">${escapeHtml(item.resolution_note || "")}</textarea>

          <button type="button"
            class="locker-secondary locker-save-status"
            data-save-finding="${escapeHtml(item.id)}">
            Änderung speichern
          </button>
        </article>
      `;
    }).join("");

    for (const item of findings) {
      const photos = item.locker_finding_photos || [];
      if (!photos.length) continue;

      const urls = await Promise.all(photos.map(async photo => {
        try {
          const signed = await db.storage
            .from(BUCKET)
            .createSignedUrl(photo.storage_path, 3600);

          return signed.error ? null : signed.data.signedUrl;
        } catch (error) {
          console.error("Foto-Link konnte nicht erstellt werden:", error);
          return null;
        }
      }));

      const target = document.querySelector(
        '[data-photo-list="' + item.id + '"]'
      );

      if (target) {
        target.innerHTML = urls.filter(Boolean).map((url, index) => `
          <a href="${escapeHtml(url)}" target="_blank" rel="noopener">
            Foto ${index + 1} ansehen
          </a>
        `).join(" · ") ||
          '<span class="muted">Fotos derzeit nicht verfügbar.</span>';
      }
    }

  } catch (error) {
    list.innerHTML =
      '<p class="dangertext">Befunde konnten nicht geladen werden.</p>';

    handleUnexpectedError("Befunde laden", error);
  }
}


  function statusLabel(status) {
    return status === "resolved"
      ? "Behoben"
      : status === "in_progress"
        ? "In Bearbeitung"
        : "Offen";
  }

  
async function saveFinding(event) {
  event.preventDefault();

  if (!activeInspectionId || !currentUser) {
    message("Kein aktiver Kontrollgang oder keine Anmeldung.", true);
    return;
  }

  if (!isLockerStaff()) {
    message("Keine Berechtigung zum Speichern.", true);
    return;
  }

  const memberId = $("lockerMember").value;
  const member = members.find(item => item.id === memberId);
  const lockerNumber = $("lockerNumber").value.trim();
  const description = $("lockerDescription").value.trim();
  const files = Array.from($("lockerPhotos").files || []);

  if (!member || !lockerNumber || !description) {
    message(
      "Bitte Mitglied, Spindnummer und Beschreibung vollständig angeben.",
      true
    );
    return;
  }

  if (files.some(file =>
    !allowedTypes.includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )) {
    message(
      "Bitte nur JPG, PNG, WebP oder HEIC bis jeweils 10 MB auswählen.",
      true
    );
    return;
  }

  const button = $("lockerSaveFinding");
  if (button.disabled) return;

  button.disabled = true;

  let findingSaved = false;
  const photoErrors = [];

  try {
    const { data: inspection, error: inspectionError } = await db
      .from("locker_inspections")
      .select("status")
      .eq("id", activeInspectionId)
      .single();

    if (inspectionError) throw inspectionError;

    if (inspection.status !== "in_progress") {
      message(
        "Dieser Kontrollgang ist bereits abgeschlossen. " +
        "Es können keine neuen Befunde hinzugefügt werden.",
        true
      );
      return;
    }

    const { data, error } = await db
      .from("locker_findings")
      .insert({
        inspection_id: activeInspectionId,
        member_id: memberId,
        locker_number: lockerNumber,
        finding_type: $("lockerFindingType").value,
        description,
        created_by: currentUser.id
      })
      .select("id")
      .single();

    if (error) throw error;

    findingSaved = true;

    for (const file of files) {
      let path = null;

      try {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

        const unique = window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : Date.now() + "-" + Math.random().toString(36).slice(2);

        path =
          activeInspectionId + "/" + data.id + "/" +
          unique + "-" + safeName;

        const upload = await db.storage
          .from(BUCKET)
          .upload(path, file, {
            contentType: file.type,
            upsert: false
          });

        if (upload.error) throw upload.error;

        const photoRow = await db
          .from("locker_finding_photos")
          .insert({
            finding_id: data.id,
            storage_path: path,
            uploaded_by: currentUser.id
          });

        if (photoRow.error) {
          await db.storage.from(BUCKET).remove([path]);
          throw photoRow.error;
        }

      } catch (error) {
        photoErrors.push(
          file.name + ": " + (error.message || "Unbekannter Fehler")
        );
      }
    }

    $("lockerFindingForm").reset();
    $("lockerNumber").value = "";

    message(
      photoErrors.length
        ? "Befund gespeichert. Einige Fotos konnten nicht gespeichert werden: " +
          photoErrors.join(" | ")
        : "Befund wurde gespeichert.",
      photoErrors.length > 0
    );

    await loadFindings(activeInspectionId);
    await loadInspections();

  } catch (error) {
    if (findingSaved) {
      message(
        "Der Befund wurde gespeichert. Die weitere Verarbeitung ist fehlgeschlagen: " +
        (error.message || "Unbekannter Fehler"),
        true
      );

      console.error(
        "JUVIS Spindkontrolle – Fotoverarbeitung oder Aktualisierung:",
        error
      );
    } else {
      handleUnexpectedError("Befund speichern", error);
    }

  } finally {
    button.disabled = false;
  }
}

  
async function saveFindingStatus(id) {
  if (!currentUser || !isLockerStaff()) {
    message("Keine Berechtigung zum Ändern des Befundes.", true);
    return;
  }

  if (!activeInspectionId) {
    message("Kein aktiver Kontrollgang vorhanden.", true);
    return;
  }

  const statusElement = $("lockerStatus-" + id);
  const noteElement = $("lockerResolution-" + id);

  if (!statusElement || !noteElement) {
    message("Befunddaten konnten nicht gefunden werden.", true);
    return;
  }

  const status = statusElement.value;
  const note = noteElement.value.trim();
  const button = document.querySelector(
    '[data-save-finding="' + id + '"]'
  );

  if (button?.disabled) return;
  if (button) button.disabled = true;

  try {
    const { data, error } = await db
  .from("locker_findings")
  .update({
    status,
    resolution_note: note || null,
    resolved_at: status === "resolved"
      ? new Date().toISOString()
      : null,
    resolved_by: status === "resolved"
      ? currentUser.id
      : null
  })
  .eq("id", id)
  .eq("inspection_id", activeInspectionId)
  .select("id")
  .maybeSingle();

if (error) throw error;

if (!data) {
  message(
    "Der Befund wurde nicht gefunden oder gehört nicht zu diesem Kontrollgang.",
    true
  );
  return;
}

    message("Befund wurde aktualisiert.");

    await loadFindings(activeInspectionId);
    await loadInspections();

  } catch (error) {
    handleUnexpectedError("Statusänderung", error);
  } finally {
    if (button) button.disabled = false;
  }
}


  
async function completeInspection() {
  if (!activeInspectionId || !currentUser) {
    message("Kein aktiver Kontrollgang vorhanden.", true);
    return;
  }

  if (!isLockerStaff()) {
    message("Keine Berechtigung zum Abschließen.", true);
    return;
  }

  const confirmed = await window.JF_DIALOG.confirm(
    "Möchtest du diesen Kontrollgang wirklich abschließen? " +
    "Danach können keine weiteren Befunde hinzugefügt werden."
  );

  if (!confirmed) return;

  const button = $("lockerCompleteInspection");
  if (button.disabled) return;

  button.disabled = true;

  try {
    const { data, error } = await db
  .from("locker_inspections")
  .update({
    status: "completed",
    completed_at: new Date().toISOString()
  })
  .eq("id", activeInspectionId)
  .eq("status", "in_progress")
  .select("id")
  .maybeSingle();

if (error) throw error;

if (!data) {
  message(
    "Der Kontrollgang wurde bereits abgeschlossen oder existiert nicht mehr.",
    true
  );
  return;
}

    message("Kontrollgang wurde abgeschlossen.");

    await loadInspections();
    await openInspection(activeInspectionId);

  } catch (error) {
    handleUnexpectedError("Kontrollgang abschließen", error);
  } finally {
    button.disabled = false;
  }
}


  $("lockerStartInspection").addEventListener("click", startInspection);
  $("lockerFindingForm").addEventListener("submit", saveFinding);

  $("lockerCloseDetail").addEventListener("click", () => {
    $("lockerDetailPanel").classList.add("hidden");
    activeInspectionId = null;
  });

  $("lockerCompleteInspection").addEventListener(
    "click",
    completeInspection
  );

  $("lockerMember").addEventListener("change", () => {
    const member = members.find(
      item => item.id === $("lockerMember").value
    );

    $("lockerNumber").value = member?.locker_number || "";
  });

  $("lockerInspectionList").addEventListener("click", event => {
    const button = event.target.closest("[data-open-inspection]");
    if (button) openInspection(button.dataset.openInspection);
  });

  $("lockerFindingList").addEventListener("click", event => {
    const button = event.target.closest("[data-save-finding]");
    if (button) saveFindingStatus(button.dataset.saveFinding);
  });

  nav.addEventListener("click", event => {
    const button = event.target.closest(
      '[data-page="lockerInspection"]'
    );

    if (!button) return;

    const pageTitle = document.getElementById("pageTitle");
    if (pageTitle) pageTitle.textContent = "Spindkontrolle";

    if (isLockerStaff()) {
      loadEvents();
      loadMembers();
      loadInspections();
    } else if (canViewOwnLocker()) {
      loadOwnLockerFindings();
    } else {
      message("Du hast keine Berechtigung für die Spindkontrolle.", true);
    }
  });

  db.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      checkUser(session?.user || null);
    }, 0);
  });

  async function initialize() {
  if (initialized) return;
  initialized = true;

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    await checkUser(data.session?.user || null);

  } catch (error) {
    currentUser = null;
    currentRole = "member";
    updateAccess();

    handleUnexpectedError("Modulinitialisierung", error);
  }
}

  initialize();
})();
