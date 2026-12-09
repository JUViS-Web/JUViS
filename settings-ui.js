(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  let preferences = {
    global_enabled: true,
    categories: {}
  };
  let saveQueue = Promise.resolve();

  const defaults = {
    events_new: true,
    events_changed: true,
    events_cancelled: true,
    events_reminder_5d: true,
    events_reminder_3h: true,
    attendance_absent: true,
    attendance_late: true,
    attendance_changed: true,
    tickets_new: true,
    tickets_assigned: true,
    tickets_status: true,
    tickets_reply: true,
    messages_new: true,
    chat_new: true,
    clothing_changed: true,
    docs_new: true,
    docs_changed: true,
    awards_new: true,
    announcements: true,
    birthdays: true
  };

  function setStatus(message, error = false) {
    const node = $("pushPreferencesStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("dangertext", error);
  }

  function render() {
    const master = $("pushPreferencesEnabled");
    if (master) master.checked = preferences.global_enabled !== false;

    document.querySelectorAll("[data-setting-category]").forEach(input => {
      const key = input.dataset.settingCategory;
      input.checked = preferences.categories[key] !== false;
      input.disabled = preferences.global_enabled === false;
    });
  }

  async function persist() {
    const user = getUser();
    const supabase = getSupabase();
    if (!user || !supabase) return;

    const payload = {
      user_id: user.id,
      global_enabled: preferences.global_enabled !== false,
      categories: { ...defaults, ...preferences.categories },
      updated_at: new Date().toISOString()
    };

    saveQueue = saveQueue.then(async () => {
      setStatus("Einstellungen werden gespeichert …");
      const { error } = await supabase.from("push_preferences")
        .upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      setStatus("Einstellungen gespeichert.");
    }).catch(error => {
      console.error("JUVIS Push-Einstellungen:", error);
      setStatus("Speichern fehlgeschlagen: " + (error.message || String(error)), true);
    });
    return saveQueue;
  }

  async function load() {
    const user = getUser();
    const supabase = getSupabase();
    if (!user || !supabase) return;

    setStatus("Einstellungen werden geladen …");
    try {
      const { data, error } = await supabase.from("push_preferences")
        .select("global_enabled,categories")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;

      preferences = {
        global_enabled: data?.global_enabled !== false,
        categories: { ...defaults, ...(data?.categories || {}) }
      };
      render();
      setStatus("Einstellungen geladen.");
    } catch (error) {
      setStatus("Einstellungen konnten nicht geladen werden: " + (error.message || String(error)), true);
    }
  }

  function bind() {
    $("pushPreferencesEnabled")?.addEventListener("change", async event => {
      preferences.global_enabled = event.target.checked;
      render();
      await persist();
    });

    document.querySelectorAll("[data-setting-category]").forEach(input => {
      input.addEventListener("change", async event => {
        const key = event.target.dataset.settingCategory;
        preferences.categories[key] = event.target.checked;
        await persist();
      });
    });
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    bind();
  }

  window.JUVIS_SETTINGS_UI = { init, load };
})();
