(() => {
  function renderCalendar(options = {}) {
  const {
    calendarDate,
    calendarMode,
    canManage,
    getRegistrations = () => [],
    canViewRegistrations = () => false,
    canOpenServiceBook = () => false,
    removeButton,
    escapeHtml
  } = options;
  const $ = id => document.getElementById(id);
  const admin = canManage;
  const showActions = () => admin() || canOpenServiceBook();
  const esc = escapeHtml;
  const container = $("calendarView");
  if (!container) return;

  const events = [...(options.getEvents?.() || [])].sort(
    (a, b) => new Date(a.starts_at) - new Date(b.starts_at)
  );

  const date = new Date(calendarDate);
  const title = $("calendarTitle");

  const formatDate = value =>
    value.toLocaleDateString("de-DE");

  const eventBlock = event => {
  const start = new Date(event.starts_at);
  const end = event.ends_at
    ? new Date(event.ends_at)
    : new Date(start.getTime() + 2 * 60 * 60 * 1000);

  const actions = showActions() ? `
    <details style="position:absolute;right:3px;top:2px;z-index:20;">
      <summary aria-label="Weitere Aktionen" style="cursor:pointer;list-style:none;font-size:19px;font-weight:bold;line-height:18px;padding:0 3px;">…</summary>
      <div style="position:absolute;right:0;top:100%;min-width:145px;padding:6px;background:#222;border:1px solid #666;border-radius:6px;box-shadow:0 3px 10px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:5px;">
        ${canOpenServiceBook() ? `
          <button type="button" data-open-service-book="${esc(event.id)}">Dienstbuch öffnen</button>
        ` : ""}
        ${admin() ? `
          <button type="button" data-edit-event="${esc(event.id)}">Bearbeiten</button>
          ${removeButton("events", event.id)}
        ` : ""}
      </div>
    </details>` : "";

  return `
    <div style="position:relative;height:100%;box-sizing:border-box;margin:0;padding:2px 25px 2px 4px;background:${esc(event.color || "#c62828")};color:white;border-radius:5px;font-size:11px;line-height:12px;overflow:visible;">
      <b style="display:block;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(event.title)}</b>
      <span style="display:block;font-size:10px;white-space:nowrap;">
        ${start.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}
        –
        ${end.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}
      </span>
      ${canViewRegistrations() ? (() => { const rows = getRegistrations().filter(row => row.event_id === event.id); const registered = rows.filter(row => row.status === "registered").length; const declined = rows.filter(row => row.status === "declined").length; return `<span style="display:block;font-size:9px;white-space:nowrap;">${registered} angemeldet · ${declined} abgemeldet</span>`; })() : ""}
      ${actions}
    </div>
  `;
};

  if (calendarMode === "day") {
    title.textContent = formatDate(date);

    container.innerHTML = `
      <div style="position:relative;height:1080px;margin-left:55px;">
        ${Array.from({length:18},(_,i)=>`
          <div style="position:absolute;top:${i*60}px;left:-55px;height:60px;font-size:12px;">
            ${String(i+6).padStart(2,"0")}:00
          </div>
          <div style="position:absolute;top:${i*60}px;left:0;right:0;border-top:1px solid #ddd;"></div>
        `).join("")}
        ${events.filter(event =>
          new Date(event.starts_at).toDateString() === date.toDateString()
        ).map(event => {
          const start = new Date(event.starts_at);
          const end = event.ends_at
            ? new Date(event.ends_at)
            : new Date(start.getTime() + 2*60*60*1000);

          return `
            <div style="position:absolute;top:${(start.getHours()+start.getMinutes()/60-6)*60}px;height:${Math.max(25,(end-start)/60000)}px;left:3px;right:3px;">
              ${eventBlock(event)}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  if (calendarMode === "week") {
    const monday = new Date(date);
    monday.setDate(date.getDate() - ((date.getDay()+6)%7));
    monday.setHours(0,0,0,0);

    const days = Array.from({length:7},(_,i)=>{
      const day = new Date(monday);
      day.setDate(monday.getDate()+i);
      return day;
    });

    title.textContent =
      `${formatDate(monday)} – ${formatDate(days[6])}`;

    container.innerHTML = `
      <div style="display:grid;grid-template-columns:55px repeat(7,minmax(110px,1fr));overflow-x:auto;">
        <div></div>
        ${days.map(day=>`
          <div style="text-align:center;padding:8px;border-bottom:1px solid #888;">
            <b>${day.toLocaleDateString("de-DE",{weekday:"short"})}</b><br>
            ${day.getDate()}.${day.getMonth()+1}.
          </div>
        `).join("")}
        <div>
          ${Array.from({length:18},(_,i)=>`
            <div style="height:60px;font-size:12px;">${String(i+6).padStart(2,"0")}:00</div>
          `).join("")}
        </div>
        ${days.map(day=>`
          <div style="position:relative;height:1080px;border-left:1px solid #888;">
            ${Array.from({length:18},(_,i)=>`
              <div style="position:absolute;top:${i*60}px;width:100%;border-top:1px solid #ddd;"></div>
            `).join("")}
            ${events.filter(event =>
              new Date(event.starts_at).toDateString() === day.toDateString()
            ).map(event=>{
              const start = new Date(event.starts_at);
              const end = event.ends_at
                ? new Date(event.ends_at)
                : new Date(start.getTime()+2*60*60*1000);

              return `
                <div style="position:absolute;top:${(start.getHours()+start.getMinutes()/60-6)*60}px;height:${Math.max(25,(end-start)/60000)}px;left:3px;right:3px;">
                  ${eventBlock(event)}
                </div>
              `;
            }).join("")}
          </div>
        `).join("")}
      </div>
    `;
  }

  if (calendarMode === "month") {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year,month,1);
    const offset = (firstDay.getDay()+6)%7;
    const daysInMonth = new Date(year,month+1,0).getDate();

    title.textContent = date.toLocaleDateString("de-DE",{
      month:"long",year:"numeric"
    });

    container.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;">
        ${["Mo","Di","Mi","Do","Fr","Sa","So"].map(day=>`
          <b style="text-align:center;padding:6px;">${day}</b>
        `).join("")}
        ${Array.from({length:offset},()=>"<div></div>").join("")}
        ${Array.from({length:daysInMonth},(_,i)=>{
          const day = new Date(year,month,i+1);
          const dayEvents = events.filter(event =>
            new Date(event.starts_at).toDateString() === day.toDateString()
          );

          return `
            <div style="min-height:90px;border:1px solid #ddd;border-radius:5px;padding:4px;">
              <b>${i+1}</b>
              ${dayEvents.map(event=>`
                <div style="background:${esc(event.color || "#c62828")};color:white;border-radius:3px;padding:3px;margin-top:3px;font-size:11px;">
  <b>${esc(event.title)}</b>
  ${admin() ? `
    <div style="margin-top:3px;">
      <button type="button" data-edit-event="${esc(event.id)}">Bearbeiten</button>
      ${removeButton("events", event.id)}
    </div>
  ` : ""}
</div>
              `).join("")}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }
}


  function bindNavigation(options = {}) {
    const $ = id => document.getElementById(id);

    const addButton = $("addEventButton");
    if (addButton) {
      addButton.hidden = !options.canCreate?.();
      addButton.onclick = () => {
        const form = $("eventForm");
        if (form) form.reset();
        window.editingEventId = null;
        const panel = $("eventFormPanel");
        if (panel) {
          panel.classList.remove("hidden");
          panel.querySelector("h2").textContent = "Dienst erstellen";
          form?.querySelector('[type="submit"]') && (form.querySelector('[type="submit"]').textContent = "Dienst speichern");
        }
        window.JUVIS_SERVICE_GROUPS_UI?.renderEventPicker({scope:"all",groupIds:[],memberIds:[]});
      };
    }

    const closeButton = $("closeEventForm");
    if (closeButton) {
      closeButton.onclick = () => {
        $("eventFormPanel")?.classList.add("hidden");
      };
    }

    const changeDate = direction => {
      const date = new Date(options.getCalendarDate());
      const mode = options.getCalendarMode();

      if (mode === "day") {
        date.setDate(date.getDate() + direction);
      } else if (mode === "week") {
        date.setDate(date.getDate() + direction * 7);
      } else {
        date.setMonth(date.getMonth() + direction);
      }

      options.setCalendarDate(date);
      options.render();
    };

    $("calendarPrevious")?.addEventListener("click", () => changeDate(-1));
    $("calendarNext")?.addEventListener("click", () => changeDate(1));

    document.querySelectorAll("[data-calendar-mode]").forEach(button => {
      button.onclick = () => {
        options.setCalendarMode(button.dataset.calendarMode);

        document.querySelectorAll("[data-calendar-mode]").forEach(modeButton => {
          modeButton.classList.remove("primary");
        });

        button.classList.add("primary");
        options.render();
      };
    });
  }

  function bindEventForm(options = {}) {
    const form = document.getElementById("eventForm");
    if (!form) return;

    form.onsubmit = async event => {
      event.preventDefault();

      const editingId = window.editingEventId;
      const allowed = editingId
        ? options.canUpdate?.()
        : options.canCreate?.();
      if (!allowed) {
        options.showMessage?.("Keine Berechtigung zum Speichern.");
        return;
      }

      const data = options.getFormData(form);
      const startsAt = new Date(data.starts_at);
      const endsAt = new Date(data.ends_at);

      if (endsAt <= startsAt) {
        alert("Die Endzeit muss nach der Anfangszeit liegen.");
        return;
      }

      const eventData = {
        title: data.title,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        location: data.location || null,
        description: data.description || null,
        color: data.color || "#c62828",
        registration_enabled: data.registration_enabled === "on"
      };

      try {
        const saved = await options.saveEvent(eventData, editingId);
        if (!saved) return;

        if (editingId) {
          window.editingEventId = null;
          options.showMessage?.("Dienst erfolgreich aktualisiert.");
        }

        form.reset();
        document.getElementById("eventFormPanel").classList.add("hidden");
        document.getElementById("eventFormPanel").querySelector("h2").textContent = "Dienst erstellen";
        form.querySelector('[type="submit"]').textContent = "Dienst speichern";
        await options.reload();
      } catch (error) {
        options.showMessage?.("Speichern fehlgeschlagen: " + error.message);
      }
    };
  }

  window.JUVIS_CALENDAR_UI = { render: renderCalendar, bindEventForm, bindNavigation };
})();