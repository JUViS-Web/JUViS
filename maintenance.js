
(() => {
  const JUVIS_MAINTENANCE = {
    enabled: true,

    start: "2026-11-29T18:55:00",
    end: "2026-12-18T19:00:00",

    message:
      "JF DIGITAL wird aufgrund von geplanten Update- und Wartungsarbeiten vorübergehed nicht erreichbar sein. Eitragungen die vorgenommen werden sollen, am den Administrator senden."
  };

  function updateMaintenanceNotice() {
    const notice = document.getElementById("maintenanceNotice");
    const text = document.getElementById("maintenanceText");
    const dates = document.getElementById("maintenanceDates");

    if (!notice || !text || !dates) return;

    const now = new Date();
    const start = new Date(JUVIS_MAINTENANCE.start);
    const end = new Date(JUVIS_MAINTENANCE.end);

    const validDates =
      !isNaN(start.getTime()) &&
      !isNaN(end.getTime()) &&
      end > start;

    const show =
      JUVIS_MAINTENANCE.enabled &&
      validDates &&
      now < end;

    notice.classList.toggle("hidden", !show);

    if (!show) return;

    const heading = notice.querySelector("h2");

    if (heading) {
      heading.textContent = now >= start
        ? "JUVIS befindet sich in Wartungsarbeiten"
        : "Wartungsarbeiten angekündigt";
    }

    text.textContent = JUVIS_MAINTENANCE.message;

    dates.textContent =
      "Offline ab: " +
      start.toLocaleString("de-DE") +
      " Uhr | Wieder verfügbar ab: " +
      end.toLocaleString("de-DE") +
      " Uhr";
  }

  updateMaintenanceNotice();
})();
