(() => {
  let canManageMembers = () => false;
  let showMessage = () => {};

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

  function init(options = {}) {
    canManageMembers = options.canManageMembers || (() => false);
    showMessage = options.showMessage || (() => {});

    const addButton = document.getElementById("addMemberButton");
    if (addButton) addButton.onclick = openNewMemberForm;
  }

  window.JUVIS_MEMBER_UI = {
    init,
    hideMemberPanels
  };
})();