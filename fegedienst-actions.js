(() => {
  let getSupabase = () => null;
  let getUserId = () => null;

  async function saveRecord({ eventId, nobodySwept, notes, selectedMembers }) {
    const sb = getSupabase();
    const userId = getUserId();
    if (!sb || !userId) throw new Error("Anmeldung fehlt.");

    const { data: existing, error: findError } = await sb
      .from("fegedienst_records")
      .select("id")
      .eq("event_id", eventId)
      .maybeSingle();

    if (findError) throw findError;

    let recordId;

    if (existing) {
      const { error: updateError } = await sb
        .from("fegedienst_records")
        .update({
          nobody_swept: nobodySwept,
          notes: notes || null,
          recorded_by: userId,
          updated_at: new Date().toISOString()
        })
        .eq("id", existing.id);

      if (updateError) throw updateError;
      recordId = existing.id;

      const { error: deleteError } = await sb
        .from("fegedienst_members")
        .delete()
        .eq("record_id", recordId);

      if (deleteError) throw deleteError;
    } else {
      const { data: inserted, error: insertError } = await sb
        .from("fegedienst_records")
        .insert({
          event_id: eventId,
          nobody_swept: nobodySwept,
          notes: notes || null,
          recorded_by: userId
        })
        .select("id")
        .single();

      if (insertError) throw insertError;
      recordId = inserted.id;
    }

    if (selectedMembers.length > 0) {
      const rows = selectedMembers.map(memberId => ({
        record_id: recordId,
        member_id: memberId
      }));

      const { error: membersError } = await sb
        .from("fegedienst_members")
        .insert(rows);

      if (membersError) throw membersError;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUserId = options.getUserId || getUserId;
  }

  window.JUVIS_FEGEDIENST_ACTIONS = { init, saveRecord };
})();
