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
      const locker = $("clothingForm")?.elements.locker_number;
      if (locker) locker.value = "";
    };
  }

  function renderList() {
    const target = $("clothingList");
    if (!target) return;
    target.innerHTML = getClothing().map(item => {
      const member = getMembers().find(
        entry => entry.id === item.member_id
      );
      const barcode = item.qr_code
        ? `<div class="barcode-wrap">
             <strong>JUVIS – KLEIDUNG</strong>
             <svg class="clothing-barcode" data-code="${escapeHtml(item.qr_code)}"
               role="img" aria-label="Barcode für ${escapeHtml(item.item)}"></svg>
             <small>${escapeHtml(item.qr_code)}</small>
             ${item.legacy_qr_code ? `<small>Altkennung: ${escapeHtml(item.legacy_qr_code)}</small>` : ""}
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
              · Status ${escapeHtml(item.status === "disposed" ? "Ausgemustert" : item.status === "available" ? "Im Bestand" : "Ausgegeben")}
              · Code ${escapeHtml(item.qr_code || "–")}
            </small>
            ${barcode}
          </div>
          <div class="clothing-actions">
            <button type="button" class="secondary" data-edit-clothing="${escapeHtml(item.id)}">Bearbeiten</button>
          </div>
        </div>
      `;
    }).join("") || '<p class="muted">Keine Bekleidung vorhanden.</p>';
    if (window.JsBarcode) {
      target.querySelectorAll("svg.clothing-barcode").forEach(svg => {
        window.JsBarcode(svg, svg.dataset.code, {
          format: "CODE128",
          displayValue: false,
          height: 42,
          margin: 2,
          width: 1.5
        });
      });
    }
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
        locker_number: editingId ? (data.locker_number || null) : null
      };
      try {
        if (!canManage()) {
          showMessage("Du hast keine Berechtigung, Bekleidung zu speichern.");
          return;
        }
        const supabase = getSupabase();
        if (editingId) {
          const existingItem = getClothing().find(item => String(item.id) === String(editingId));
          if (existingItem && (
            String(existingItem.member_id || "") !== String(clothingData.member_id || "") ||
            String(existingItem.locker_number || "") !== String(clothingData.locker_number || "")
          )) {
            showMessage("Mitglieds- und Spindzuordnungen werden über den QR-Scanner geändert, damit der Verlauf vollständig bleibt.");
            return;
          }
          const { error } = await supabase.from("clothing")
            .update(clothingData).eq("id", editingId);
          if (error) throw error;
          window.editingClothingId = null;
          showMessage("Bekleidungseintrag erfolgreich aktualisiert.");
        } else {
          const { error } = await supabase.from("clothing").insert({
            ...clothingData,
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
          locker_number: null,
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
    const labels = getClothing().map(item => {
      const member = getMembers().find(entry => entry.id === item.member_id);
      return `
        <article class="print-strip">
          <div class="strip-details">
            <p class="strip-brand"><strong>JUVIS – KLEIDUNG</strong></p>
            <h2>${escapeHtml(item.item)}</h2>
            <p><strong>Mitglied:</strong> ${member ? escapeHtml(member.first_name + " " + member.last_name) : "Nicht zugeordnet"}</p>
            <p><strong>Größe:</strong> ${escapeHtml(item.size || "–")}</p>
            <p><strong>Spind:</strong> ${escapeHtml(item.locker_number || "–")}</p>
            <p class="code-text"><strong>Code:</strong> ${escapeHtml(item.qr_code || "Kein Barcode")}</p>
          </div>
          <div class="strip-code">
            ${item.qr_code
              ? `<svg class="print-barcode" data-code="${escapeHtml(item.qr_code)}"></svg>`
              : "<p>Kein Barcode vorhanden</p>"}
          </div>
        </article>
      `;
    });
    const rows = [];
    for (let index = 0; index < labels.length; index += 2) {
      rows.push(`<tr><td>${labels[index]}</td><td>${labels[index + 1] || ""}</td></tr>`);
    }
    const html = `<!doctype html>
      <html lang="de"><head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>JUVIS – Bekleidungskennzeichnung</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
        <script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.2/html2pdf.bundle.min.js"><\/script>
        <style>
          *{box-sizing:border-box}
          html,body{margin:0;padding:0;color:#111;font-family:Arial,sans-serif}
          body{font-size:9pt}
          h1{font-size:15pt;margin:0 0 5mm}
          .print-grid{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:4mm 4mm;margin:-4mm}
          .print-grid td{width:50%;padding:0;vertical-align:top}
          .print-grid tr{break-inside:avoid!important;page-break-inside:avoid!important}
          .print-strip{width:100%;height:44mm;min-width:0;padding:3mm;border:1px solid #777;border-radius:2mm;display:flex;flex-direction:column;justify-content:space-between;overflow-wrap:anywhere;break-inside:avoid!important;page-break-inside:avoid!important}
          .strip-details{min-width:0}
          .strip-details h2{font-size:10pt;line-height:1.2;margin:0 0 2mm;overflow-wrap:anywhere}
          .strip-details p{font-size:8pt;line-height:1.25;margin:1mm 0;overflow-wrap:anywhere}
          .code-text{font-size:7pt!important}
          .strip-code{height:15mm;min-height:15mm;display:flex;align-items:center;justify-content:center;overflow:hidden}
          .print-barcode{display:block;width:100%;max-width:100%;height:14mm}
          .print-actions{margin-top:5mm;text-align:center}
          .print-actions button{padding:10px 18px;font-size:14px}
          @page{size:A4 portrait;margin:8mm}
          @media print{
            body{margin:0}
            .print-actions{display:none}
            .print-grid{border-spacing:4mm 4mm}
            .print-grid tr{break-inside:avoid!important;page-break-inside:avoid!important}
            .print-strip{break-inside:avoid!important;page-break-inside:avoid!important}
          }
        </style>
      </head><body>
        <div id="pdf-content">
          <h1>JUVIS – KLEIDUNG · Bekleidungskennzeichnung</h1>
          <table class="print-grid"><tbody>${rows.join("")}</tbody></table>
        </div>
        <div class="print-actions"><button id="savePdfButton" type="button">Als PDF speichern</button></div>
        <script>
          document.querySelectorAll("svg.print-barcode").forEach(svg => {
            JsBarcode(svg, svg.dataset.code, {
              format:"CODE128", displayValue:false, height:38, margin:1, width:1.2
            });
          });
          document.getElementById("savePdfButton").addEventListener("click", async () => {
            const button = document.getElementById("savePdfButton");
            button.disabled = true;
            button.textContent = "PDF wird erstellt …";
            try {
              await html2pdf().set({
                margin: 8,
                filename: "JUVIS-Bekleidungskennzeichnung.pdf",
                image: { type: "jpeg", quality: 0.98 },
                html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
                jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
                pagebreak: { mode: ["css", "legacy"], avoid: [".print-grid tr", ".print-strip"] }
              }).from(document.getElementById("pdf-content")).save();
            } catch (error) {
              alert("PDF konnte nicht erstellt werden. Bitte erneut versuchen.");
            } finally {
              button.disabled = false;
              button.textContent = "Als PDF speichern";
            }
          });
        <\/script>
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