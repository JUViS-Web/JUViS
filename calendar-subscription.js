(() => {
  const $ = id => document.getElementById(id);
  let getSupabase = () => null;
  let getUser = () => null;
  const storageKey = "juvis_calendar_subscription_url";
  const endpoint = "https://qtoggqoxggzcxvkocoap.supabase.co/functions/v1/juvis-calendar";

  function status(message, error = false) {
    const node = $("calendarSubscriptionStatus");
    if (!node) return;
    node.textContent = message;
    node.style.color = error ? "var(--danger,#d33)" : "";
  }

  function showLink(url) {
    const wrap = $("calendarSubscriptionLinks");
    const input = $("calendarSubscriptionUrl");
    if (!wrap || !input) return;
    input.value = url || "";
    wrap.classList.toggle("hidden", !url);
  }

  async function create() {
    const supabase = getSupabase();
    const user = getUser();
    if (!supabase || !user) return status("Bitte zuerst anmelden.", true);
    const button = $("createCalendarSubscription");
    if (button) button.disabled = true;
    status("Persönlicher Kalenderlink wird erstellt …");
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const token = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      const { error } = await supabase.rpc("juvis_create_calendar_subscription", {
        p_token: token,
        p_label: "JUVIS – " + (user.email || "Mein Kalender")
      });
      if (error) throw error;
      const url = endpoint + "?token=" + encodeURIComponent(token);
      localStorage.setItem(storageKey, url);
      showLink(url);
      status("Kalenderlink erstellt. Er ist ab sofort aktiv.");
    } catch (error) {
      status("Kalenderlink konnte nicht erstellt werden: " + (error.message || String(error)), true);
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function revoke() {
    const supabase = getSupabase();
    if (!supabase) return;
    const button = $("revokeCalendarSubscription");
    if (button) button.disabled = true;
    status("Kalenderlink wird widerrufen …");
    try {
      const { error } = await supabase.rpc("juvis_revoke_calendar_subscription");
      if (error) throw error;
      localStorage.removeItem(storageKey);
      showLink("");
      status("Kalenderlink wurde widerrufen. Externe Kalender können ihn nicht mehr abrufen.");
    } catch (error) {
      status("Widerruf fehlgeschlagen: " + (error.message || String(error)), true);
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function copy() {
    const url = $("calendarSubscriptionUrl")?.value;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      status("Kalenderlink wurde kopiert.");
    } catch (_) {
      $("calendarSubscriptionUrl")?.select();
      status("Link markieren und kopieren.");
    }
  }

  function openProvider(provider) {
    const url = $("calendarSubscriptionUrl")?.value;
    if (!url) return status("Erstelle zuerst einen Kalenderlink.", true);
    const encoded = encodeURIComponent(url);
    const links = {
      apple: url.replace(/^https:/, "webcal:"),
      google: "https://calendar.google.com/calendar/u/0/r?cid=" + encoded,
      outlook: "https://outlook.live.com/calendar/0/addcalendar?url=" + encoded + "&name=JUVIS"
    };
    window.open(links[provider], "_blank", "noopener");
  }

  function load() {
    const url = localStorage.getItem(storageKey);
    showLink(url);
    if (!url) status("Noch kein Kalenderlink auf diesem Gerät hinterlegt. Erstelle einen persönlichen Link.");
    else status("Persönlicher Kalenderlink ist auf diesem Gerät hinterlegt.");
  }

  function init(options = {}) {
    getSupabase = options.getSupabase || getSupabase;
    getUser = options.getUser || getUser;
    $("createCalendarSubscription")?.addEventListener("click", create);
    $("revokeCalendarSubscription")?.addEventListener("click", revoke);
    $("copyCalendarSubscription")?.addEventListener("click", copy);
    $("appleCalendarSubscribe")?.addEventListener("click", () => openProvider("apple"));
    $("googleCalendarSubscribe")?.addEventListener("click", () => openProvider("google"));
    $("outlookCalendarSubscribe")?.addEventListener("click", () => openProvider("outlook"));
  }

  window.JUVIS_CALENDAR_SUBSCRIPTION_UI = { init, load };
})();