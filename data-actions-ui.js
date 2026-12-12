(() => {
  let getSupabase = () => null;
  let getUserId = () => null;
  let canAdd = () => false;
  let canDelete = () => false;
  let showMessage = () => {};
  let clearMessage = () => {};
  let reload = async () => {};
  let escapeHtml = value => String(value ?? "");

  function removeButton(table, id) {
    if (!canDelete(table)) return "";
    return `
      <button type="button" class="tiny"
        data-delete="${escapeHtml(table)}"
        data-id="${escapeHtml(id)}">Löschen</button>
    `;
  }

  function bindDeleteButtons() {
    document.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = async () => {
        if (!canDelete(button.dataset.delete)) {
          showMessage("Nur Betreuer und Administratoren dürfen Einträge löschen.");
          return;
        }
        if (!await window.JF_DIALOG.confirm("Eintrag wirklich löschen?")) return;
        button.disabled = true;
        try {
          const { error } = await getSupabase()
            .from(button.dataset.delete)
            .delete()
            .eq("id", button.dataset.id);
          if (error) throw error;
          showMessage("Eintrag gelöscht.");
          await reload();
        } catch (error) {
          showMessage("Löschen fehlgeschlagen: " + error.message);
        } finally {
          button.disabled = false;
        }
      };
    });
  }

  async function add(table, data) {
    clearMessage();
    if (!canAdd(table)) {
      showMessage("Du hast keine Berechtigung, Daten anzulegen. Bitte wende dich an die Administration.");
      return false;
    }
    try {
      const { error } = await getSupabase()
        .from(table)
        .insert({ ...data, created_by: getUserId() });
      if (error) throw error;
      showMessage("Gespeichert.");
      await reload();
      return true;
    } catch (error) {
      showMessage("Speichern fehlgeschlagen: " + error.message);
      return false;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUserId = options.getUserId || getUserId;
    canAdd = options.canAdd || canAdd;
    canDelete = options.canDelete || canDelete;
    showMessage = options.showMessage || showMessage;
    clearMessage = options.clearMessage || clearMessage;
    reload = options.reload || reload;
    escapeHtml = options.escapeHtml || escapeHtml;
  }

  window.JUVIS_DATA_ACTIONS = { init, removeButton, bindDeleteButtons, add };
})();
