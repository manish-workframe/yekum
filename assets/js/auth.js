/*
 * Sign-in: Google only. The portal calls these functions and nothing else.
 *   getUser()           → { id, name, org: "client" | "workframe", title } or null
 *   signInWithGoogle()  → starts Google sign-in (returns to index.html)
 *   signOut()           → ends the session and clears anything the portal stored
 * Access is limited in the database: only emails on the allow-list can have an account,
 * and only accounts with a row in public.profiles can read any data.
 */
(function () {
  const cfg = window.PORTAL_CONFIG;
  const DEMO = cfg.resolvedMode === "demo";
  const DEMO_KEY = "yekum-portal-demo-user";
  const DEMO_USERS = {
    client: { id: "demo-client", name: cfg.contactName, org: "client", title: cfg.client.name },
    workframe: { id: "demo-workframe", name: "Workframe", org: "workframe", title: "Delivery lead" }
  };
  const safe = (fn, fb) => { try { return fn(); } catch (e) { return fb; } };

  // An OAuth error comes back to index.html: hand it to the sign-in page before the portal boots.
  (function forwardOAuthError() {
    if (!/index\.html$|\/$/.test(location.pathname)) return;
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
    const err = q.get("error") || h.get("error");
    if (err) location.replace("login.html?error=" + encodeURIComponent(err));
  })();

  let sb = null;
  function client() {
    if (DEMO) return null;
    if (!sb) {
      if (!window.supabase) throw new Error("The sign-in service could not load. Check your connection and reload.");
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
      });
    }
    return sb;
  }

  function cleanUrl() {
    const u = new URL(location.href);
    ["code", "state", "error", "error_description", "error_code"].forEach((k) => u.searchParams.delete(k));
    history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
  }

  function clearStorage() {
    [localStorage, sessionStorage].forEach((s) => safe(() => {
      Object.keys(s).filter((k) => /^sb-|^yekum-portal-/.test(k) && k !== DEMO_KEY).forEach((k) => s.removeItem(k));
    }));
  }

  window.PortalAuth = {
    client,
    demo: DEMO,

    async getUser() {
      if (DEMO) {
        const org = safe(() => localStorage.getItem(DEMO_KEY), null);
        return org ? DEMO_USERS[org] || null : null;
      }
      const { data } = await client().auth.getSession();
      cleanUrl();
      const session = data && data.session;
      if (!session) return null;
      const { data: p } = await client().from("profiles").select("name, org, title").eq("id", session.user.id).maybeSingle();
      if (!p) { await this.signOut(); safe(() => sessionStorage.setItem("yekum-portal-noaccess", "1")); return null; }
      return { id: session.user.id, name: p.name, org: p.org, title: p.title || "", email: session.user.email };
    },

    async signInWithGoogle(demoOrg) {
      if (DEMO) { safe(() => localStorage.setItem(DEMO_KEY, demoOrg || "workframe")); location.href = "index.html"; return; }
      const { error } = await client().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/index.html", queryParams: { prompt: "select_account" } }
      });
      if (error) throw new Error(error.message);
    },

    async signOut() {
      if (DEMO) { safe(() => localStorage.removeItem(DEMO_KEY)); return; }
      try { await client().auth.signOut(); } catch (e) {}
      clearStorage();
    },

    demoSwitch(org) { safe(() => localStorage.setItem(DEMO_KEY, org)); location.reload(); }
  };
})();
