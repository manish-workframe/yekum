/*
 * YEKUM × Workframe Delivery Portal — configuration.
 * Everything client-specific lives here, so the portal can be re-used for another client.
 *
 * mode: "auto"      demo when supabaseUrl is empty, Supabase when it is filled in (recommended)
 *       "demo"      always the in-browser demo with sample data
 *       "supabase"  always your Supabase project
 * On localhost only, ?mode=demo in the address forces demo mode for testing.
 */
window.PORTAL_CONFIG = {
  mode: "auto",

  // Supabase project (Project Settings → API Keys). Use the Publishable / anon key, never a secret key.
  supabaseUrl: "",
  supabaseAnonKey: "",
  storageBucket: "deliverables",

  client: {
    name: "YEKUM",          // used in sentences
    wordmark: "YEKUM",      // shown in the header next to the mark
    contact: "",            // the client lead's first name, e.g. "Arjun". Empty = the client name is used.
    mark: "assets/img/yekum-mark.png",
    logo: "assets/img/yekum-logo.png"
  },
  partner: { name: "Workframe", logo: "assets/img/workframe-logo.png" },

  portalTitle: "12-Week Delivery Programme",
  domain: "https://yekum.workframeventures.com",

  // Weekly reminder emails (supabase/functions/weekly-digest). Shown in the header.
  digest: { workframe: "Mondays 9:00 IST", client: "Fridays 9:00 IST" },

  approvalTargetDays: 2,   // approvals waiting longer than this are flagged
  staleAfterDays: 3,       // active tasks without an update for this long are flagged
  idleMinutes: 30          // automatic sign-out after inactivity (not in demo mode)
};

(function () {
  const c = window.PORTAL_CONFIG;
  let m = c.mode;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  try {
    const q = new URLSearchParams(location.search).get("mode");
    if (local && q === "demo") sessionStorage.setItem("portal-mode", "demo");
    if (local && sessionStorage.getItem("portal-mode") === "demo") m = "demo";
  } catch (e) {}
  if (m === "auto") m = c.supabaseUrl && c.supabaseAnonKey ? "supabase" : "demo";
  c.resolvedMode = m;
  c.contactName = c.client.contact || c.client.name;
})();
