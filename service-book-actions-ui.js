(() => {
  const $ = id => document.getElementById(id);

  let getSupabase = () => null;
  let getUserId = () => null;
  let canManage = () => false;
  let refreshServiceBook = async () => {};

  function bindServiceBookForm() {
    $("serviceBookForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!canManage()) return;

  const input = $("serviceBookEntry");
  const message = $("serviceBookMessage");
  const button = $("serviceBookForm").querySelector(
    'button[type="submit"]'
  );

  const entry = input.value.trim();
  const eventId = window.currentServiceBookEventId;

  if (!entry || !eventId) return;

  button.disabled = true;
  message.textContent = "Eintrag wird gespeichert …";

  try {
    const { error } = await getSupabase()
      .from("service_book_entries")
      .insert({
        event_id: eventId,
        entry: entry,
        created_by: getUserId()
      });

    if (error) throw error;

    input.value = "";
    message.textContent = "Eintrag erfolgreich gespeichert.";

    await refreshServiceBook();
  } catch (error) {
    message.textContent = "Fehler: " + error.message;
  } finally {
    button.disabled = false;
  }
});
  }

  function bindServiceBookEntryActions() {
    $("serviceBookEntries").addEventListener("click", async event => {
  const editButton = event.target.closest("[data-edit-service-entry]");
  const deleteButton = event.target.closest("[data-delete-service-entry]");

  if (!editButton && !deleteButton) return;
  if (!canManage()) return;

  const id = editButton
    ? editButton.dataset.editServiceEntry
    : deleteButton.dataset.deleteServiceEntry;

  const message = $("serviceBookMessage");

  if (editButton) {
    const { data, error } = await getSupabase()
      .from("service_book_entries")
      .select("entry")
      .eq("id", id)
      .single();

    if (error) {
      message.textContent = "Fehler: " + error.message;
      return;
    }

    const updated = await window.JF_DIALOG.prompt("Dienstbucheintrag bearbeiten:", data.entry);

    if (updated === null) return;

    if (!updated.trim()) {
      message.textContent = "Der Eintrag darf nicht leer sein.";
      return;
    }

    const { error: updateError } = await getSupabase()
      .from("service_book_entries")
      .update({
        entry: updated.trim(),
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    if (updateError) {
      message.textContent = "Fehler: " + updateError.message;
      return;
    }

    message.textContent = "Eintrag erfolgreich geändert.";
  } else {
    if (!await window.JF_DIALOG.confirm("Dienstbucheintrag wirklich löschen?")) return;

    const { error } = await getSupabase()
      .from("service_book_entries")
      .delete()
      .eq("id", id);

    if (error) {
      message.textContent = "Fehler: " + error.message;
      return;
    }

    message.textContent = "Eintrag erfolgreich gelöscht.";
  }

  await refreshServiceBook();
});
  }

  function bindMemberNoteDialog() {
    $("memberNoteDialogClose").onclick = () => {
  $("memberNoteDialog").close();
};

$("memberNoteDialogCancel").onclick = () => {
  $("memberNoteDialog").close();
};

  $("memberNoteDialogSave").onclick = async () => {
  if (!canManage()) return;

  const memberId = window.currentServiceBookNoteMemberId;
  const eventId = window.currentServiceBookEventId;
  const note = $("memberNoteDialogText").value.trim();
  const sentiment = $("memberNoteDialogSentiment").value;
  const message = $("memberNoteDialogMessage");
  const button = $("memberNoteDialogSave");

  if (!memberId || !eventId || !note) {
    message.textContent = "Bitte einen Eintrag verfassen.";
    return;
  }

  button.disabled = true;
  message.textContent = "Eintrag wird gespeichert …";

  try {
    const { error } = await getSupabase()
      .from("service_book_member_notes")
      .insert({
  event_id: eventId,
  member_id: memberId,
  note: note,
  sentiment: sentiment,
  created_by: getUserId(),
  updated_by: getUserId()
});

    if (error) throw error;

    $("memberNoteDialog").close();
    $("memberNoteDialogText").value = "";
    window.currentServiceBookNoteMemberId = null;

    await refreshServiceBook();
  } catch (error) {
    message.textContent =
      "Speichern fehlgeschlagen: " + error.message;
  } finally {
    button.disabled = false;
  }
};
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || (() => null);
    getUserId = options.getUserId || (() => null);
    canManage = options.canManage || (() => false);
    refreshServiceBook = options.refreshServiceBook || (async () => {});
    bindServiceBookForm();
    bindServiceBookEntryActions();
    bindMemberNoteDialog();
  }

  window.JUVIS_SERVICE_BOOK_ACTIONS = { init };
})();
