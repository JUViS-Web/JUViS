(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  let getRole = () => "";
  let getMembers = () => [];
  let getEvents = () => [];
  let getParticipants = () => [];
  let escapeHtml = value => String(value ?? "");
  let guardianLinks = [];

  const date = value => value
    ? new Date(value).toLocaleDateString("de-DE")
    : "–";

  function getLinkedMembers() {
    const user = getUser();
    if (!user) return [];
    const members = getMembers();
    const own = members.filter(member =>
      member.auth_user_id === user.id && !member.leave_date
    );
    const children = getRole() === "erziehungsberechtigte"
      ? members.filter(member =>
          guardianLinks.some(link => link.member_id === member.id) &&
          !member.leave_date
        )
      : [];
    return [...new Map([...own, ...children].map(member => [member.id, member])).values()];
  }

  async function load() {
    if (getRole() === "erziehungsberechtigte") {
      const { data, error } = await getSupabase()
        .from("guardian_member_links")
        .select("member_id,relationship_label")
        .eq("guardian_user_id", getUser()?.id);
      if (error) throw error;
      guardianLinks = data || [];
    } else {
      guardianLinks = [];
    }
    await render();
  }

  async function respond(eventId, memberId, status, button) {
    if (!["registered", "declined"].includes(status)) return;
    button.disabled = true;
    const statusNode = $("memberPortalStatus");
    if (statusNode) statusNode.textContent = "Rückmeldung wird gespeichert …";
    try {
      const { error } = await getSupabase()
        .from("event_registrations")
        .upsert({
          event_id: eventId,
          member_id: memberId,
          status,
          responded_by: getUser()?.id,
          responded_at: new Date().toISOString()
        }, { onConflict: "event_id,member_id" });
      if (error) throw error;
      await render();
      const member = getMembers().find(item => String(item.id) === String(memberId));
      const event = getEvents().find(item => String(item.id) === String(eventId));
      if (statusNode) {
        statusNode.textContent = (status === "registered" ? "Anmeldung" : "Abmeldung") +
          " für " + (member ? member.first_name + " " + member.last_name : "das Kind") +
          " · " + (event?.title || "Veranstaltung") + " wurde gespeichert.";
      }
    } catch (error) {
      if (statusNode) statusNode.textContent = "Rückmeldung fehlgeschlagen: " + error.message;
      button.disabled = false;
    }
  }

  async function render() {
    const root = $("memberPortalContent");
    if (!root) return;
    const guardianMode = getRole() === "erziehungsberechtigte";
    const heading = document.querySelector("#memberPortal h2");
    const intro = document.querySelector("#memberPortal .row .muted");
    if (heading) heading.textContent = guardianMode ? "Elternbereich" : "Mein Bereich";
    if (intro) intro.textContent = guardianMode
      ? "Veranstaltungen und Rückmeldungen für deine zugeordneten Kinder"
      : "Persönliche Mitgliedsdaten und Rückmeldungen zu Veranstaltungen";
    const linked = getLinkedMembers();
    if (!linked.length) {
      root.innerHTML = '<p class="muted">Diesem Benutzerkonto ist aktuell kein Mitglied zugeordnet. Bitte wende dich an die Administration.</p>';
      return;
    }

    const { data: registrations, error } = await getSupabase()
      .from("event_registrations")
      .select("event_id,member_id,status,responded_at");
    if (error) throw error;

    const participantRows = getParticipants();
    const events = getEvents()
      .filter(event => new Date(event.starts_at) > new Date())
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

    const guardianNotice = guardianMode
      ? '<div class="notice member-portal-notice"><b>Wichtig:</b> Melde jedes Kind direkt beim jeweiligen Dienst an oder ab. Eine Abmeldung gilt nur für diesen Termin. Dafür musst du keine zusätzliche Abwesenheit erfassen.</div>'
      : "";

    root.innerHTML = guardianNotice + linked.map(member => {
      const name = escapeHtml(member.first_name + " " + member.last_name);
      const isGuardianChild = guardianLinks.some(link => link.member_id === member.id);
      const relationship = guardianLinks.find(link => link.member_id === member.id)?.relationship_label;
      const memberEvents = events.filter(event =>
        participantRows.some(row => row.event_id === event.id && row.member_id === member.id)
      );
      const registrationByEvent = new Map(
        (registrations || [])
          .filter(row => row.member_id === member.id)
          .map(row => [row.event_id, row])
      );

      const eventHtml = memberEvents.map(event => {
        const registration = registrationByEvent.get(event.id);
        const status = registration?.status;
        const statusLabel = status === "registered"
          ? '<span class="status-pill success">Angemeldet</span>'
          : status === "declined"
            ? '<span class="status-pill">Abgemeldet</span>'
            : '<span class="status-pill">Noch keine Rückmeldung</span>';
        const enabled = event.registration_enabled !== false;
        const buttons = enabled ? `
          <div class="row member-event-actions">
            <button type="button" data-member-register="${escapeHtml(event.id)}" data-member-id="${escapeHtml(member.id)}" aria-label="${guardianMode ? "Kind " : ""}anmelden: ${name}" ${status === "registered" ? "disabled" : ""}>Anmelden</button>
            <button type="button" class="secondary" data-member-decline="${escapeHtml(event.id)}" data-member-id="${escapeHtml(member.id)}" aria-label="${guardianMode ? "Kind " : ""}abmelden: ${name}" ${status === "declined" ? "disabled" : ""}>Abmelden</button>
          </div>` : '<p class="muted tiny">Für diesen Termin ist keine Online-Anmeldung vorgesehen.</p>';
        return `
          <article class="entry member-event-entry">
            <div class="grow">
              <b>${escapeHtml(event.title)}</b>
              <small>${escapeHtml(new Date(event.starts_at).toLocaleString("de-DE"))}${event.location ? " · " + escapeHtml(event.location) : ""}</small>
              ${event.description ? '<p>' + escapeHtml(event.description) + '</p>' : ""}
              <p>${statusLabel}</p>
              ${buttons}
            </div>
          </article>`;
      }).join("") || '<p class="muted">Für dieses Mitglied sind derzeit keine zukünftigen Veranstaltungen eingetragen.</p>';

      return `
        <section class="panel member-portal-card">
          <h2>${name}${isGuardianChild ? ' <span class="muted tiny">(' + escapeHtml(relationship || "zugeordnetes Kind") + ')</span>' : ""}</h2>
          <div class="member-portal-profile">
            <span><small>Geburtsdatum</small><b>${date(member.birth_date)}</b></span>
            <span><small>Eintritt</small><b>${date(member.join_date)}</b></span>
            <span><small>Spind</small><b>${escapeHtml(member.locker_number || "–")}</b></span>
            <span><small>Funktion</small><b>${escapeHtml(member.known_position || "–")}</b></span>
          </div>
          <h3>Kommende Veranstaltungen</h3>
          ${eventHtml}
        </section>`;
    }).join("");

    root.querySelectorAll("[data-member-register]").forEach(button => {
      button.addEventListener("click", () => respond(
        button.dataset.memberRegister, button.dataset.memberId, "registered", button
      ));
    });
    root.querySelectorAll("[data-member-decline]").forEach(button => {
      button.addEventListener("click", () => respond(
        button.dataset.memberDecline, button.dataset.memberId, "declined", button
      ));
    });
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    getRole = options.getRole || getRole;
    getMembers = options.getMembers || getMembers;
    getEvents = options.getEvents || getEvents;
    getParticipants = options.getParticipants || getParticipants;
    escapeHtml = options.escapeHtml || escapeHtml;
    $("refreshMemberPortal")?.addEventListener("click", () => {
      load().catch(error => {
        const status = $("memberPortalStatus");
        if (status) status.textContent = "Mitgliederbereich konnte nicht geladen werden: " + error.message;
      });
    });
  }

  window.JUVIS_MEMBER_PORTAL_UI = { init, load, render };
})();