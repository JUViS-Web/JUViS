(() => {
  function setup(options = {}) {
    const nobody = document.getElementById("fegedienstNobody");
    const form = document.getElementById("fegedienstForm");
    const memberList = document.getElementById("fegedienstMemberList");

    if (!nobody || !form || !memberList) return;

    const allowed = Boolean(options.canManage);

    function updateMemberCheckboxes() {
      memberList
        .querySelectorAll('input[name="fegedienst_member"]')
        .forEach(checkbox => {
          checkbox.disabled = !allowed || nobody.checked;
          if (nobody.checked) checkbox.checked = false;
        });
    }

    nobody.onchange = updateMemberCheckboxes;

    memberList.addEventListener("change", event => {
      if (
        event.target.matches('input[name="fegedienst_member"]') &&
        event.target.checked
      ) {
        nobody.checked = false;
        updateMemberCheckboxes();
      }
    });

    form.querySelectorAll("input, select, textarea, button").forEach(control => {
      control.disabled = !allowed;
    });

    updateMemberCheckboxes();
  }

  window.JUVIS_FEGEDIENST_UI = { setup };
})();