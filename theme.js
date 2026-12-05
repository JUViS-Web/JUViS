(() => {
  const key = "juvis-theme";
  const root = document.documentElement;
  function apply(theme) {
    const value = theme === "dark" ? "dark" : "light";
    root.dataset.theme = value;
    try { localStorage.setItem(key, value); } catch (error) {}
    document.querySelectorAll("[data-theme-toggle]").forEach(button => {
      button.textContent = value === "dark" ? "Light Mode" : "Dark Mode";
      button.setAttribute("aria-label", value === "dark" ? "Zum Light Mode wechseln" : "Zum Dark Mode wechseln");
      button.setAttribute("aria-pressed", String(value === "dark"));
    });
  }
  let saved = "light";
  try { saved = localStorage.getItem(key) || "light"; } catch (error) {}
  apply(saved);
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-theme-toggle]");
    if (!button) return;
    apply(root.dataset.theme === "dark" ? "light" : "dark");
  });
})();