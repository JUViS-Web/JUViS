(() => {
  function setupClothingSizes() {
    const itemSelect = document.getElementById("clothingItem");
    const sizeSelect = document.getElementById("clothingSize");

    if (!itemSelect || !sizeSelect) return;

    const clothingSizes = [
      "104", "110", "116", "122", "128", "134", "140",
      "146", "152", "158", "164", "170", "176",
      "XS", "S", "M", "L", "XL", "XXL", "XXXL"
    ];

    const jacketAndTrouserSizes = [
      ...clothingSizes.slice(0, 13),
      "2XS", "3XS",
      ...clothingSizes.slice(13)
    ];

    const shoeSizes = [
      "28", "29", "30", "31", "32", "33", "34", "35",
      "36", "37", "38", "39", "40", "41", "42", "43",
      "44", "45", "46", "47", "48"
    ];

    const gloveSizes = [
      "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"
    ];

    const oneSize = ["Einheitsgröße"];

    function getSizes(item) {
      if (item === "JF-Jacke" || item === "JF-Hose") {
        return jacketAndTrouserSizes;
      }

      if (item === "JF-Sicherheitsstiefel") return shoeSizes;
      if (item === "JF-Handschuhe") return gloveSizes;

      if (
        item === "JF-Helm" ||
        item === "JF-Schutzbrille" ||
        item === "JF-Cap" ||
        item === "JF-Mütze"
      ) {
        return oneSize;
      }

      return clothingSizes;
    }

    function updateSizes(selectedSize = "") {
      const item = itemSelect.value;
      const sizes = item ? getSizes(item) : [];

      sizeSelect.innerHTML =
        '<option value="">Größe auswählen …</option>' +
        sizes.map(size =>
          `<option value="${size}">${size}</option>`
        ).join("");

      if (sizes.includes(String(selectedSize))) {
        sizeSelect.value = String(selectedSize);
      }
    }

    itemSelect.addEventListener("change", () => updateSizes());

    updateSizes();

    window.updateClothingSizes = updateSizes;
  }

  window.setupClothingSizes = setupClothingSizes;
})();