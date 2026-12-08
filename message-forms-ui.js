(() => {
  const $ = id => document.getElementById(id);
  let db = () => null;
  let user = () => null;
  let role = () => "member";
  let canManage = () => false;
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  function addField(type) {
    const host = $("messageFormFields");
    if (!host) return;
    const row = document.createElement("div");
    row.className = "message-form-field";
    row.innerHTML =
      '<div class="message-form-field-top">' +
        '<select data-field-type aria-label="Feldtyp">' +
          '<option value="text">Einzeiliges Textfeld</option>' +
          '<option value="textarea">Mehrzeiliges Textfeld</option>' +
          '<option value="date">Datum</option>' +
          '<option value="select">Einfachauswahl</option>' +
          '<option value="multiselect">Mehrfachauswahl</option>' +
          '<option value="yesno">Ja / Nein</option>' +
          '<option value="checkbox">Bestätigung</option>' +
        '</select>' +
        '<button type="button" class="secondary message-form-remove">Entfernen</button>' +
      '</div>' +
      '<label>Frage / Feldbezeichnung</label>' +
      '<input type="text" data-field-label maxlength="120" placeholder="z. B. Name des Mitglieds" required>' +
      '<label class="message-form-required"><input type="checkbox" data-field-required> Pflichtfeld</label>' +
      '<div data-field-options-wrap hidden><label>Auswahlmöglichkeiten (eine pro Zeile)</label>' +
      '<textarea data-field-options rows="3" placeholder="Ja&#10;Nein"></textarea></div>';
    const typeSelect = row.querySelector("[data-field-type]");
    const optionsWrap = row.querySelector("[data-field-options-wrap]");
    typeSelect.value = type || "text";
    typeSelect.addEventListener("change", () => {
      optionsWrap.hidden = !["select", "multiselect"].includes(typeSelect.value);
    });
    row.querySelector(".message-form-remove").addEventListener("click", () => row.remove());
    optionsWrap.hidden = !["select", "multiselect"].includes(typeSelect.value);
    host.appendChild(row);
  }

  function syncAudience() {
    const target = $("messageTarget") ? $("messageTarget").value : "members";
    const audience = $("messageFormAudience");
    if (!audience) return;
    const allowed = target === "members" ? ["members"]
      : target === "guardians" ? ["guardians"]
      : ["both", "members", "guardians"];
    Array.from(audience.options).forEach(option => {
      option.hidden = !allowed.includes(option.value);
    });
    if (!allowed.includes(audience.value)) audience.value = allowed[0];
  }

  function toggleBuilder() {
    const enabled = $("messageFormAttach") && $("messageFormAttach").checked;
    if ($("messageFormOptions")) $("messageFormOptions").hidden = !enabled;
    if (enabled && $("messageFormFields") && !$("messageFormFields").children.length) addField("text");
    syncAudience();
  }

  function readDraft(target) {
    if (!$("messageFormAttach") || !$("messageFormAttach").checked) return null;
    const rows = Array.from(document.querySelectorAll("#messageFormFields .message-form-field"));
    if (!rows.length) throw new Error("Bitte mindestens ein Formularfeld hinzufügen.");
    if (rows.length > 30) throw new Error("Ein Formular darf höchstens 30 Felder enthalten.");
    const fields = rows.map((row, index) => {
      const type = row.querySelector("[data-field-type]").value;
      const label = row.querySelector("[data-field-label]").value.trim();
      const required = row.querySelector("[data-field-required]").checked;
      const options = ["select", "multiselect"].includes(type)
        ? row.querySelector("[data-field-options]").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
        : [];
      if (!label) throw new Error("Bitte alle Formularfelder beschriften.");
      if (["select", "multiselect"].includes(type) && options.length < 2) {
        throw new Error("Für Auswahlfelder werden mindestens zwei Auswahlmöglichkeiten benötigt.");
      }
      return { key: "field_" + (index + 1), type, label, required, options };
    });
    const audience = $("messageFormAudience").value;
    const responders = audience === "members" ? ["member"]
      : audience === "guardians" ? ["erziehungsberechtigte"]
      : ["member", "erziehungsberechtigte"];
    const recipients = target === "members" ? ["member", "sonstige_funktion"]
      : target === "guardians" ? ["erziehungsberechtigte"]
      : target === "both" ? ["member", "sonstige_funktion", "erziehungsberechtigte"]
      : ["admin","leader","jf_wart","jf_stellvertreter","betreuer","jugendsprecher","stv_jugendsprecher","member","sonstige_funktion","erziehungsberechtigte"];
    if (!responders.every(x => recipients.includes(x))) {
      throw new Error("Die Antwortberechtigung muss zur Empfängergruppe der Mitteilung passen.");
    }
    const rawDeadline = $("messageFormDeadline").value;
    return {
      fields: fields,
      allowed_responders: responders,
      deadline: rawDeadline ? new Date(rawDeadline).toISOString() : null
    };
  }

  function reset() {
    if ($("messageFormAttach")) $("messageFormAttach").checked = false;
    if ($("messageFormAudience")) $("messageFormAudience").value = "both";
    if ($("messageFormDeadline")) $("messageFormDeadline").value = "";
    syncAudience();
    if ($("messageFormFields")) $("messageFormFields").replaceChildren();
    toggleBuilder();
  }

  function addPushField() {
    const host = $("pushMessageFormFields");
    if (!host) return;
    const row = document.createElement("div");
    row.className = "message-form-field";
    row.innerHTML =
      '<div class="message-form-field-top">' +
        '<select data-field-type aria-label="Feldtyp">' +
          '<option value="text">Einzeiliges Textfeld</option><option value="textarea">Mehrzeiliges Textfeld</option>' +
          '<option value="date">Datum</option><option value="select">Einfachauswahl</option>' +
          '<option value="multiselect">Mehrfachauswahl</option><option value="yesno">Ja / Nein</option>' +
          '<option value="checkbox">Bestätigung</option>' +
        '</select><button type="button" class="secondary message-form-remove">Entfernen</button></div>' +
      '<label>Frage / Feldbezeichnung</label><input type="text" data-field-label maxlength="120" placeholder="z. B. Name des Mitglieds" required>' +
      '<label class="message-form-required"><input type="checkbox" data-field-required> Pflichtfeld</label>' +
      '<div data-field-options-wrap hidden><label>Auswahlmöglichkeiten (eine pro Zeile)</label><textarea data-field-options rows="3"></textarea></div>';
    const typeSelect = row.querySelector("[data-field-type]");
    const optionsWrap = row.querySelector("[data-field-options-wrap]");
    typeSelect.addEventListener("change", () => {
      optionsWrap.hidden = !["select", "multiselect"].includes(typeSelect.value);
    });
    row.querySelector(".message-form-remove").addEventListener("click", () => row.remove());
    host.appendChild(row);
  }

  function syncPushAudience() {
    const type = $("pushTargetType") ? $("pushTargetType").value : "roles";
    const attach = $("pushFormAttach");
    const options = $("pushFormOptions");
    if (type === "users") {
      if (attach) { attach.checked = false; attach.disabled = true; }
      if (options) options.hidden = true;
      if ($("pushFormIndividualHint")) $("pushFormIndividualHint").classList.remove("hidden");
      return;
    }
    if ($("pushFormIndividualHint")) $("pushFormIndividualHint").classList.add("hidden");
    if (attach) attach.disabled = false;
    const selected = type === "all"
      ? ["member", "erziehungsberechtigte"]
      : Array.from(document.querySelectorAll('input[name="pushRole"]:checked')).map(x => x.value);
    const allowed = [];
    if (selected.includes("member")) allowed.push("members");
    if (selected.includes("erziehungsberechtigte")) allowed.push("guardians");
    const audience = $("pushFormAudience");
    if (audience) {
      Array.from(audience.options).forEach(option => {
        option.hidden = !allowed.includes(option.value) && !(option.value === "both" && allowed.length === 2);
      });
      if (allowed.length === 2) {
        if (!["both", "members", "guardians"].includes(audience.value)) audience.value = "both";
      } else if (allowed.length === 1) {
        audience.value = allowed[0];
      }
    }
    if (options) options.hidden = !(attach && attach.checked);
    if (attach && attach.checked && $("pushMessageFormFields") && !$("pushMessageFormFields").children.length) addPushField();
  }

  function readPushDraft(targetRoles) {
    if (!$("pushFormAttach") || !$("pushFormAttach").checked) return null;
    if (!targetRoles || targetRoles.includes("__users__")) {
      throw new Error("Digitale Formulare können nicht an einzelne Benutzer versendet werden. Bitte wähle Rollen aus.");
    }
    const rows = Array.from(document.querySelectorAll("#pushMessageFormFields .message-form-field"));
    if (!rows.length) throw new Error("Bitte mindestens ein Formularfeld hinzufügen.");
    if (rows.length > 30) throw new Error("Ein Formular darf höchstens 30 Felder enthalten.");
    const fields = rows.map((row, index) => {
      const type = row.querySelector("[data-field-type]").value;
      const label = row.querySelector("[data-field-label]").value.trim();
      const required = row.querySelector("[data-field-required]").checked;
      const options = ["select", "multiselect"].includes(type)
        ? row.querySelector("[data-field-options]").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
        : [];
      if (!label) throw new Error("Bitte alle Formularfelder beschriften.");
      if (["select", "multiselect"].includes(type) && options.length < 2) {
        throw new Error("Für Auswahlfelder werden mindestens zwei Auswahlmöglichkeiten benötigt.");
      }
      return { key: "field_" + (index + 1), type, label, required, options };
    });
    const audience = $("pushFormAudience").value;
    const responders = audience === "members" ? ["member"]
      : audience === "guardians" ? ["erziehungsberechtigte"]
      : ["member", "erziehungsberechtigte"];
    if (!responders.every(roleName => targetRoles.includes(roleName))) {
      throw new Error("Die Antwortberechtigung muss zu den ausgewählten Push-Empfängern passen.");
    }
    const rawDeadline = $("pushFormDeadline").value;
    return { fields, allowed_responders: responders, deadline: rawDeadline ? new Date(rawDeadline).toISOString() : null };
  }

  function resetPush() {
    if ($("pushFormAttach")) $("pushFormAttach").checked = false;
    if ($("pushFormAudience")) $("pushFormAudience").value = "both";
    if ($("pushFormDeadline")) $("pushFormDeadline").value = "";
    if ($("pushMessageFormFields")) $("pushMessageFormFields").replaceChildren();
    syncPushAudience();
  }

  async function save(messageId, draft) {
    if (!draft) return;
    const result = await db().from("message_forms").insert({
      message_id: messageId,
      fields: draft.fields,
      allowed_responders: draft.allowed_responders,
      deadline: draft.deadline,
      created_by: user().id
    });
    if (result.error) throw new Error("Mitteilung wurde versendet, das Formular konnte aber nicht gespeichert werden: " + result.error.message);
  }

  async function getMembers() {
    const currentRole = role();
    const currentUser = user();
    if (!currentUser || !["member", "erziehungsberechtigte"].includes(currentRole)) {
      if (!canManage()) return [];
      const staffResult = await db().from("members").select("id,first_name,last_name").order("last_name");
      if (staffResult.error) throw staffResult.error;
      return staffResult.data || [];
    }
    let ids = [];
    if (currentRole === "erziehungsberechtigte") {
      const links = await db().from("guardian_member_links").select("member_id").eq("guardian_user_id", currentUser.id);
      if (links.error) throw links.error;
      ids = (links.data || []).map(x => x.member_id);
    } else {
      const own = await db().from("members").select("id").eq("auth_user_id", currentUser.id).is("leave_date", null);
      if (own.error) throw own.error;
      ids = (own.data || []).map(x => x.id);
    }
    if (!ids.length) return [];
    const result = await db().from("members").select("id,first_name,last_name")
      .in("id", ids).is("leave_date", null).order("last_name");
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function load(messages) {
    const ids = (messages || []).map(x => x.id);
    if (!ids.length) return { forms: [], responses: [], members: [] };
    const formResult = await db().from("message_forms")
      .select("id,message_id,fields,allowed_responders,deadline,created_by").in("message_id", ids);
    if (formResult.error) throw formResult.error;
    const forms = formResult.data || [];
    let responses = [];
    if (forms.length) {
      const responseResult = await db().from("message_form_responses")
        .select("id,form_id,member_id,submitted_by,answers,submitted_at")
        .in("form_id", forms.map(x => x.id));
      if (responseResult.error) throw responseResult.error;
      responses = responseResult.data || [];
    }
    let members = [];
    if (forms.length) members = await getMembers();
    return { forms, responses, members };
  }

  function renderField(field) {
    const key = esc(field.key);
    const label = esc(field.label);
    const required = field.required ? "required" : "";
    if (field.type === "textarea") return '<label class="message-form-question">' + label + (field.required ? " *" : "") + '<textarea name="' + key + '" rows="3" ' + required + '></textarea></label>';
    if (field.type === "date") return '<label class="message-form-question">' + label + (field.required ? " *" : "") + '<input type="date" name="' + key + '" ' + required + '></label>';
    if (field.type === "select" || field.type === "yesno") {
      const opts = field.type === "yesno" ? ["Ja", "Nein"] : (field.options || []);
      return '<label class="message-form-question">' + label + (field.required ? " *" : "") +
        '<select name="' + key + '" ' + required + '><option value="">Bitte auswählen</option>' +
        opts.map(x => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join("") + '</select></label>';
    }
    if (field.type === "multiselect") {
      return '<fieldset class="message-form-question"><legend>' + label + (field.required ? " *" : "") + '</legend>' +
        (field.options || []).map(x => '<label class="message-form-choice"><input type="checkbox" name="' + key + '" value="' + esc(x) + '"> ' + esc(x) + '</label>').join("") +
        '</fieldset>';
    }
    if (field.type === "checkbox") return '<label class="message-form-question message-form-confirm"><input type="checkbox" name="' + key + '" value="true" ' + required + '> ' + label + (field.required ? " *" : "") + '</label>';
    return '<label class="message-form-question">' + label + (field.required ? " *" : "") + '<input type="text" name="' + key + '" maxlength="1000" ' + required + '></label>';
  }

  function renderAnswers(form, response) {
    return form.fields.map(field => {
      const value = response.answers ? response.answers[field.key] : "";
      const display = Array.isArray(value) ? value.join(", ") : String(value == null ? "" : value);
      return '<div class="message-form-answer"><b>' + esc(field.label) + '</b><span>' + esc(display || "–") + '</span></div>';
    }).join("");
  }

  function render(message, state) {
    const form = state.forms.find(x => x.message_id === message.id);
    if (!form) return "";
    const rows = state.responses.filter(x => x.form_id === form.id);
    const deadline = form.deadline ? '<p class="muted tiny">Abgabefrist: ' + esc(new Date(form.deadline).toLocaleString("de-DE")) + '</p>' : "";
    if (canManage()) {
      const results = rows.map(response => {
        const member = state.members.find(x => x.id === response.member_id);
        const name = member ? member.first_name + " " + member.last_name : "Mitglied";
        return '<article class="message-form-response"><div class="row row-space-between"><b>' + esc(name) + '</b><small>' +
          esc(new Date(response.submitted_at).toLocaleString("de-DE")) + '</small></div>' + renderAnswers(form, response) + '</article>';
      }).join("");
      return '<section class="message-form-card"><div class="message-form-card-heading"><b>Digitales Formular</b><span class="status-pill success">' +
        rows.length + ' Rückmeldung(en)</span></div>' + deadline + '<div class="message-form-results">' +
        (results || '<p class="muted tiny">Noch keine Rückmeldungen eingegangen.</p>') + '</div></section>';
    }
    const currentRole = role();
    if (!["member", "erziehungsberechtigte"].includes(currentRole)) {
      return '<section class="message-form-card"><b>Digitales Formular</b><p class="muted tiny">Dieses Formular ist für Mitglieder oder Erziehungsberechtigte vorgesehen.</p>' + deadline + '</section>';
    }
    if (!state.members.length) return '<section class="message-form-card"><b>Digitales Formular</b><p class="muted tiny">Deinem Konto ist kein aktives Mitglied zugeordnet.</p></section>';
    const canRespond = (form.allowed_responders || []).includes(currentRole) && (message.target_roles || []).includes(currentRole);
    const expired = form.deadline && new Date(form.deadline).getTime() < Date.now();
    const cards = state.members.map(member => {
      const response = rows.find(x => x.member_id === member.id);
      const name = member.first_name + " " + member.last_name;
      if (response) return '<article class="message-form-member"><div class="row row-space-between"><b>' + esc(name) +
        '</b><span class="status-pill success">Eingereicht</span></div><small class="muted">Eingereicht am ' +
        esc(new Date(response.submitted_at).toLocaleString("de-DE")) + '</small></article>';
      if (!canRespond || expired) return '<article class="message-form-member"><b>' + esc(name) +
        '</b><p class="muted tiny">' + (expired ? "Die Abgabefrist ist abgelaufen." : "Du bist nicht zur Beantwortung berechtigt.") + '</p></article>';
      return '<article class="message-form-member"><div class="row row-space-between"><b>' + esc(name) +
        '</b><span class="status-pill">Ausstehend</span></div><form class="message-form-response-form" data-form-id="' +
        esc(form.id) + '" data-member-id="' + esc(member.id) + '"><div class="message-form-questions">' +
        form.fields.map(renderField).join("") + '</div><button type="submit">Formular absenden</button><p class="muted tiny" data-form-status aria-live="polite"></p></form></article>';
    }).join("");
    return '<section class="message-form-card"><div class="message-form-card-heading"><b>Digitales Formular</b><span class="status-pill">' +
      rows.length + '/' + state.members.length + ' eingereicht</span></div>' + deadline + cards + '</section>';
  }

  function bind(host) {
    host.querySelectorAll(".message-form-response-form").forEach(form => {
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        const status = form.querySelector("[data-form-status]");
        const answers = {};
        let invalid = false;
        form.querySelectorAll("[data-form-field]").forEach(() => {});
        const controls = Array.from(form.querySelectorAll(".message-form-question"));
        controls.forEach((question, index) => {
          const labelNode = question.querySelector("label") || question.querySelector("legend");
          const input = question.querySelector("input,textarea,select");
          if (!input) return;
          const name = input.name;
          let value;
          if (input.type === "checkbox") {
            const all = Array.from(question.querySelectorAll('input[type="checkbox"]'));
            value = all.length > 1 ? all.filter(x => x.checked).map(x => x.value) : input.checked;
          } else value = input.value.trim();
          if (input.required && (value === "" || value === false || (Array.isArray(value) && !value.length))) {
            invalid = true;
            input.focus();
          }
          if (question.querySelector("legend") && question.querySelector("legend").textContent.includes("*") &&
              Array.isArray(value) && value.length === 0) {
            invalid = true;
            input.focus();
          }
          answers[name] = value;
        });
        if (invalid) {
          status.textContent = "Bitte alle Pflichtfelder ausfüllen.";
          return;
        }
        button.disabled = true;
        status.textContent = "Wird übermittelt …";
        try {
          const result = await db().from("message_form_responses").insert({
            form_id: form.dataset.formId,
            member_id: form.dataset.memberId,
            submitted_by: user().id,
            answers: answers
          });
          if (result.error) throw result.error;
          const inbox = $("messageInbox");
          if (inbox) inbox.innerHTML = '<p class="muted">Rückmeldung gespeichert. Mitteilungen werden aktualisiert …</p>';
          await window.JUVIS_MESSAGES_UI.load();
        } catch (error) {
          status.textContent = "Übermittlung fehlgeschlagen: " + error.message;
          button.disabled = false;
        }
      });
    });
  }

  function init(options) {
    db = options.getSupabase || db;
    user = options.getUser || user;
    role = options.getRole || role;
    canManage = options.canManage || canManage;
    $("messageFormAttach")?.addEventListener("change", toggleBuilder);
    $("addMessageFormField")?.addEventListener("click", () => addField("text"));
    $("messageTarget")?.addEventListener("change", syncAudience);
    $("pushFormAttach")?.addEventListener("change", syncPushAudience);
    $("addPushMessageFormField")?.addEventListener("click", addPushField);
    $("pushTargetType")?.addEventListener("change", syncPushAudience);
    document.querySelectorAll('input[name="pushRole"]').forEach(input => input.addEventListener("change", syncPushAudience));
    toggleBuilder();
    syncPushAudience();
  }

  window.JUVIS_MESSAGE_FORMS_UI = { init, readDraft, readPushDraft, save, load, render, bind, reset, resetPush, syncPushAudience };
})();