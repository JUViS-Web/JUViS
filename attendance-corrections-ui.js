(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let canReview = () => false;
  let canView = () => false;
  let getMember = () => null;
  let getEvent = () => null;
  let reloadData = async () => {};

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  const labelStatus = status => ({
    present: "Anwesend",
    late: "Verspätet",
    absent: "Abwesend"
  }[status] || status || "–");

  async function load() {
    const panel = $("attendanceCorrectionPanel");
    const list = $("attendanceCorrectionList");
    if (!panel || !list) return;
    panel.classList.toggle("hidden", !canView());
    if (!canView()) return;

    list.innerHTML = '<p class="muted">Korrekturanträge werden geladen …</p>';
    const { data, error } = await getSupabase()
      .from("attendance_correction_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    if (error) {
      list.textContent = "Anträge konnten nicht geladen werden: " + String(error.message || error);
      return;
    }

    if (!data?.length) {
      list.innerHTML = '<p class="muted">Keine offenen Korrekturanträge.</p>';
      return;
    }

    list.innerHTML = data.map(request => {
      const member = getMember(request.member_id);
      const event = getEvent(request.event_id);
      const memberName = esc(member
        ? member.first_name + " " + member.last_name
        : "Mitglied nicht gefunden");
      const eventName = esc(event?.title || "Dienst nicht gefunden");
      const date = new Date(request.created_at).toLocaleString("de-DE");
      const proposedDetails = request.proposed_status === "late"
        ? " · " + Number(request.proposed_late_minutes || 0) + " Minuten"
        : request.proposed_status === "absent"
          ? " · " + esc(request.proposed_excuse_reason || "Unentschuldigt")
          : "";
      return `
        <article class="entry attendance-correction-entry" data-correction-id="${request.id}">
          <div class="grow">
            <strong>${memberName}</strong>
            <small>${eventName} · Antrag vom ${date}</small>
            <p>Aktuell: ${labelStatus(request.current_status)}</p>
            <p>Gewünscht: ${labelStatus(request.proposed_status)}${proposedDetails}</p>
            ${request.request_note ? '<small>Begründung: ' + esc(request.request_note) + '</small>' : ""}
          </div>
          ${canReview() ? `
          <div class="row">
            <button type="button" data-correction-approve="${request.id}">Freigeben</button>
            <button type="button" class="secondary" data-correction-reject="${request.id}">Ablehnen</button>
          </div>
          ` : '<small>Wartet auf Freigabe durch Jugendfeuerwehrwart oder Administrator.</small>'}
        </article>
      `;
    }).join("");

    if (!canReview()) return;
    list.querySelectorAll("[data-correction-approve]").forEach(button => {
      button.addEventListener("click", () => review(button.dataset.correctionApprove, true));
    });
    list.querySelectorAll("[data-correction-reject]").forEach(button => {
      button.addEventListener("click", () => review(button.dataset.correctionReject, false));
    });
  }

  async function review(id, approve) {
    if (!canReview()) return;
    const note = await window.JF_DIALOG.prompt(approve
      ? "Hinweis zur Freigabe (optional):"
      : "Grund für die Ablehnung (optional):", "");
    if (note === null) return;

    const status = $("attendanceCorrectionStatus");
    status.textContent = "Antrag wird bearbeitet …";
    try {
      const { error } = await getSupabase().rpc("juvis_review_attendance_correction", {
        request_id: id,
        approve,
        reviewer_note: note.trim() || null
      });
      if (error) throw error;
      status.textContent = approve
        ? "Korrektur freigegeben und Anwesenheit aktualisiert."
        : "Korrekturantrag abgelehnt.";
      await reloadData();
      await load();
    } catch (error) {
      status.textContent = "Bearbeitung fehlgeschlagen: " + error.message;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    canReview = options.canReview || canReview;
    canView = options.canView || canView;
    getMember = options.getMember || getMember;
    getEvent = options.getEvent || getEvent;
    reloadData = options.reloadData || reloadData;
    $("loadAttendanceCorrections")?.addEventListener("click", load);
    $("attendanceCorrectionPanel")?.classList.toggle("hidden", !canView());
  }

  window.JUVIS_ATTENDANCE_CORRECTIONS_UI = { init, load };
})();
