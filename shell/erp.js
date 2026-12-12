// Cascade — the way back to the Freezigo ERP (session 169).
//
// The ERP menu opens Cascade the way it opens the IoT dashboard: it leaves the
// ERP and loads `cascade.freezigo.in/?from=erp` in the same tab. This file is
// what lets a person go back again, the IoT dashboard's `← ERP` (its B008)
// carried across.
//
// WHEN IT SHOWS. Only in a tab the ERP opened. `?from=erp` is written to this
// tab's sessionStorage the moment this module loads, because the gate strips
// the query from the address after a sign-in (`gate.js`, `done()`), and a
// reload or a screen change must not make the button vanish. A person who opens
// Cascade from the home screen, or the Android app, never sees it: for them
// the ERP is somewhere they did not come from.
//
// WHY A LINK AND NOT `history.back()`. This app pushes its own history entries
// for screens 2 to 4, so Back can land on another Cascade screen rather than
// the ERP. The ERP's `Away` already turned its own entry into Today before it
// left, so a plain link to Today is the same place Back would have reached.
//
// MUST BE IMPORTED BEFORE `gate.js` runs, which is why `mvp.js` imports it
// first.

const KEY = "cascade:from-erp";

/** Today in the ERP. The ERP is a hash-routed app at the site root. */
export const ERP_URL = "https://freezigo.github.io/#/dashboard";

try {
  if (new URLSearchParams(location.search).get("from") === "erp") window.sessionStorage.setItem(KEY, "1");
} catch {
  // No storage (a private window with it switched off): the button is drawn
  // only while `?from=erp` is still in the address, which is the first screen.
}

/** Whether this tab was opened from the ERP. */
export function fromErp() {
  try {
    if (window.sessionStorage.getItem(KEY) === "1") return true;
  } catch { /* fall through to the address */ }
  return new URLSearchParams(location.search).get("from") === "erp";
}

/**
 * The `← ERP` link, or null when this tab did not come from the ERP.
 * `cls` is the caller's, so the header and the gate each draw it in their own
 * grammar.
 */
export function erpLink(cls, text = "← ERP") {
  if (!fromErp()) return null;
  const a = document.createElement("a");
  a.className = cls;
  a.href = ERP_URL;
  a.textContent = text;
  a.title = "Back to the Freezigo ERP";
  return a;
}
