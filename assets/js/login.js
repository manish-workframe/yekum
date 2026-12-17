/* Sign-in page behaviour. */
(function () {
  const cfg = window.PORTAL_CONFIG, auth = window.PortalAuth;
  const $ = (s) => document.querySelector(s);
  const msg = $("#msg");
  const show = (text, kind) => { msg.textContent = text; msg.className = "msg " + (kind || "err"); msg.hidden = false; };

  document.title = "Sign in · " + cfg.client.name + " Delivery Portal";
  $("#demoClient").textContent = "Continue as " + (cfg.client.contact ? cfg.contactName + " (" + cfg.client.name + ")" : cfg.client.name);

  const q = new URLSearchParams(location.search);
  let noAccess = false;
  try { noAccess = sessionStorage.getItem("yekum-portal-noaccess") === "1"; sessionStorage.removeItem("yekum-portal-noaccess"); } catch (e) {}
  if (q.get("reason") === "timeout") show("You were signed out after " + cfg.idleMinutes + " minutes of inactivity.", "info");
  else if (q.get("error") || noAccess) show("This Google account doesn't have access to the portal. Contact your Workframe lead.");
  if (q.toString()) history.replaceState(null, "", location.pathname);

  if (auth.demo) $("#demo").hidden = false;
  document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => auth.signInWithGoogle(b.dataset.demo)));

  $("#google").addEventListener("click", async () => {
    if (auth.demo) { auth.signInWithGoogle("workframe"); return; }
    const b = $("#google"); b.disabled = true; $("#gLabel").textContent = "Opening Google…";
    try { await auth.signInWithGoogle(); }
    catch (e) { show(e.message || "Google sign-in could not start. Try again."); b.disabled = false; $("#gLabel").textContent = "Continue with Google"; }
  });

  // Already signed in? Go straight to the portal.
  if (!auth.demo) auth.getUser().then((u) => { if (u) location.replace("index.html"); }).catch(() => {});
})();
