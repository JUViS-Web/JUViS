(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  let canSend = () => false;
  let canSendBroad = () => false;
  let canSendMembers = () => false;
  let escapeHtml = value => String(value ?? "");

  function setStatus(message, isError = false) {
    const output = $("pushSendStatus");
    if (!output) return;
    output.textContent = message;
    output.classList.toggle("dangertext", isError);
  }

  async function loadUsers() {
    const list = $("pushUserList");
    if (!list || !canSend()) return;
    list.innerHTML = '<p class="muted">Benutzerliste wird geladen …</p>';
    try {
      const { data, error } = await getSupabase().rpc("juvis_admin_list_users");
      if (error) throw error;
      const users = Array.isArray(data) ? data : [];
      if (!users.length) {
        list.innerHTML = '<p class="muted">Keine Benutzer gefunden.</p>';
        return;
      }
      list.innerHTML = users.map(account => {
        const id = account.user_id || account.id;
        const email = account.email || "Benutzer ohne E-Mail";
        const role = account.user_role || account.role || "member";
        if (!id) return "";
        return '<label class="push-user-option"><input type="checkbox" name="pushUser" value="' +
          escapeHtml(id) + '"><span><b>' + escapeHtml(email) +
          '</b><small class="muted"> · ' + escapeHtml(role) + '</small></span></label>';
      }).join("");
    } catch (error) {
      list.innerHTML = '<p class="dangertext">Benutzerliste konnte nicht geladen werden: ' +
        escapeHtml(error.message || String(error)) + '</p>';
    }
  }

  function updateTargetFields() {
    const select = $("pushTargetType");
    if (!select) return;
    const broad = canSendBroad();
    [...select.options].forEach(option => {
      option.hidden = !broad && option.value !== "roles";
    });
    if (!broad) select.value = "roles";
    const type = select.value;
    $("pushRoleTargets")?.classList.toggle("hidden", type !== "roles");
    $("pushUserTargets")?.classList.toggle("hidden", type !== "users");
    document.querySelectorAll('input[name="pushRole"]').forEach(input => {
      const label = input.closest("label");
      const memberGroupRole = input.value === "member" || input.value === "sonstige_funktion";
      if (label) label.hidden = !broad && !memberGroupRole;
      input.checked = !broad && memberGroupRole;
    });
    if (type === "users" && broad) loadUsers();
    window.JUVIS_MESSAGE_FORMS_UI?.syncPushAudience();
  }

  async function send() {
    if (!canSend()) {
      setStatus("Du bist nicht berechtigt, Push-Mitteilungen zu versenden.", true);
      return;
    }
    const button = $("sendPushNotification");
    const title = $("pushSendTitle").value.trim();
    const body = $("pushSendBody").value.trim();
    const type = $("pushTargetType").value;
    if (!title || !body) {
      setStatus("Bitte Titel und Nachricht eingeben.", true);
      return;
    }

    let target;
    let messageTargetRoles = null;
    if (type === "all") {
      if (!canSendBroad()) {
        setStatus("Du darfst nur an Mitglieder senden.", true);
        return;
      }
      target = { type: "all" };
      messageTargetRoles = ["admin","leader","jf_wart","jf_stellvertreter","betreuer","jugendsprecher","stv_jugendsprecher","member","sonstige_funktion","erziehungsberechtigte"];
    } else if (type === "roles") {
      const roles = [...document.querySelectorAll('input[name="pushRole"]:checked')].map(input => input.value);
      if (!canSendBroad() && (!roles.length || roles.some(role => !["member","sonstige_funktion"].includes(role)))) {
        setStatus("Du darfst ausschließlich die Rolle Mitglied auswählen.", true);
        return;
      }
      if (!roles.length) {
        setStatus("Bitte mindestens eine Empfängerrolle auswählen.", true);
        return;
      }
      target = { type: "roles", roles };
      messageTargetRoles = roles.slice();
    } else {
      if (!canSendBroad()) {
        setStatus("Du darfst keine einzelnen Benutzer auswählen.", true);
        return;
      }
      const userIds = [...document.querySelectorAll('input[name="pushUser"]:checked')].map(input => input.value);
      if (!userIds.length) {
        setStatus("Bitte mindestens einen Benutzer auswählen.", true);
        return;
      }
      target = { type: "users", userIds };
      messageTargetRoles = ["__users__"];
    }

    let formDraft;
    try {
      formDraft = window.JUVIS_MESSAGE_FORMS_UI?.readPushDraft(messageTargetRoles) || null;
    } catch (draftError) {
      setStatus(draftError.message, true);
      return;
    }

    button.disabled = true;
    setStatus("Mitteilung wird versendet …");
    try {
      if (formDraft) {
        const { data: savedMessage, error: messageError } = await getSupabase().from("messages").insert({
          sender_id: getUser()?.id,
          title,
          body,
          target_roles: messageTargetRoles
        }).select("id").single();
        if (messageError) throw messageError;
        await window.JUVIS_MESSAGE_FORMS_UI.save(savedMessage.id, formDraft);
      }
      const { data, error } = await getSupabase().functions.invoke("juvis-send-push", {
        body: {
          title,
          body,
          target,
          category: "general_message",
          url: "./?page=messages"
        }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const sent = Number(data?.sent || 0);
      const failed = Number(data?.failed || 0);
      const removed = Number(data?.removed || 0);
      setStatus("Versand abgeschlossen: " + sent + " Gerät(e) erfolgreich erreicht, " +
        failed + " fehlgeschlagen" + (removed ? ", " + removed + " ungültige Abonnements entfernt." : ".") +
        (formDraft ? " Das digitale Formular wurde zusätzlich im Mitteilungsbereich veröffentlicht." : ""));
      if (formDraft) window.JUVIS_MESSAGE_FORMS_UI?.resetPush();
    } catch (error) {
      console.error("JUVIS Push-Versand:", error);
      setStatus("Versand fehlgeschlagen: " + (error.message || String(error)), true);
    } finally {
      button.disabled = false;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    canSend = options.canSend || canSend;
    canSendBroad = options.canSendBroad || canSendBroad;
    canSendMembers = options.canSendMembers || canSendMembers;
    escapeHtml = options.escapeHtml || escapeHtml;
    const nav = $("pushAdminNav");
    if (nav) nav.classList.toggle("hidden", !canSend());
    $("pushTargetType")?.addEventListener("change", updateTargetFields);
    $("sendPushNotification")?.addEventListener("click", send);
    updateTargetFields();
  }

  window.JUVIS_PUSH_ADMIN_UI = { init, loadUsers };
})();
