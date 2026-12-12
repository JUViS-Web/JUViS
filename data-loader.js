(() => {
  let getSupabase = () => null;
  let getCache = () => ({});
  let canViewAttendance = () => false;
  let canManageFegedienst = () => false;
  let canManageServiceGroups = () => false;
  let render = () => {};
  let showMessage = () => {};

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
        const [groups, groupMembers] = await Promise.all([
          db("service_groups"), db("service_group_members")
        ]);
        cache.serviceGroups = groups;
        cache.serviceGroupMembers = groupMembers;
      }],
      ["Anwesenheit", async () => {
        if (canViewAttendance()) cache.attendance = await db("attendance");
      }],
      ["Fegedienst", async () => {
        if (!canManageFegedienst()) return;
        const [records, members] = await Promise.all([
          db("fegedienst_records"), db("fegedienst_members")
        ]);
        cache.fegedienstRecords = records;
        cache.fegedienstMembers = members;
      }],
      ["Auszeichnungen", async () => { cache.awards = await db("member_awards"); }]
    ];

    // Maximal zwei gleichzeitige Datenbankabrufe. Die vorherige Variante
    // startete fünf Hauptabfragen parallel und brach beim ersten Fehler
    // den gesamten Ladevorgang ab.
    let nextTask = 0;
    async function worker() {
      while (nextTask < tasks.length) {
        const index = nextTask++;
        const [label, run] = tasks[index];
        try {
          await run();
        } catch (error) {
          failures.push(label + ": " + (error?.message || String(error)));
          console.error("JF DIGITAL – " + label + " konnten nicht geladen werden:", error);
        }
      }
    }

    await Promise.all([
      worker(),
      worker()
    ]);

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
