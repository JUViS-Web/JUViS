(() => {
  if (!("serviceWorker" in navigator)) {
    console.info("JUVIS: Dieser Browser unterstützt keine Service Worker.");
    return;
  }

  if (!window.isSecureContext) {
    console.warn("JUVIS: Service Worker benötigen eine sichere HTTPS-Verbindung.");
    return;
  }

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./service-worker.js", {
        scope: "./"
      });

      window.JUVIS_SERVICE_WORKER = registration;
      registration.update().catch(error => console.warn("JUVIS: Service-Worker-Updateprüfung fehlgeschlagen.", error));
      console.info("JUVIS: Service Worker registriert.", registration.scope);
    } catch (error) {
      console.error("JUVIS: Service Worker konnte nicht registriert werden.", error);
    }
  }, { once: true });
})();
