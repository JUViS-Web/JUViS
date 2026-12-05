(() => {
  const $ = id => document.getElementById(id);
  let getUser = () => null;
  let getProfile = () => null;
  let getRole = () => "";
  let saveProfile = async () => { throw new Error("Speichern nicht verfügbar."); };

  function show() {
    const panel = $("guardianProfilePanel");
    const form = $("guardianProfileForm");
    if (!panel || !form) return;
    const visible = getRole() === "erziehungsberechtigte";
    panel.classList.toggle("hidden", !visible);
    if (!visible) return;

    const profile = getProfile() || {};
    const user = getUser() || {};
    form.elements.display_name.value = profile.display_name || "";
    form.elements.email.value = user.email || "";
    form.elements.phone.value = profile.phone || "";
  }

  async function submit(event) {
    event.preventDefault();
    const form = $("guardianProfileForm");
    const button = $("saveGuardianProfile");
    const status = $("guardianProfileStatus");
    if (!form || getRole() !== "erziehungsberechtigte") return;

    const data = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    status.textContent = "Kontaktdaten werden gespeichert …";
    try {
      const result = await saveProfile({
        display_name: String(data.display_name || "").trim(),
        email: String(data.email || "").trim(),
        phone: String(data.phone || "").trim()
      });
      status.textContent = result?.emailPending
        ? "Profil gespeichert. Für die neue E-Mail-Adresse wurde eine Bestätigung angefordert."
        : "Kontaktdaten erfolgreich gespeichert.";
      if (result?.emailPending) {
        form.elements.email.value = data.email;
      } else {
        show();
      }
    } catch (error) {
      status.textContent = "Speichern fehlgeschlagen: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function init(options = {}) {
    getUser = options.getUser || getUser;
    getProfile = options.getProfile || getProfile;
    getRole = options.getRole || getRole;
    saveProfile = options.saveProfile || saveProfile;
    $("guardianProfileForm")?.addEventListener("submit", submit);
  }

  window.JUVIS_PROFILE_UI = { init, show };
})();
