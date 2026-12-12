(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let sb = null;
  let currentUser = null;
  let currentRole = () => "member";
  let canCreate = () => false;
  let escapeHtml = value => String(value ?? "");
  let directory = [];
  let loading = false;
  let realtimeChannel = null;

  const roleLabels = {
    admin: "Administrator",
    jf_wart: "Jugendfeuerwehrwart",
    jf_stellvertreter: "Stellvertretender Jugendfeuerwehrwart",
    betreuer: "Betreuer",
    jugendsprecher: "Jugendsprecher",
    stv_jugendsprecher: "Stellvertretender Jugendsprecher",
    member: "Mitglied",
    erziehungsberechtigte: "Erziehungsberechtigte",
    sonstige_funktion: "Sonstige Funktion"
  };

  function status(message, error = false) {
    const node = $("pagerStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("dangertext", error);
  }

  function priorityLabel(value) {
    return value === "critical" ? "Höchste Priorität" :
      value === "high" ? "Hohe Priorität" : "Normal";
  }

  function responseLabel(value) {
    return value === "yes" ? "Ja – dabei" : value === "no" ? "Nein – verhindert" : "Keine Rückmeldung";
  }

  function formatDate(value) {
    if (!value) return "–";
    return new Date(value).toLocaleString("de-DE", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  async function loadDirectory() {
    if (!canCreate()) return;
    const { data, error } = await sb.rpc("juvis_admin_list_users");
    if (error) throw error;
    directory = (data || []).map(item => ({
      id: item.user_id || item.id,
      display_name: item.display_name || item.username || item.email || "Benutzer",
      role: item.user_role || item.role || "member"
    })).filter(item => item.id);
    renderDirectory();
  }

  function renderDirectory() {
    const roles = $("pagerRoleTargets");
    const users = $("pagerUserTargets");
    if (roles) {
      const roleOptions = Object.entries(roleLabels)
        .filter(([value]) => value !== "admin" && value !== "erziehungsberechtigte")
        .map(([value,label]) => '<label class="pager-check"><input type="checkbox" name="pagerRole" value="' +
          escapeHtml(value) + '"><span>' + escapeHtml(label) + '</span></label>').join("");
      roles.innerHTML = roleOptions;
    }
    if (users) {
      users.innerHTML = directory.filter(item => item.id !== currentUser?.id).map(item =>
        '<label class="pager-check"><input type="checkbox" name="pagerUser" value="' +
        escapeHtml(item.id) + '"><span>' + escapeHtml(item.display_name || "Unbenannt") +
        '<small>' + escapeHtml(roleLabels[item.role] || item.role || "–") + '</small></span></label>'
      ).join("") || '<p class="muted">Keine weiteren Benutzer vorhanden.</p>';
    }
  }

  function updateTargetFields() {
    const type = $("pagerTargetType")?.value || "roles";
    $("pagerRoleTargets")?.classList.toggle("hidden", type !== "roles");
    $("pagerUserTargets")?.classList.toggle("hidden", type !== "users");
    $("pagerAllWarning")?.classList.toggle("hidden", type !== "all");
  }

  async function sendAlarm(event) {
    event.preventDefault();
    if (!canCreate()) return status("Keine Berechtigung zum Auslösen eines Pagers.", true);
    const title = $("pagerTitle").value.trim();
    const message = $("pagerMessage").value.trim();
    const priority = $("pagerPriority").value;
    const targetType = $("pagerTargetType").value;
    let targetRoles = [];
    let targetUserIds = [];

    if (targetType === "roles") {
      targetRoles = [...document.querySelectorAll('input[name="pagerRole"]:checked')].map(node => node.value);
      if (!targetRoles.length) return status("Bitte mindestens eine Empfängerrolle auswählen.", true);
    }
    if (targetType === "users") {
      targetUserIds = [...document.querySelectorAll('input[name="pagerUser"]:checked')].map(node => node.value);
      if (!targetUserIds.length) return status("Bitte mindestens einen Empfänger auswählen.", true);
    }
    if (!title || !message) return status("Bitte Titel und Alarmmeldung eingeben.", true);

    const button = $("pagerSendButton");
    button.disabled = true;
    status("Alarm wird angelegt und versendet …");
    try {
      const { data, error } = await sb.rpc("juvis_create_pager_alarm", {
        p_title: title,
        p_message: message,
        p_priority: priority,
        p_target_type: targetType,
        p_target_roles: targetType === "roles" ? targetRoles : null,
        p_target_user_ids: targetType === "users" ? targetUserIds : null,
        p_remind_after_minutes: Number($("pagerReminderMinutes").value || 5)
      });
      if (error) throw error;
      const alarmId = data?.alarm_id;
      const recipientIds = data?.recipient_ids || [];
      if (!alarmId || !recipientIds.length) throw new Error("Alarm wurde ohne Empfänger angelegt.");

      const pushResult = await sb.functions.invoke("juvis-send-push", {
        body: {
          title: priority === "critical" ? "🚨 JUVIS-PAGER · ALARM" : "JUVIS-PAGER · " + priorityLabel(priority),
          body: title + ": " + message,
          category: "pager_alarm",
          alarmId,
          priority,
          url: "./?page=pager&pager_alarm=" + encodeURIComponent(alarmId),
          tag: "juvis-pager-" + alarmId,
          target: { type: "users", userIds: recipientIds }
        }
      });
      if (pushResult.error || pushResult.data?.error) {
        const reason = pushResult.data?.error || pushResult.error?.message || "Push-Versand fehlgeschlagen.";
        status("Alarm wurde gespeichert, aber Push konnte nicht vollständig versendet werden: " + reason, true);
      } else {
        status("Alarm ausgelöst. " + recipientIds.length + " Personen wurden adressiert; " +
          Number(pushResult.data?.sent || 0) + " Geräte haben den Push-Versand angenommen.");
      }
      $("pagerCreateForm").reset();
      updateTargetFields();
      await load();
    } catch (error) {
      console.error("JUVIS-Pager:", error);
      status("Alarm konnte nicht ausgelöst werden: " + (error.message || String(error)), true);
    } finally {
      button.disabled = false;
    }
  }

  function renderAlarms(alarms) {
    const list = $("pagerAlarmList");
    if (!list) return;
    if (!alarms.length) {
      list.innerHTML = '<p class="muted">Derzeit liegen keine Pager-Alarmierungen vor.</p>';
      return;
    }

    list.innerHTML = alarms.map(alarm => {
      const recipients = alarm.pager_alarm_recipients || [];
      const own = recipients.find(item => item.user_id === currentUser?.id);
      const isCreator = alarm.created_by === currentUser?.id;
      const yes = recipients.filter(item => item.response === "yes").length;
      const no = recipients.filter(item => item.response === "no").length;
      const pending = recipients.length - yes - no;
      const priorityClass = alarm.priority === "critical" ? "critical" : alarm.priority === "high" ? "high" : "normal";
      const names = isCreator ? '<div class="pager-recipient-list">' + recipients.map(item => {
        const profile = directory.find(entry => entry.id === item.user_id) || {};
        return '<div class="pager-recipient"><span>' + escapeHtml(profile.display_name || "Benutzer") +
          '</span><strong class="pager-response-' + (item.response || "pending") + '">' +
          escapeHtml(responseLabel(item.response)) + '</strong></div>';
      }).join("") + '</div>' : '';
      const responseControls = own && alarm.status === "active" ? '<div class="pager-response-actions">' +
        '<button type="button" class="pager-yes" data-pager-response="yes" data-alarm-id="' + escapeHtml(alarm.id) + '">JA · Ich bin dabei</button>' +
        '<button type="button" class="pager-no secondary" data-pager-response="no" data-alarm-id="' + escapeHtml(alarm.id) + '">NEIN · Ich bin verhindert</button>' +
        '</div><p class="muted tiny">' + (own.response ? "Deine Rückmeldung: " + escapeHtml(responseLabel(own.response)) : "Bitte gib eine Rückmeldung.") + '</p>' : '';
      const closeButton = isCreator && alarm.status === "active" ? '<button type="button" class="secondary" data-pager-close="' + escapeHtml(alarm.id) + '">Alarm abschließen</button>' : '';
      return '<article class="pager-alarm-card ' + priorityClass + '">' +
        '<div class="pager-alarm-head"><span class="pager-priority ' + priorityClass + '">' + escapeHtml(priorityLabel(alarm.priority)) + '</span>' +
        '<span class="pager-alarm-state">' + (alarm.status === "active" ? "Aktiv" : "Abgeschlossen") + '</span></div>' +
        '<h3>' + escapeHtml(alarm.title) + '</h3><p>' + escapeHtml(alarm.message) + '</p>' +
        '<div class="pager-alarm-meta">Ausgelöst: ' + escapeHtml(formatDate(alarm.created_at)) + '</div>' +
        (isCreator ? '<div class="pager-response-summary"><span><strong>' + yes + '</strong> Ja</span><span><strong>' + no + '</strong> Nein</span><span><strong>' + pending + '</strong> Offen</span></div>' + names : responseControls) +
        closeButton + '</article>';
    }).join("");
  }

  async function load() {
    if (!sb || !currentUser || loading) return;
    loading = true;
    const list = $("pagerAlarmList");
    if (list && !list.children.length) list.innerHTML = '<p class="muted">Pager wird geladen …</p>';
    try {
      const { data, error } = await sb.from("pager_alarms")
        .select("id,title,message,priority,status,created_by,created_at,closed_at,remind_after_minutes,pager_alarm_recipients(user_id,response,response_at)")
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) throw error;
      renderAlarms(data || []);
    } catch (error) {
      console.error("Pager laden:", error);
      if (list) list.innerHTML = '<p class="dangertext">Pager konnte nicht geladen werden: ' + escapeHtml(error.message || String(error)) + '</p>';
    } finally {
      loading = false;
    }
  }

  async function respond(alarmId, response) {
    try {
      const { error } = await sb.rpc("juvis_respond_pager_alarm", {
        p_alarm_id: alarmId,
        p_response: response
      });
      if (error) throw error;
      status(response === "yes" ? "Rückmeldung „Ja“ wurde gespeichert." : "Rückmeldung „Nein“ wurde gespeichert.");
      await load();
    } catch (error) {
      status("Rückmeldung konnte nicht gespeichert werden: " + (error.message || String(error)), true);
    }
  }

  async function closeAlarm(alarmId) {
    if (!await window.JF_DIALOG.confirm("Diesen Pager-Alarm wirklich abschließen?")) return;
    try {
      const { error } = await sb.rpc("juvis_close_pager_alarm", { p_alarm_id: alarmId });
      if (error) throw error;
      status("Alarm wurde abgeschlossen.");
      await load();
    } catch (error) {
      status("Alarm konnte nicht abgeschlossen werden: " + (error.message || String(error)), true);
    }
  }

  async function respondFromNotification(alarmId, response) {
    if (!alarmId || !["yes", "no"].includes(response) || !sb) return;
    await respond(alarmId, response);
    const url = new URL(window.location.href);
    url.searchParams.delete("pager_alarm");
    url.searchParams.delete("pager_action");
    url.searchParams.set("page", "pager");
    history.replaceState({}, "", url);
  }

  function init(options = {}) {
    sb = options.getSupabase?.() || sb;
    currentUser = options.getUser?.() || currentUser;
    currentRole = options.getRole || currentRole;
    canCreate = options.canCreate || canCreate;
    escapeHtml = options.escapeHtml || escapeHtml;

    $("pagerCreatePanel")?.classList.toggle("hidden", !canCreate());
    $("pagerNav")?.classList.toggle("hidden", !canCreate() && !["member","sonstige_funktion","erziehungsberechtigte","betreuer","jugendsprecher","stv_jugendsprecher"].includes(currentRole()));
    $("pagerCreateForm")?.addEventListener("submit", sendAlarm);
    $("pagerTargetType")?.addEventListener("change", updateTargetFields);
    $("pagerRefresh")?.addEventListener("click", load);
    $("pagerAlarmList")?.addEventListener("click", event => {
      const responseButton = event.target.closest("[data-pager-response]");
      if (responseButton) return respond(responseButton.dataset.alarmId, responseButton.dataset.pagerResponse);
      const closeButton = event.target.closest("[data-pager-close]");
      if (closeButton) return closeAlarm(closeButton.dataset.pagerClose);
    });
    if (canCreate()) loadDirectory().catch(error => status("Empfängerliste konnte nicht geladen werden: " + error.message, true));
    if (realtimeChannel) sb.removeChannel(realtimeChannel);
    realtimeChannel = sb.channel("juvis-pager-live-" + currentUser.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "pager_alarms" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "pager_alarm_recipients" }, () => load())
      .subscribe();
    updateTargetFields();
  }

  window.JUVIS_PAGER_UI = { init, load, respondFromNotification };
})();