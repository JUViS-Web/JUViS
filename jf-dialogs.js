(() => {
  "use strict";
  let active = null;
  let queue = Promise.resolve();
  const esc = value => String(value ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  function ensureRoot() {
    let root = document.getElementById("jfDialogRoot");
    if (root) return root;
    root = document.createElement("dialog");
    root.id = "jfDialogRoot";
    root.className = "jf-dialog-root";
    root.setAttribute("aria-live", "polite");
    document.body.appendChild(root);
    return root;
  }
  function show({title="JF DIGITAL", message="", type="alert", defaultValue="", confirmText, cancelText}) {
    const run = () => new Promise(resolve => {
      const root = ensureRoot();
      const prompt = type === "prompt";
      const confirm = type === "confirm";
      root.innerHTML = `
        <div class="jf-dialog-backdrop">
          <section class="jf-dialog" role="dialog" aria-modal="true" aria-labelledby="jfDialogTitle" aria-describedby="jfDialogMessage">
            <div class="jf-dialog-mark" aria-hidden="true"><span></span></div>
            <h2 id="jfDialogTitle">${esc(title)}</h2>
            <p id="jfDialogMessage">${esc(message)}</p>
            ${prompt ? '<textarea class="jf-dialog-input" id="jfDialogInput" rows="3"></textarea>' : ''}
            <div class="jf-dialog-actions">
              ${(confirm || prompt) ? '<button type="button" class="jf-dialog-cancel" data-dialog-cancel>' + esc(cancelText || "Abbrechen") + '</button>' : ''}
              <button type="button" class="jf-dialog-primary" data-dialog-ok>${esc(confirmText || (confirm ? "Bestätigen" : prompt ? "Übernehmen" : "OK"))}</button>
            </div>
          </section>
        </div>`;
      const input = root.querySelector("#jfDialogInput");
      if (input) { input.value = String(defaultValue ?? ""); }
      const finish = value => {
        if (active !== finish) return;
        active = null;
        if (root.open) root.close();
        root.innerHTML = "";
        document.removeEventListener("keydown", onKey);
        resolve(value);
      };
      const onKey = event => {
        if (event.key === "Escape" && (confirm || prompt)) { event.preventDefault(); finish(confirm ? false : null); }
        if (event.key === "Enter" && !prompt && !event.shiftKey) { event.preventDefault(); finish(true); }
        if (event.key === "Enter" && prompt && (event.metaKey || event.ctrlKey)) { event.preventDefault(); finish(input.value); }
      };
      active = finish;
      root.querySelector("[data-dialog-ok]").addEventListener("click", () => finish(prompt ? input.value : true));
      root.querySelector("[data-dialog-cancel]")?.addEventListener("click", () => finish(confirm ? false : null));
      root.querySelector(".jf-dialog-backdrop").addEventListener("click", event => {
        if (event.target === event.currentTarget && (confirm || prompt)) finish(confirm ? false : null);
      });
      document.addEventListener("keydown", onKey);
      root.showModal();
      (input || root.querySelector("[data-dialog-ok]")).focus();
    });
    const result = queue.then(run, run);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }
  window.JF_DIALOG = {
    confirm: (message, options={}) => show({ ...options, message, type:"confirm", title:options.title || "Bitte bestätigen", confirmText:options.confirmText || "Bestätigen" }),
    alert: (message, options={}) => show({ ...options, message, type:"alert", title:options.title || "Hinweis", confirmText:options.confirmText || "OK" }),
    prompt: (message, defaultValue="", options={}) => show({ ...options, message, defaultValue, type:"prompt", title:options.title || "Eingabe erforderlich", confirmText:options.confirmText || "Übernehmen" })
  };
})();