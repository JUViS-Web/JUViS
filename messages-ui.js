(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  let canSend = () => false;
  let canSendBroad = () => false;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  function configureComposer() {
    const panel = $("messageComposePanel");
    const select = $("messageTarget");
    if (panel) panel.classList.toggle("hidden", !canSend());
    if (!select) return;
    [...select.options].forEach(option => {
      option.hidden = !canSendBroad() && option.value !== "members";
    });
    if (!canSendBroad()) select.value = "members";
  }

  async function load() {
    configureComposer();
    const inbox = $("messageInbox");
    if (!inbox) return;
    inbox.innerHTML = '<p class="muted">Mitteilungen werden geladen …</p>';
    const { data, error } = await getSupabase()
      .from("messages")
      .select("id,sender_id,sender_name,title,body,target_roles,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      inbox.textContent = "Posteingang konnte nicht geladen werden: " + error.message;
      return;
    }
    inbox.innerHTML = (data || []).map(message => {
      const date = new Date(message.created_at).toLocaleString("de-DE");
      const sender = message.sender_id === getUser()?.id ? "Du" : (message.sender_name || "JUVIS");
      return '<article class="entry"><div class="grow"><b>' + esc(message.title) +
        '</b><small>' + esc(sender) + ' · ' + esc(date) + '</small><p>' +
        esc(message.body).replace(/\n/g, "<br>") + '</p></div></article>';
    }).join("") || '<p class="muted">Keine Mitteilungen vorhanden.</p>';
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSend()) return;
    const form = $("messageComposeForm");
    const button = $("sendMessageButton");
    const status = $("messageComposeStatus");
    const values = Object.fromEntries(new FormData(form).entries());
    let targetRoles = [];

    if (values.target === "members") {
      targetRoles = ["member","sonstige_funktion"];
    } else if (values.target === "guardians" && canSendBroad()) {
      targetRoles = ["erziehungsberechtigte"];
    } else if (values.target === "all" && canSendBroad()) {
      targetRoles = [
        "admin","leader","jf_wart","jf_stellvertreter","betreuer",
        "jugendsprecher","stv_jugendsprecher","member","sonstige_funktion",
        "erziehungsberechtigte"
      ];
    } else {
      status.textContent = "Für diese Empfängergruppe fehlt die Berechtigung.";
      return;
    }

    button.disabled = true;
    status.textContent = "Mitteilung wird gesendet …";
    try {
      const { error } = await getSupabase().from("messages").insert({
        sender_id: getUser()?.id,
        title: String(values.title || "").trim(),
        body: String(values.body || "").trim(),
        target_roles: targetRoles
      });
      if (error) throw error;
      form.reset();
      if (!canSendBroad()) $("messageTarget").value = "members";
      status.textContent = "Mitteilung wurde versendet.";
      await load();
    } catch (error) {
      status.textContent = "Versand fehlgeschlagen: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    canSend = options.canSend || canSend;
    canSendBroad = options.canSendBroad || canSendBroad;
    $("messageComposeForm")?.addEventListener("submit", submit);
    $("refreshMessages")?.addEventListener("click", load);
    configureComposer();
  }

  window.JUVIS_MESSAGES_UI = { init, load };
})();
