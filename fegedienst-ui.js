(() => {
  function setup(options = {}) {
    const nobody = document.getElementById("fegedienstNobody");
    const form = document.getElementById("fegedienstForm");
    const memberList = document.getElementById("fegedienstMemberList");

    if (!nobody || !form || !memberList) return;

    const allowed = Boolean(options.canManage);

    function updateMemberCheckboxes() {
      memberList
        .querySelectorAll('input[name="fegedienst_member"]')
        .forEach(checkbox => {
          checkbox.disabled = !allowed || nobody.checked;
          if (nobody.checked) checkbox.checked = false;
        });
    }

    nobody.onchange = updateMemberCheckboxes;

    memberList.addEventListener("change", event => {
      if (
        event.target.matches('input[name="fegedienst_member"]') &&
        event.target.checked
      ) {
        nobody.checked = false;
        updateMemberCheckboxes();
      }
    });

    form.querySelectorAll("input, select, textarea, button").forEach(control => {
      control.disabled = !allowed;
    });

    updateMemberCheckboxes();
  }

  function render(data, escapeHtml, canManage) {
    const eventSelect = document.getElementById("fegedienstEvent");
    const memberList = document.getElementById("fegedienstMemberList");
    const history = document.getElementById("fegedienstHistory");
    const stats = document.getElementById("fegedienstStats");

    if (!eventSelect || !memberList || !history || !stats) return;

    const previousEventId = eventSelect.value;
    const events = data.events || [];
    const members = data.members || [];
    const records = data.fegedienstRecords || [];
    const recordMembers = data.fegedienstMembers || [];
    const attendance = data.attendance || [];

    eventSelect.innerHTML =
      '<option value="">Bitte Dienst auswählen</option>' +
      events.slice().sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
        .map(event => {
          const date = event.starts_at
            ? new Date(event.starts_at).toLocaleDateString("de-DE")
            : "Ohne Datum";
          return `<option value="${escapeHtml(event.id)}">${escapeHtml(date)} – ${escapeHtml(event.title)}</option>`;
        }).join("");

    if (events.some(event => event.id === previousEventId)) {
      eventSelect.value = previousEventId;
      setup({ canManage });
    }

    memberList.innerHTML = members.filter(member => !member.leave_date)
      .slice().sort((a, b) =>
        `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, "de")
      ).map(member => `
        <label class="fegedienst-member">
          <input type="checkbox" name="fegedienst_member" value="${escapeHtml(member.id)}">
          ${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}
        </label>
      `).join("") || '<p class="muted">Keine Mitglieder vorhanden.</p>';

    history.innerHTML = records.slice().sort((a, b) => {
      const eventA = events.find(e => e.id === a.event_id);
      const eventB = events.find(e => e.id === b.event_id);
      return new Date(eventB?.starts_at || 0) - new Date(eventA?.starts_at || 0);
    }).map(record => {
      const event = events.find(e => e.id === record.event_id);
      const assigned = recordMembers.filter(item => item.record_id === record.id)
        .map(item => members.find(member => member.id === item.member_id)).filter(Boolean);
      const names = record.nobody_swept
        ? "Niemand hat gefegt"
        : assigned.map(member => `${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}`).join(", ") || "Keine Mitglieder eingetragen";

      return `
        <div class="entry">
          <div class="icon">✓</div>
          <div class="grow">
            <b>${escapeHtml(event?.title || "Unbekannter Dienst")}</b>
            <small>
              ${event?.starts_at ? escapeHtml(new Date(event.starts_at).toLocaleDateString("de-DE")) : "Ohne Datum"}
              <br>${names}
              ${record.notes ? `<br>${escapeHtml(record.notes)}` : ""}
            </small>
          </div>
        </div>
      `;
    }).join("") || '<p class="muted">Noch keine Fegedienste erfasst.</p>';

    const counts = members.filter(member => !member.leave_date).map(member => {
      const memberRecords = recordMembers.filter(item => {
        const record = records.find(r => r.id === item.record_id);
        return item.member_id === member.id && record && !record.nobody_swept;
      });
      const dates = memberRecords.map(item => {
        const record = records.find(r => r.id === item.record_id);
        const event = events.find(e => e.id === record?.event_id);
        return event?.starts_at ? new Date(event.starts_at) : null;
      }).filter(Boolean).sort((a, b) => b - a);

      return {
        id: member.id,
        name: `${member.first_name} ${member.last_name}`,
        count: memberRecords.length,
        lastDate: dates[0] || null
      };
    }).sort((a, b) =>
      a.count - b.count ||
      (a.lastDate?.getTime() || 0) - (b.lastDate?.getTime() || 0) ||
      a.name.localeCompare(b.name, "de")
    );

    const selectedEventId = eventSelect.value;
    const eligibleMemberIds = new Set(
      members.filter(member => !member.leave_date).filter(member => {
        const attendanceRecord = attendance.find(entry =>
          String(entry.event_id) === String(selectedEventId) &&
          String(entry.member_id) === String(member.id)
        );
        const status = attendanceRecord?.status || "present";
        return status === "present" || status === "late";
      }).map(member => member.id)
    );

    const recommended = counts.filter(item => eligibleMemberIds.has(item.id)).slice(0, 3);
    const recommendationHtml = recommended.length ? `
      <div class="fegedienst-recommendations">
        <p class="muted">
          Diese Mitglieder haben nach der bisherigen Statistik Vorrang.
          Die endgültige Auswahl triffst du selbst.
        </p>
        ${recommended.map((item, index) => `
          <div class="fegedienst-recommendation">
            <span class="fegedienst-rank">${index + 1}</span>
            <div class="grow">
              <b>${escapeHtml(item.name)}</b>
              <small>
                ${item.count} ${item.count === 1 ? "Fegedienst" : "Fegedienste"}
                · Zuletzt:
                ${item.lastDate ? escapeHtml(item.lastDate.toLocaleDateString("de-DE")) : "Noch nie"}
              </small>
            </div>
          </div>
        `).join("")}
      </div>
    ` : '<p class="muted">Keine Mitglieder vorhanden.</p>';

    stats.innerHTML = `
      <h3>Nächste Empfehlung</h3>
      ${recommendationHtml}
      <h3>Gesamtübersicht</h3>
      ${counts.map(item => `
        <div class="entry">
          <div class="icon">#</div>
          <div class="grow">
            <b>${escapeHtml(item.name)}</b>
            <small>
              ${item.count} ${item.count === 1 ? "Fegedienst" : "Fegedienste"}
              <br>Zuletzt: ${item.lastDate ? escapeHtml(item.lastDate.toLocaleDateString("de-DE")) : "Noch nie"}
            </small>
          </div>
        </div>
      `).join("") || '<p class="muted">Keine Mitglieder vorhanden.</p>'}
    `;
  }

  function bindFormSubmit(options = {}) {
    const form = document.getElementById("fegedienstForm");
    if (!form) return;

    form.onsubmit = async event => {
      event.preventDefault();

      if (!options.canManage?.()) {
        options.showMessage?.("Keine Berechtigung für den Fegedienst.");
        return;
      }

      const eventId = form.event_id.value;
      const nobodySwept = document.getElementById("fegedienstNobody").checked;
      const notes = document.getElementById("fegedienstNotes").value.trim();
      const selectedMembers = [
        ...form.querySelectorAll('input[name="fegedienst_member"]:checked')
      ].map(input => input.value);

      if (!eventId) {
        options.showMessage?.("Bitte wähle einen Dienst aus.");
        return;
      }

      if (nobodySwept && selectedMembers.length > 0) {
        options.showMessage?.("Wähle entweder Mitglieder oder „Niemand hat gefegt“.");
        return;
      }

      if (!nobodySwept && selectedMembers.length === 0) {
        options.showMessage?.("Wähle mindestens ein Mitglied oder „Niemand hat gefegt“.");
        return;
      }

      try {
        await options.saveRecord({ eventId, nobodySwept, notes, selectedMembers });
        options.showMessage?.("Fegedienst wurde gespeichert.");
        form.reset();
        await options.reload?.();
      } catch (error) {
        options.showMessage?.("Fegedienst konnte nicht gespeichert werden: " + error.message);
      }
    };
  }

  window.JUVIS_FEGEDIENST_UI = { setup, render, bindFormSubmit };
})();