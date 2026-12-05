(() => {
  let getEvents = () => [];
  let canManage = () => false;
  let showMessage = () => {};
  let dateTimeLocalValue = value => value || "";

  function bindEditButtons() {
    document.querySelectorAll("[data-edit-event]").forEach(button => {
      button.onclick = () => {
        if (!canManage()) {
          showMessage("Du hast keine Berechtigung, Dienste zu bearbeiten.");
          return;
        }

        const service = getEvents().find(
          item => String(item.id) === String(button.dataset.editEvent)
        );

        if (!service) {
          showMessage("Dienst wurde nicht gefunden.");
          return;
        }

        const form = document.getElementById("eventForm");
        if (!form) {
          showMessage("Das Dienstformular wurde nicht gefunden.");
          return;
        }

        form.elements.title.value = service.title || "";
        form.elements.starts_at.value = dateTimeLocalValue(service.starts_at);
        form.elements.ends_at.value = dateTimeLocalValue(service.ends_at);
        form.elements.location.value = service.location || "";
        form.elements.color.value = service.color || "#c62828";
        form.elements.description.value = service.description || "";\n        if (form.elements.registration_enabled) form.elements.registration_enabled.checked = service.registration_enabled !== false;
        window.JUVIS_SERVICE_GROUPS_UI?.populateEventSelection(service);

        window.editingEventId = service.id;

        const panel = document.getElementById("eventFormPanel");
        panel.classList.remove("hidden");
        panel.querySelector("h2").textContent = "Dienst bearbeiten";
        form.querySelector('[type="submit"]').textContent = "Änderungen speichern";
      };
    });
  }

  function init(options = {}) {
    getEvents = options.getEvents || getEvents;
    canManage = options.canManage || canManage;
    showMessage = options.showMessage || showMessage;
    dateTimeLocalValue = options.dateTimeLocalValue || dateTimeLocalValue;
  }

  window.JUVIS_EVENT_ACTIONS = { init, bindEditButtons };
})();
