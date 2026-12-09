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
    try {
      [
        cache.members,
        cache.events,
        cache.exercises,
        cache.clothing,
        cache.docs
      ] = await Promise.all([
        db("members"),
        db("events"),
        db("exercises"),
        db("clothing"),
        db("documents")
      ]);

      try {
        const { data: birthdays, error: birthdayError } = await getSupabase()
          .rpc("juvis_get_calendar_birthdays");
        if (birthdayError) throw birthdayError;
        cache.birthdays = birthdays || [];
      } catch (birthdayError) {
        cache.birthdays = [];
        console.error("Geburtstage konnten nicht geladen werden:", birthdayError);
      }

      cache.eventParticipants = await db("event_participants");
      cache.eventRegistrations = await db("event_registrations");

      if (canManageServiceGroups()) {
        const [groups, groupMembers] = await Promise.all([
          db("service_groups"),
          db("service_group_members")
        ]);
        cache.serviceGroups = groups;
        cache.serviceGroupMembers = groupMembers;
      } else {
        cache.serviceGroups = [];
        cache.serviceGroupMembers = [];
      }

      if (canViewAttendance()) {
        cache.attendance = await db("attendance");
      } else {
        cache.attendance = [];
      }

      if (canManageFegedienst()) {
        const [records, members] = await Promise.all([
          db("fegedienst_records"),
          db("fegedienst_members")
        ]);
        cache.fegedienstRecords = records;
        cache.fegedienstMembers = members;
      } else {
        cache.fegedienstRecords = [];
        cache.fegedienstMembers = [];
      }

      try {
        cache.awards = await db("member_awards");
      } catch (error) {
        cache.awards = [];
        console.error("Auszeichnungen konnten nicht geladen werden:", error);
      }

      render();
    } catch (error) {
      showMessage("Daten konnten nicht geladen werden: " + error.message);
    }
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
