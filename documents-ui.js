(() => {
  const $ = id => document.getElementById(id);
  let getDocuments = () => [];
  let escapeHtml = value => String(value ?? "");
  let makeRemoveButton = () => "";
  let saveRecord = async () => false;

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
    form.onsubmit = async event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      let url = (data.url || "").trim();
      if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
      const saved = await saveRecord("documents", {
        title: data.title,
        url: url || null,
        description: data.description || null,
        audience: data.audience || "staff"
      });
      if (saved) form.reset();
    };
  }

  function init(options = {}) {
    getDocuments = options.getDocuments || getDocuments;
    escapeHtml = options.escapeHtml || escapeHtml;
    makeRemoveButton = options.makeRemoveButton || makeRemoveButton;
    saveRecord = options.saveRecord || saveRecord;
    bindForm();
  }

  window.JUVIS_DOCUMENTS_UI = { init, render };
})();