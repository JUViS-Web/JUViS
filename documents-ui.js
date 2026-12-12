(() => {
  const $ = id => document.getElementById(id);
  let getDocuments = () => [];
  let escapeHtml = value => String(value ?? "");
  let makeRemoveButton = () => "";
  let saveRecord = async () => false;
  let canUpload = () => false;
  let getAllowedAudiences = () => ["staff"];

  function render() {
    const target = $("docList");
    if (!target) return;
    target.innerHTML = getDocuments().map(doc => `
      <div class="entry">
        <div class="icon">▤</div>
        <div class="grow">
          <b>${escapeHtml(doc.title)}</b>
          <small>${escapeHtml(doc.description || "")}</small>
          <small class="muted">Sichtbarkeit: ${escapeHtml(({staff:"Leitung und Betreuer",members:"Mitglieder",guardians:"Erziehungsberechtigte",all:"Alle"})[doc.audience] || "Leitung und Betreuer")}</small>
          ${doc.url
            ? `<br><a href="${escapeHtml(doc.url)}"
                  target="_blank"
                  rel="noopener noreferrer">Link öffnen ↗</a>`
            : ""}
        </div>
        ${makeRemoveButton("documents", doc.id)}
      </div>
    `).join("") || '<p class="muted">Keine Dokumente oder Links vorhanden.</p>';
  }

  function bindForm() {
    const form = $("docForm");
    if (!form) return;
    form.hidden = !canUpload();
    const audience = form.elements.audience;
    const allowed = getAllowedAudiences();
    if (audience) {
      [...audience.options].forEach(option => { option.hidden = !allowed.includes(option.value); });
      if (allowed.length && !allowed.includes(audience.value)) audience.value = allowed[0];
    }
    form.onsubmit = async event => {
      event.preventDefault();
      if (!canUpload()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      if (!getAllowedAudiences().includes(data.audience)) {
        window.JF_DIALOG.alert("Für diese Dokumentensichtbarkeit fehlt die Berechtigung.");
        return;
      }
      let url = (data.url || "").trim();
      if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
      const saved = await saveRecord("documents", {
        title: data.title,
        url: url || null,
        description: data.description || null,
        audience: data.audience || "staff"
      });
      if (saved) {
        form.reset();
        if (audience && allowed.length) audience.value = allowed[0];
      }
    };
  }

  function init(options = {}) {
    getDocuments = options.getDocuments || getDocuments;
    escapeHtml = options.escapeHtml || escapeHtml;
    makeRemoveButton = options.makeRemoveButton || makeRemoveButton;
    saveRecord = options.saveRecord || saveRecord;
    canUpload = options.canUpload || canUpload;
    getAllowedAudiences = options.getAllowedAudiences || getAllowedAudiences;
    bindForm();
  }

  window.JUVIS_DOCUMENTS_UI = { init, render };
})();