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

  function openEditMemberForm() {
    const panel = document.getElementById("memberDetailPanel");
    const member = getMember(panel?.dataset.memberId);

    if (!member) {
      showMessage("Mitglied konnte nicht gefunden werden.");
      return;
    }

    if (!canManageMembers()) {
      showMessage("Nur Betreuer und Administratoren dürfen Mitglieder bearbeiten.");
      return;
    }

    hideMemberPanels();
    window.editingMemberId = member.id;

    const title = document.getElementById("memberFormTitle");
    if (title) title.textContent = "Mitglied bearbeiten";

    const form = document.getElementById("memberForm");
    form.elements.first_name.value = member.first_name || "";
    form.elements.last_name.value = member.last_name || "";
    form.elements.birth_date.value = member.birth_date || "";
    form.elements.join_date.value = member.join_date || "";
    form.elements.leave_date.value = member.leave_date || "";
    form.elements.known_position.value = member.known_position || "";
    form.elements.locker_number.value = member.locker_number || "";
    form.elements.email.value = member.email || "";
    form.elements.notes.value = member.notes || "";

    document.getElementById("memberFormPanel").classList.remove("hidden");
    document.getElementById("cancelMemberEdit").hidden = false;
    document.getElementById("memberFormPanel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function cancelMemberEdit() {
    window.editingMemberId = null;
    document.getElementById("memberForm").reset();
    document.getElementById("memberFormPanel").classList.add("hidden");
    document.getElementById("cancelMemberEdit").hidden = true;
    document.getElementById("memberFormTitle").textContent = "Neues Mitglied anlegen";
    showMessage("Vorgang abgebrochen.");
  }

  function bindMemberFormButtons() {
    const editButton = document.getElementById("editMemberButton");
    if (editButton) editButton.onclick = openEditMemberForm;

    const cancelButton = document.getElementById("cancelMemberEdit");
    if (cancelButton) cancelButton.onclick = cancelMemberEdit;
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
    bindMemberCardButtons,
    bindMemberFormButtons
  };
})();