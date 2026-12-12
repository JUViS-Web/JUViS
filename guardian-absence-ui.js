(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  let getRole = () => "";
  let getMembers = () => [];
  let getEvents = () => [];
  let canReview = () => false;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  function fillOptions() {
    const child = $("guardianAbsenceChild");
    const event = $("guardianAbsenceEvent");
    if (child) {
      child.innerHTML = getMembers().map(member =>
        '<option value="' + esc(member.id) + '">' +
        esc(member.first_name + " " + member.last_name) + '</option>'
      ).join("") || '<option value="">Keine Kinder zugeordnet</option>';
    }
    if (event) {
      event.innerHTML = getEvents()
        .filter(item => new Date(item.starts_at) >= new Date(Date.now() - 86400000))
        .map(item => '<option value="' + esc(item.id) + '">' +
          esc(item.title + " · " + new Date(item.starts_at).toLocaleString("de-DE")) +
          '</option>').join("") || '<option value="">Keine Termine vorhanden</option>';
    }
  }

  async function loadOwn() {
    const panel = $("guardianAbsencePanel");
    const list = $("guardianAbsenceOwnList");
    if (!panel || getRole() !== "erziehungsberechtigte") {
      panel?.classList.add("hidden");
      return;
    }
    panel.classList.remove("hidden");
    fillOptions();
    const { data, error } = await getSupabase()
      .from("guardian_absence_reports")
      .select("*")
      .eq("guardian_user_id", getUser()?.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) {
      list.textContent = "Meldungen konnten nicht geladen werden: " + error.message;
      return;
    }
    list.innerHTML = (data || []).map(report => {
      const member = getMembers().find(item => String(item.id) === String(report.member_id));
      const event = getEvents().find(item => String(item.id) === String(report.event_id));
      return '<div class="entry"><div class="grow"><b>' +
        esc(member ? member.first_name + " " + member.last_name : "Kind") +
        '</b><small>' + esc(event?.title || "Termin") + '</small><small>' +
        esc(report.reason) + ' · ' + (report.status === "processed" ? "Bearbeitet" : "Offen") +
        '</small>' + (report.note ? '<p>' + esc(report.note) + '</p>' : "") +
        '</div></div>';
    }).join("") || '<p class="muted">Noch keine Abwesenheiten gemeldet.</p>';
  }

  async function loadAdmin() {
    const panel = $("guardianAbsenceAdminPanel");
    const list = $("guardianAbsenceAdminList");
    if (!panel || !list) return;
    panel.classList.toggle("hidden", !canReview());
    if (!canReview()) return;
    const { data, error } = await getSupabase()
      .from("guardian_absence_reports")
      .select("*")
      .eq("status", "open")
      .order("created_at", { ascending: true });
    if (error) {
      list.textContent = "Meldungen konnten nicht geladen werden: " + error.message;
      return;
    }
    list.innerHTML = (data || []).map(report => {
      const member = getMembers().find(item => String(item.id) === String(report.member_id));
      const event = getEvents().find(item => String(item.id) === String(report.event_id));
      return '<article class="entry"><div class="grow"><b>' +
        esc(member ? member.first_name + " " + member.last_name : "Kind") +
        '</b><small>' + esc(event?.title || "Termin") + '</small><p>' +
        esc(report.reason) + '</p>' + (report.note ? '<small>' + esc(report.note) + '</small>' : "") +
        '<small>' + new Date(report.created_at).toLocaleString("de-DE") + '</small></div>' +
        '<button type="button" class="tiny" data-process-absence="' + esc(report.id) +
        '">Als bearbeitet markieren</button></article>';
    }).join("") || '<p class="muted">Keine offenen Elternmeldungen.</p>';

    list.querySelectorAll("[data-process-absence]").forEach(button => {
      button.onclick = async () => {
        if (!canReview()) return;
        button.disabled = true;
        const { error: updateError } = await getSupabase()
          .from("guardian_absence_reports")
          .update({ status: "processed", reviewed_by: getUser()?.id, reviewed_at: new Date().toISOString() })
          .eq("id", button.dataset.processAbsence);
        if (updateError) {
          button.disabled = false;
          window.JF_DIALOG.alert("Meldung konnte nicht bearbeitet werden: " + updateError.message);
          return;
        }
        await loadAdmin();
      };
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (getRole() !== "erziehungsberechtigte") return;
    const form = $("guardianAbsenceForm");
    const button = $("guardianAbsenceSubmit");
    const status = $("guardianAbsenceStatus");
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.member_id || !values.event_id || !values.reason) {
      status.textContent = "Bitte Kind, Termin und Grund auswählen.";
      return;
    }
    button.disabled = true;
    status.textContent = "Abwesenheit wird gemeldet …";
    try {
      const { error } = await getSupabase().from("guardian_absence_reports").insert({
        guardian_user_id: getUser()?.id,
        member_id: values.member_id,
        event_id: values.event_id,
        reason: values.reason,
        note: values.note || null
      });
      if (error) throw error;
      $("guardianAbsenceNote").value = "";
      status.textContent = "Abwesenheit wurde übermittelt.";
      await loadOwn();
      await loadAdmin();
    } catch (error) {
      status.textContent = "Meldung fehlgeschlagen: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    getRole = options.getRole || getRole;
    getMembers = options.getMembers || getMembers;
    getEvents = options.getEvents || getEvents;
    canReview = options.canReview || canReview;
    $("guardianAbsenceForm")?.addEventListener("submit", submit);
  }

  async function load() {
    await loadOwn();
    await loadAdmin();
  }

  window.JUVIS_GUARDIAN_ABSENCE_UI = { init, load };
})();
