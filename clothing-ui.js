(() => {
  const $ = id => document.getElementById(id);

  let getMembers = () => [];
  let getClothing = () => [];
  let getSupabase = () => null;
  let getUserId = () => null;
  let canManage = () => false;
  let escapeHtml = value => String(value ?? "");
  let formObject = () => ({});
  let makeRemoveButton = () => "";
  let showMessage = () => {};
  let reload = async () => {};

  function updateMemberSelect() {
    const select = $("clothingMember");
    if (!select) return;
    const selected = select.value;
    select.innerHTML =
      '<option value="">Mitglied auswählen …</option>' +
      getMembers().map(member => `
        <option value="${escapeHtml(member.id)}">
          ${escapeHtml(member.first_name)} ${escapeHtml(member.last_name)}
        </option>
      `).join("");
    select.value = selected;
  }

  function bindMemberLockerAutofill() {
    const select = $("clothingMember");
    if (!select) return;
    select.onchange = () => {
      const member = getMembers().find(
        item => String(item.id) === select.value
      );
      const locker = $("clothingForm")?.elements.locker_number;
      if (member && locker) locker.value = member.locker_number || "";
    };
  }

  function renderList() {
    const target = $("clothingList");
    if (!target) return;
    target.innerHTML = getClothing().map(item => {
      const member = getMembers().find(
        entry => entry.id === item.member_id
      );
      const qr = item.qr_code
        ? `<div class="qr">
             <img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(item.qr_code)}"
               alt="QR-Code für ${escapeHtml(item.item)}" width="160" height="160">
             <br><small>QR-Code: ${escapeHtml(item.qr_code)}</small>
           </div>`
        : "";
      return `
        <div class="entry" id="clothing-${escapeHtml(item.id)}">
          <div class="icon">♧</div>
          <div class="grow">
            <b>${escapeHtml(item.item)}</b>
            <small>
              ${member ? escapeHtml(member.first_name + " " + member.last_name) : "Nicht zugeordnet"}
              · Größe ${escapeHtml(item.size || "–")}
              · Spind ${escapeHtml(item.locker_number || "–")}
              · Code ${escapeHtml(item.qr_code || "–")}
            </small>
            ${qr}
          </div>
          <div class="clothing-actions">
            <button type="button" class="secondary" data-edit-clothing="${escapeHtml(item.id)}">Bearbeiten</button>
            ${makeRemoveButton("clothing", item.id)}
          </div>
        </div>
      `;
    }).join("") || '<p class="muted">Keine Bekleidung vorhanden.</p>';
    bindEditButtons();
  }

  function bindEditButtons() {
    document.querySelectorAll("[data-edit-clothing]").forEach(button => {
      button.onclick = () => {
        const item = getClothing().find(
          entry => String(entry.id) === button.dataset.editClothing
        );
        if (!item) {
          showMessage("Bekleidungseintrag konnte nicht gefunden werden.");
          return;
        }
        window.editingClothingId = item.id;
        $("cancelClothingEdit").hidden = false;
        const form = $("clothingForm");
        form.elements.member_id.value = item.member_id || "";
        form.querySelector('[name="item"]').value = item.item || "";
        if (window.updateClothingSizes) window.updateClothingSizes(item.size || "");
        form.elements.locker_number.value = item.locker_number || "";
        form.scrollIntoView({ behavior: "smooth", block: "start" });
        showMessage("Bekleidung geladen. Änderungen sind noch nicht gespeichert.");
      };
    });
  }

  function bindForm() {
    const cancel = $("cancelClothingEdit");
    const form = $("clothingForm");
    if (cancel) cancel.onclick = () => {
      window.editingClothingId = null;
      form.reset();
      cancel.hidden = true;
      showMessage("Bearbeitung abgebrochen. Du kannst einen neuen Eintrag erstellen.");
    };

    if (form) form.onsubmit = async event => {
      event.preventDefault();
      const data = formObject(form);
      const editingId = window.editingClothingId;
      const clothingData = {
        member_id: data.member_id || null,
        item: form.elements.namedItem("item").value.trim(),
        size: data.size || null,
        locker_number: data.locker_number || null
      };
      try {
        if (!canManage()) {
          showMessage("Du hast keine Berechtigung, Bekleidung zu speichern.");
          return;
        }
        const supabase = getSupabase();
        if (editingId) {
          const { error } = await supabase.from("clothing")
            .update(clothingData).eq("id", editingId);
          if (error) throw error;
          window.editingClothingId = null;
          showMessage("Bekleidungseintrag erfolgreich aktualisiert.");
        } else {
          const code = "JUV-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
          const { error } = await supabase.from("clothing").insert({
            ...clothingData,
            qr_code: code,
            created_by: getUserId()
          });
          if (error) throw error;
          showMessage("Bekleidungseintrag erfolgreich angelegt.");
        }
        form.reset();
        cancel.hidden = true;
        await reload();
      } catch (error) {
        showMessage("Speichern fehlgeschlagen: " + error.message);
      }
    };
  }

  async function createStandardClothingForAllMembers() {
    if (!canManage()) {
      showMessage("Du hast keine Berechtigung, Standardbekleidung anzulegen.");
      return;
    }

    const members = getMembers().filter(member => !member.leave_date);
    if (!members.length) {
      showMessage("Es sind keine aktiven Mitglieder vorhanden.");
      return;
    }

    const standardItems = [
      "JF-Helm",
      "JF-Handschuhe",
      "JF-Winterjacke",
      "JF-Jacke",
      "JF-Hose",
      "JF-Sicherheitsstiefel"
    ];

    const existing = new Set(
      getClothing()
        .filter(item => item.member_id)
        .map(item => String(item.member_id) + "::" + String(item.item).toLowerCase())
    );

    const rows = [];
    members.forEach(member => {
      standardItems.forEach(item => {
        const key = String(member.id) + "::" + item.toLowerCase();
        if (existing.has(key)) return;
        rows.push({
          member_id: member.id,
          item,
          size: null,
          locker_number: member.locker_number || null,
          qr_code: "JUV-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase(),
          created_by: getUserId()
        });
      });
    });

    if (!rows.length) {
      showMessage("Die Standardbekleidung ist bei allen aktiven Mitgliedern bereits vollständig angelegt.");
      return;
    }

    const button = $("createStandardClothingButton");
    if (button) button.disabled = true;
    try {
      const { error } = await getSupabase().from("clothing").insert(rows);
      if (error) throw error;
      showMessage(rows.length + " Bekleidungseinträge für " + members.length + " aktive Mitglieder wurden angelegt. Vorhandene Einträge blieben unverändert.");
      await reload();
    } catch (error) {
      showMessage("Standardbekleidung konnte nicht vollständig angelegt werden: " + error.message);
    } finally {
      if (button) button.disabled = false;
    }
  }

  function printOverview() {
    const rows = getClothing().map(item => {
      const member = getMembers().find(entry => entry.id === item.member_id);
      const qr = item.qr_code
        ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(item.qr_code)}" alt="QR-Code">`
        : "<p>Kein QR-Code vorhanden</p>";
      return `
        <article>
          <div>
            <h2>${escapeHtml(item.item)}</h2>
            <p>Mitglied: ${member ? escapeHtml(member.first_name + " " + member.last_name) : "Nicht zugeordnet"}</p>
            <p>Größe: ${escapeHtml(item.size || "–")}</p>
            <p>Spind: ${escapeHtml(item.locker_number || "–")}</p>
            <p>Code: ${escapeHtml(item.qr_code || "–")}</p>
          </div>
          ${qr}
        </article>
      `;
    }).join("");
    const html = `<!doctype html>
      <html lang="de"><head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>JUVIS – Bekleidungsübersicht</title>
        <style>
          body{font:14px Arial,sans-serif;margin:20px;color:#111}
          h1{font-size:22px}
          article{display:flex;align-items:center;justify-content:space-between;gap:20px;border:1px solid #aaa;padding:12px;margin-bottom:12px;break-inside:avoid}
          article img{width:130px;height:130px}
          p{margin:5px 0}
          @media print{button{display:none}body{margin:10mm}}
        </style>
      </head><body>
        <h1>JUVIS – Bekleidungsübersicht</h1>
        ${rows}
        <button onclick="window.print()">Drucken</button>
      </body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function init(options = {}) {
    getMembers = options.getMembers || getMembers;
    getClothing = options.getClothing || getClothing;
    getSupabase = options.getSupabase || getSupabase;
    getUserId = options.getUserId || getUserId;
    canManage = options.canManage || canManage;
    escapeHtml = options.escapeHtml || escapeHtml;
    formObject = options.formObject || formObject;
    makeRemoveButton = options.makeRemoveButton || makeRemoveButton;
    showMessage = options.showMessage || showMessage;
    reload = options.reload || reload;
    bindMemberLockerAutofill();
    bindForm();
    const standardButton = $("createStandardClothingButton");
    if (standardButton) standardButton.onclick = createStandardClothingForAllMembers;
    const printButton = $("printClothing");
    if (printButton) printButton.onclick = printOverview;
  }

  window.JUVIS_CLOTHING_UI = { init, updateMemberSelect, renderList };
})();