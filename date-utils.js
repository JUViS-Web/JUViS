(() => {
  function dateTimeLocalValue(value) {
    if (!value) return "";

    const date = new Date(value);
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
      .toISOString()
      .slice(0, 16);
  }

  window.JUVIS_DATE_UTILS = {
    dateTimeLocalValue
  };
})();