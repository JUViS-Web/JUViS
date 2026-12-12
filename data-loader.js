(() => {
  let getSupabase = () => null;
  let getCache = () => ({});
  let canViewAttendance = () => false;
  let canManageFegedienst = () => false;
  let canManageServiceGroups = () => false;
  let render = () => {};
  let showMessage = () => {};
  let activeLoad = null;

  async function db(table) {
    const orderColumn =
      table === "events" ? "starts_at" :
      table === "exercises" ? "planned_date" :
      table === "event_registrations" ? "responded_at" :
      "created_at";

    const { data, error } = await getSupabase()
      .from(table)
      .select("*")
      .order(orderColumn, {
        ascending: true,
        nullsFirst: false
      });

    if (error) throw error;
    return data || [];
  }

  async function load() {
    if (activeLoad) return activeLoad;
    activeLoad = loadInternal();
    try { return await activeLoad; }
    finally { activeLoad = null; }
  }

  async function loadInternal() {
    const cache = getCache();
    const failures = [];

    // Vorhandene Werte zurücksetzen, damit fehlgeschlagene Abrufe keine
    // veralteten Datensätze anzeigen.
    for (const key of [
      "members", "events", "exercises", "clothing", "docs", "birthdays",
      "eventParticipants", "eventRegistrations", "serviceGroups",
      "serviceGroupMembers", "attendance", "fegedienstRecords",
      "fegedienstMembers", "awards"
    ]) cache[key] = [];

    const tasks = [
      ["Mitglieder", async () => { cache.members = await db("members"); }],
      ["Dienstplan", async () => { cache.events = await db("events"); }],
      ["Übungsdaten", async () => { cache.exercises = await db("exercises"); }],
      ["Bekleidung", async () => { cache.clothing = await db("clothing"); }],
      ["Dokumente und Links", async () => { cache.docs = await db("documents"); }],
      ["Geburtstage", async () => {
        const { data, error } = await getSupabase().rpc("juvis_get_calendar_birthdays");
        if (error) throw error;
        cache.birthdays = data || [];
      }],
      ["Teilnehmerzuordnungen", async () => { cache.eventParticipants = await db("event_participants"); }],
      ["Dienst-Anmeldungen", async () => { cache.eventRegistrations = await db("event_registrations"); }],
      ["Dienstgruppen", async () => {
        if (!canManageServiceGroups()) return;
        cache.serviceGroups = await db("service_groups");
        cache.serviceGroupMembers = await db("service_group_members");
      }],
      ["Anwesenheit", async () => {
        if (canViewAttendance()) cache.attendance = await db("attendance");
      }],
      ["Fegedienst", async () => {
        if (!canManageFegedienst()) return;
        cache.fegedienstRecords = await db("fegedienst_records");
        cache.fegedienstMembers = await db("fegedienst_members");
      }],
      ["Auszeichnungen", async () => { cache.awards = await db("member_awards"); }]
    ];

    // Ein Datenbankabruf zur Zeit. Gleichzeitige Modulstarts hatten den
    // Supabase-Verbindungspool mit PGRST003/57014-Timeouts erschoepft.
    let nextTask = 0;
    async function worker() {
      while (nextTask < tasks.length) {
        const index = nextTask++;
        const [label, run] = tasks[index];
        let lastError = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await run();
            lastError = null;
            break;
          } catch (error) {
            lastError = error;
            const code = String(error?.code || "");
            const status = Number(error?.status || error?.statusCode || 0);
            const message = String(error?.message || error || "").toLowerCase();
            const transient = code === "PGRST003" || code === "57014" ||
              status === 502 || status === 503 || status === 504 ||
              message.includes("timeout") || message.includes("fetch failed") ||
              message.includes("network");
            if (!transient || attempt === 2) break;
            await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
          }
        }
        if (lastError) {
          failures.push(label + ": " + (lastError?.message || String(lastError)));
          console.error("JF DIGITAL – " + label + " konnten nicht geladen werden:", lastError);
        }
      }
    }

    await worker();

    try {
      render();
    } catch (error) {
      failures.push("Darstellung: " + (error?.message || String(error)));
      console.error("JF DIGITAL – Daten konnten nicht dargestellt werden:", error);
    }

    if (failures.length) {
      showMessage("Einige Daten konnten nicht geladen werden. Andere Bereiche bleiben weiterhin nutzbar. " + failures.join(" · "));
    }

    return { success: failures.length === 0, failures };
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getCache = options.getCache || getCache;
    canViewAttendance = options.canViewAttendance || canViewAttendance;
    canManageFegedienst = options.canManageFegedienst || canManageFegedienst;
    canManageServiceGroups = options.canManageServiceGroups || canManageServiceGroups;
    render = options.render || render;
    showMessage = options.showMessage || showMessage;
  }

  window.JUVIS_DATA_LOADER = { init, db, load };
})();
