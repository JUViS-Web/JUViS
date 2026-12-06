(() => {
  const $ = id => document.getElementById(id);
  let getClothing = () => [];
  let getMembers = () => [];
  let showPage = () => {};
  let showMessage = () => {};
  let scanner = null;

  async function lookup(code) {
    const result = $("scanResult");
    if (!result) return;
    result.classList.remove("hidden");
    const normalized = code.trim().toLowerCase();
    const found = getClothing().filter(item =>
      (item.qr_code || "").toLowerCase() === normalized ||
      String(item.id) === code.trim()
    );
    if (!found.length) {
      result.textContent =
        "Kein passender Bekleidungs-/Inventareintrag gefunden. Der Code muss zuerst einem Datensatz zugeordnet werden.";
      return;
    }
    const item = found[0];
    const member = getMembers().find(entry => entry.id === item.member_id);
    result.textContent =
      `Gefunden: ${item.item} · ${
        member ? member.first_name + " " + member.last_name : "Nicht zugeordnet"
      } · Größe ${item.size || "–"} · Spind ${item.locker_number || "–"}`;
    showPage("clothing");
    const entry = document.getElementById("clothing-" + item.id);
    if (entry) {
      entry.scrollIntoView({ behavior: "smooth", block: "center" });
      entry.style.outline = "3px solid #d97706";
      entry.style.borderRadius = "8px";
      setTimeout(() => {
        entry.style.outline = "";
        entry.style.borderRadius = "";
      }, 5000);
    } else {
      showMessage("Eintrag gefunden, aber nicht in der Liste sichtbar. Bitte lade die Bekleidungsliste neu.");
    }
  }

  function showInvalidQrCode() {
    const result = $("scanResult");
    if (!result) return;
    result.classList.remove("hidden");
    result.textContent = "QR-Code ungültig";
  }

  function bindManualLookup() {
    const button = $("lookupCode");
    if (!button) return;
    button.onclick = () => {
      const code = $("manualCode")?.value.trim();
      if (code) lookup(code);
    };
  }

  function bindScanner() {
    const startButton = $("startScan");
    const stopButton = $("stopScan");

    if (startButton) startButton.onclick = async () => {
      if (!window.Html5Qrcode) {
        showMessage("Barcode-Bibliothek nicht geladen.");
        return;
      }
      try {
        if (!scanner) {
          scanner = new Html5Qrcode("qr-reader", {
            formatsToSupport: [
              Html5QrcodeSupportedFormats.CODE_128,
              Html5QrcodeSupportedFormats.QR_CODE
            ]
          });
        }
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 320, height: 120 } },
          (text, decodedResult) => {
            const formatName = decodedResult?.result?.format?.formatName;
            if (formatName === "QR_CODE") {
              showInvalidQrCode();
            } else {
              lookup(text);
            }
            scanner.stop().catch(() => {});
          },
          () => {}
        );
      } catch (error) {
        showMessage("Kamera konnte nicht gestartet werden: " + error.message);
      }
    };

    if (stopButton) stopButton.onclick = async () => {
      if (!scanner) return;
      try {
        if (scanner.isScanning) await scanner.stop();
      } catch (error) {
        showMessage("Scanner konnte nicht gestoppt werden: " + error.message);
      }
    };
  }

  function init(options = {}) {
    getClothing = options.getClothing || getClothing;
    getMembers = options.getMembers || getMembers;
    showPage = options.showPage || showPage;
    showMessage = options.showMessage || showMessage;
    bindManualLookup();
    bindScanner();
  }

  window.JUVIS_SCANNER_UI = { init, lookup };
})();