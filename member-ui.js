(() => {
  let canManageMembers = () => false;
  let showMessage = () => {};
  let getMember = () => null;
  let escapeHtml = value => String(value ?? "");

  function hideMemberPanels() {
    document.getElementById("memberFormPanel")?.classList.add("hidden");
    document.getElementById("memberDetailPanel")?.classList.add("hidden");
  }

  function openNewMemberForm() {
    if (!canManageMembers()) {
      showMessage("Nur Betreuer und Administratoren dürfen Mitglieder anlegen.");
      return;
    }

    hideMemberPanels();

    window.editingMemberId = null;
    document.getElementById("memberForm")?.reset();
    const title = document.getElementById("memberFormTitle");
    if (title) title.textContent = "Neues Mitglied anlegen";

    document.getElementById("memberFormPanel")?.classList.remove("hidden");

    const cancelButton = document.getElementById("cancelMemberEdit");
    if (cancelButton) cancelButton.hidden = false;

    document.getElementById("memberFormPanel")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function openMemberDetails(memberId) {
    const member = getMember(memberId);

    if (!member) {
      showMessage("Mitglied konnte nicht gefunden werden.");
      return;
    }

    hideMemberPanels();

    const date = value => value
      ? new Date(value + "T00:00:00").toLocaleDateString("de-DE")
      : "–";

    document.getElementById("memberDetailName").textContent =
      `${member.first_name} ${member.last_name}`;

    const details = [
      ["Vorname", member.first_name],
      ["Nachname", member.last_name],
      ["Geburtsdatum", date(member.birth_date)],
      ["Eintrittsdatum", date(member.join_date)],
      ["Austrittsdatum", date(member.leave_date)],
      ["Einsatzposition", member.known_position || "Keine angegeben"],
      ["Spindnummer", member.locker_number || "Keine angegeben"],
      ["E-Mail", member.email || "Keine hinterlegt"],
      ["Notiz", member.notes || "Keine Notiz"]
    ];

    document.getElementById("memberDetailContent").innerHTML = details.map(([label, value]) => `
      <div class="entry">
        <div class="grow">
          <small class="muted">${escapeHtml(label)}</small>
          <b>${escapeHtml(value)}</b>
        </div>
      </div>
    `).join("");

    const panel = document.getElementById("memberDetailPanel");
    panel.dataset.memberId = member.id;
    panel.classList.remove("hidden");
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bindMemberCardButtons() {
    document.querySelectorAll("[data-open-member]").forEach(button => {
      button.onclick = () => openMemberDetails(button.dataset.openMember);
    });
  }

  function init(options = {}) {
    canManageMembers = options.canManageMembers || (() => false);
    showMessage = options.showMessage || (() => {});
    getMember = options.getMember || (() => null);
    escapeHtml = options.escapeHtml || (value => String(value ?? ""));

    const addButton = document.getElementById("addMemberButton");
    if (addButton) addButton.onclick = openNewMemberForm;
  }

  window.JUVIS_MEMBER_UI = {
    init,
    hideMemberPanels,
    bindMemberCardButtons
  };
})();