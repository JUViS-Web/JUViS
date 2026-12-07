(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUserId = () => null;
  let getMembers = () => [];
  let canManage = () => false;
  let escapeHtml = value => String(value ?? "");
  let showMessage = () => {};
  let lockers = [];
  let clothing = [];
  let movements = [];

  const actionLabels = {
    assign: "Ausgabe / Spindzuordnung",
    move: "Spindwechsel",
    return: "Rücknahme",
    dispose: "Ausmusterung"
  };

  function formatDate(value) {
    if (!value) return "–";
    return new Date(value).toLocaleString("de-DE", {
      dateStyle: "short",
      timeStyle: "short"
    });
  }

  async function load() {
    if (!canManage()) return;
    const status = $("lockerManagementStatus");
    if (status) status.textContent = "Spinde und Bewegungen werden geladen …";
    const supabase = getSupabase();
    if (!supabase) {
      if (status) status.textContent = "Datenbankverbindung ist noch nicht verfügbar.";
      return;
    }

    const [lockerResult, clothingResult, movementResult] = await Promise.all([
      supabase.from("lockers").select("*").order("locker_number", { ascending: true }),
      supabase.from("clothing").select("id,item,size,member_id,locker_number,qr_code,status"),
      supabase.from("clothing_movements")
        .select("id,clothing_id,clothing_item,action,previous_member_id,new_member_id,previous_locker_number,new_locker_number,performed_by,performed_by_label,notes,created_at")
        .order("created_at", { ascending: false })
        .limit(80)
    ]);

    const firstError = lockerResult.error || clothingResult.error || movementResult.error;
    if (firstError) {
      if (status) status.textContent = "Laden fehlgeschlagen: " + firstError.message;
      return;
    }

    lockers = lockerResult.data || [];
    lockers.sort((a, b) => String(a.locker_number).localeCompare(String(b.locker_number), "de", { numeric: true }));
    clothing = clothingResult.data || [];
    movements = movementResult.data || [];
    render();
    if (status) status.textContent = lockers.length + " Spinde · " + clothing.length + " Kleidungsstücke · " + movements.length + " Bewegungen im Verlauf";
  }

  function render() {
    const list = $("lockerList");
    if (!list) return;

    list.innerHTML = lockers.map(locker => {
      const assigned = clothing.filter(item =>
        item.status !== "disposed" &&
        String(item.locker_number || "") === String(locker.locker_number)
      );
      const barcode = locker.qr_code
        ? '<div class="locker-code-wrap"><svg class="locker-code-svg" data-code="' + escapeHtml(locker.qr_code) + '" role="img" aria-label="Barcode für Spind ' + escapeHtml(locker.locker_number) + '"></svg><strong>JUVIS – SPIND</strong><small>' + escapeHtml(locker.qr_code) + '</small></div>'
        : "";
      return '<article class="locker-card ' + (locker.is_active ? "" : "is-inactive") + '">' +
        '<div class="locker-card-main"><div><h3>Spind ' + escapeHtml(locker.locker_number) + '</h3>' +
        '<p class="muted">' + (locker.is_active ? "Aktiv" : "Deaktiviert") + ' · ' + assigned.length + ' Kleidungsstücke zugeordnet</p>' +
        (locker.notes ? '<p>' + escapeHtml(locker.notes) + '</p>' : "") +
        barcode + '</div><div class="locker-card-actions">' +
        '<button type="button" class="secondary" data-print-locker="' + escapeHtml(locker.id) + '">Etikett drucken</button>' +
        '<button type="button" class="secondary" data-toggle-locker="' + escapeHtml(locker.id) + '" data-active="' + String(locker.is_active) + '">' +
        (locker.is_active ? "Deaktivieren" : "Aktivieren") + '</button></div></div></article>';
    }).join("") || '<p class="muted">Noch keine Spinde angelegt. Lege den ersten Spind über das Formular an.</p>';

    if (window.JsBarcode) {
      list.querySelectorAll("svg.locker-code-svg").forEach(svg => {
        window.JsBarcode(svg, svg.dataset.code, {
          format: "CODE128",
          displayValue: false,
          height: 48,
          margin: 3,
          width: 1.5
        });
      });
    }

    list.querySelectorAll("[data-toggle-locker]").forEach(button => {
      button.onclick = () => toggleLocker(button.dataset.toggleLocker, button.dataset.active !== "true");
    });
    list.querySelectorAll("[data-print-locker]").forEach(button => {
      button.onclick = () => printLabels(lockers.filter(item => item.id === button.dataset.printLocker));
    });

    renderHistory();
  }

  function renderHistory() {
    const target = $("clothingMovementList");
    if (!target) return;
    target.innerHTML = movements.map(move => {
      const from = move.previous_locker_number ? "Spind " + escapeHtml(move.previous_locker_number) : "ohne Spind";
      const to = move.new_locker_number ? "Spind " + escapeHtml(move.new_locker_number) : "ohne Spind";
      const actor = move.performed_by_label || move.performed_by || "Unbekannt";
      return '<article class="movement-row"><div><strong>' + escapeHtml(actionLabels[move.action] || move.action) +
        ' · ' + escapeHtml(move.clothing_item) + '</strong><p class="muted">' + from + ' → ' + to +
        ' · ' + escapeHtml(actor) + '</p>' +
        (move.notes ? '<p>' + escapeHtml(move.notes) + '</p>' : '') +
        '</div><time>' + escapeHtml(formatDate(move.created_at)) + '</time></article>';
    }).join("") || '<p class="muted">Noch keine Bekleidungsbewegungen dokumentiert.</p>';
  }

  async function toggleLocker(id, nextActive) {
    if (!canManage()) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from("lockers")
      .update({ is_active: nextActive, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      showMessage("Spindstatus konnte nicht geändert werden: " + error.message);
      return;
    }
    await load();
  }

  function bindForm() {
    const form = $("lockerForm");
    if (!form) return;
    form.onsubmit = async event => {
      event.preventDefault();
      if (!canManage()) {
        showMessage("Keine Berechtigung zur Spindverwaltung.");
        return;
      }
      const supabase = getSupabase();
      if (!supabase) {
        showMessage("Datenbankverbindung ist noch nicht verfügbar.");
        return;
      }

      const lockerNumber = form.elements.locker_number.value.trim();
      const notes = form.elements.notes.value.trim();
      if (!lockerNumber) return;

      const button = $("saveLockerButton");
      if (button) button.disabled = true;
      try {
        const { error } = await supabase.from("lockers").insert({
          locker_number: lockerNumber,
          notes: notes || null,
          created_by: getUserId()
        });
        if (error) throw error;
        form.reset();
        showMessage("Spind " + lockerNumber + " wurde angelegt. Der Spind-Code wurde automatisch erzeugt.");
        await load();
      } catch (error) {
        showMessage("Spind konnte nicht angelegt werden: " + error.message);
      } finally {
        if (button) button.disabled = false;
      }
    };
  }

  function printLabels(items) {
    if (!items.length) return;
    const labels = items.map(locker =>
      '<article class="label"><strong>JUVIS – SPIND</strong><h2>Spind ' + escapeHtml(locker.locker_number) +
      '</h2><svg class="print-code" data-code="' + escapeHtml(locker.qr_code) + '"></svg><p>' +
      escapeHtml(locker.qr_code) + '</p></article>'
    );
    const rows = [];
    for (let index = 0; index < labels.length; index += 2) {
      rows.push('<tr><td>' + labels[index] + '</td><td>' + (labels[index + 1] || '') + '</td></tr>');
    }

    const html = '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>JUVIS – Spindetiketten</title>' +
      '<script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>' +
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.2/html2pdf.bundle.min.js"><\/script>' +
      '<style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:12mm;color:#111}.grid{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:8mm 8mm;margin:-8mm}.grid td{width:50%;padding:0;vertical-align:top}.grid tr{break-inside:avoid!important;page-break-inside:avoid!important}.label{height:65mm;border:2px solid #222;border-radius:4mm;padding:7mm;text-align:center;break-inside:avoid!important;page-break-inside:avoid!important}.label strong{display:block;font-size:15pt;letter-spacing:.04em}.label h2{font-size:20pt;margin:5mm 0}.print-code{width:100%;height:22mm}.label p{font-size:12pt;font-weight:bold;margin:2mm 0}.actions{text-align:center;margin-top:8mm}.actions button{padding:10px 18px;font-size:14px}@page{size:A4;margin:10mm}@media print{button{display:none}.grid tr{break-inside:avoid!important;page-break-inside:avoid!important}}</style>' +
      '</head><body><div id="pdf-content"><table class="grid"><tbody>' + rows.join('') + '</tbody></table></div><div class="actions"><button id="saveLockerPdf" type="button">Als PDF speichern</button></div><script>document.querySelectorAll("svg.print-code").forEach(svg=>JsBarcode(svg,svg.dataset.code,{format:"CODE128",displayValue:false,height:55,margin:2,width:1.6}));document.getElementById("saveLockerPdf").addEventListener("click",async()=>{const button=document.getElementById("saveLockerPdf");button.disabled=true;button.textContent="PDF wird erstellt …";try{await html2pdf().set({margin:10,filename:"JUVIS-Spindetiketten.pdf",image:{type:"jpeg",quality:0.98},html2canvas:{scale:2,useCORS:true,backgroundColor:"#ffffff"},jsPDF:{unit:"mm",format:"a4",orientation:"portrait"},pagebreak:{mode:["css","legacy"],avoid:[".grid tr",".label"]}}).from(document.getElementById("pdf-content")).save()}catch(error){alert("PDF konnte nicht erstellt werden. Bitte erneut versuchen.")}finally{button.disabled=false;button.textContent="Als PDF speichern"}});<\/script></body></html>';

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
    getSupabase = options.getSupabase || (() => options.supabase || null);
    getUserId = options.getUserId || getUserId;
    getMembers = options.getMembers || getMembers;
    canManage = options.canManage || canManage;
    escapeHtml = options.escapeHtml || escapeHtml;
    showMessage = options.showMessage || showMessage;
    bindForm();
    const printAllButton = $("printAllLockersButton");
    if (printAllButton) printAllButton.onclick = () => printLabels(lockers.filter(locker => locker.is_active));
  }

  window.JUVIS_LOCKER_MANAGEMENT_UI = { init, load, render };
})();