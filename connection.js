"use strict";

// Keep the header responsive even if another editor module cannot start.
const BadgeConnection = (() => {
  const button = document.getElementById("connect");
  const notice = document.getElementById("ble-notice");
  const reason = document.getElementById("ble-reason");
  let action;
  function show(text) {
    reason.textContent = text;
    notice.hidden = !text;
  }
  function label(key) {
    try { return BadgeI18n.t(key); } catch {
      return document.documentElement.lang === "ru"
        ? "Редактор не загрузился. Обновите страницу."
        : "The editor did not load. Reload the page.";
    }
  }
  function available() {
    try { return Beambox.canConnect(); }
    catch { return false; }
  }
  function check() {
    if (available()) return true;
    show(label("noBluetooth") + " " + label("handoffHelp"));
    return false;
  }
  document.getElementById("ble-dismiss").onclick = () => show("");
  button.addEventListener("click", async () => {
    try {
      if (!action) {
        if (check()) show(label("prepFailed"));
        return;
      }
      show("");
      await action();
    } catch (error) {
      show(error?.message || label("badgeLostWhileConnecting"));
    }
  });
  return { check, show, bind(handler) { action = handler; } };
})();
