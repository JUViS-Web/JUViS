(() => {
  const $ = id => document.getElementById(id);

  function deviceName() {
    const ua = navigator.userAgent || "";
    const device = /iPad/.test(ua) ? "iPad" :
      /iPhone|iPod/.test(ua) ? "iPhone" :
      /Android/.test(ua) ? "Android" :
      /Macintosh|Mac OS/.test(ua) ? "Mac" :
      /Windows/.test(ua) ? "Windows" : "Browser";
    const browser = /Edg\//.test(ua) ? "Edge" :
      /CriOS|Chrome\//.test(ua) ? "Chrome" :
      /FxiOS|Firefox\//.test(ua) ? "Firefox" :
      /Safari\//.test(ua) ? "Safari" : "Browser";
    return device + " · " + browser;
  }

  function decodePublicKey(value) {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error("Der öffentliche VAPID-Schlüssel fehlt oder ist leer.");
    }
    const normalized = value.trim().replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    let binary;
    try {
      binary = atob(padded);
    } catch {
      throw new Error("Der öffentliche VAPID-Schlüssel enthält ungültige Base64-Zeichen.");
    }
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    if (bytes.length !== 65 || bytes[0] !== 4) {
      throw new Error("VAPID_PUBLIC_KEY ist ungültig: erwartet werden 65 Bytes mit dem Startwert 04, erhalten wurden " + bytes.length + " Bytes" + (bytes.length ? " (Startwert " + bytes[0].toString(16).padStart(2, "0").toUpperCase() + ")." : ".") + " Bitte in Supabase den öffentlichen Schlüssel aus dem Generator eintragen.");
    }
    return bytes;
  }

  function setStatus(message) {
    const el = $("pushNotificationStatus");
    if (el) el.textContent = message;
  }

  function setButtons(enabled) {
    const on = $("enablePushNotifications");
    const off = $("disablePushNotifications");
    if (on) on.disabled = enabled;
    if (off) off.disabled = !enabled;
  }

  async function saveSubscription(supabase, user, subscription) {
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error("Der Browser hat keine vollständigen Push-Daten geliefert.");
    }

    const { error } = await supabase.from("push_subscriptions").upsert({
      user_id: user.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      device_name: deviceName(),
      is_enabled: true,
      updated_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString()
    }, { onConflict: "endpoint" });

    if (error) throw error;
  }

  async function init({ supabase, user }) {
    const enableButton = $("enablePushNotifications");
    const disableButton = $("disablePushNotifications");
    if (!enableButton || !disableButton) return;

    const supported = "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      window.isSecureContext;

    if (!supported) {
      setStatus("Push-Mitteilungen werden von diesem Browser nicht unterstützt.");
      setButtons(false);
      enableButton.disabled = true;
      return;
    }

    let registration = window.JUVIS_SERVICE_WORKER;
    if (!registration) {
      try {
        registration = await navigator.serviceWorker.ready;
      } catch {
        setStatus("Der JUVIS-Service-Worker ist noch nicht verfügbar.");
        setButtons(false);
        return;
      }
    }

    let currentSubscription = await registration.pushManager.getSubscription();
    const isActive = !!currentSubscription && Notification.permission === "granted";
    setButtons(isActive);

    if (Notification.permission === "denied") {
      setStatus("Mitteilungen sind in den Geräteeinstellungen für JUVIS gesperrt.");
    } else if (isActive) {
      try {
        await saveSubscription(supabase, user, currentSubscription);
        setStatus("Mitteilungen sind auf diesem Gerät aktiviert.");
      } catch (error) {
        setStatus("Gerät konnte nicht synchronisiert werden: " + error.message);
      }
    } else {
      setStatus("Mitteilungen sind auf diesem Gerät noch nicht aktiviert.");
    }

    enableButton.onclick = async () => {
      enableButton.disabled = true;
      setStatus("Mitteilungserlaubnis wird angefragt …");
      try {
        let permission = Notification.permission;
        if (permission === "default") permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied"
            ? "Mitteilungen wurden abgelehnt. Ändere die Berechtigung in den Geräteeinstellungen."
            : "Die Mitteilungserlaubnis wurde nicht erteilt.");
          enableButton.disabled = false;
          return;
        }

        const { data, error } = await supabase.functions.invoke("juvis-send-push", {
          method: "GET"
        });
        if (error) throw error;
        if (!data?.publicKey) throw new Error("Der öffentliche Push-Schlüssel fehlt.");

        currentSubscription = await registration.pushManager.getSubscription();
        if (!currentSubscription) {
          currentSubscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodePublicKey(data.publicKey)
          });
        }

        await saveSubscription(supabase, user, currentSubscription);
        setButtons(true);
        setStatus("Mitteilungen sind auf diesem Gerät aktiviert.");
      } catch (error) {
        console.error("JUVIS Push-Aktivierung:", error);
        setStatus("Aktivierung fehlgeschlagen: " + (error.message || String(error)));
        enableButton.disabled = false;
      }
    };

    disableButton.onclick = async () => {
      disableButton.disabled = true;
      try {
        currentSubscription = await registration.pushManager.getSubscription();
        if (currentSubscription) {
          const endpoint = currentSubscription.endpoint;
          await currentSubscription.unsubscribe();
          const { error } = await supabase.from("push_subscriptions")
            .delete()
            .eq("user_id", user.id)
            .eq("endpoint", endpoint);
          if (error) throw error;
        }
        setButtons(false);
        setStatus("Mitteilungen sind auf diesem Gerät ausgeschaltet.");
      } catch (error) {
        setStatus("Ausschalten fehlgeschlagen: " + (error.message || String(error)));
        disableButton.disabled = false;
      }
    };
  }

  window.JUVIS_PUSH_UI = { init };
})();
