/*
 * Data layer. The app talks to one object, PortalStore, with the same methods in both modes:
 *   load()                    → { table: rows[] } for every table
 *   subscribe(onChange)       → onChange(table, rows) whenever a table changes
 *   insert(table, row) · update(table, id, patch) · remove(table, id)
 *   upload(file, path)        → { path, url? }
 *   fileUrl(fileRow)          → a URL the browser can open or render
 *   purge()                   → forget everything in memory (on sign-out)
 * Demo mode loads assets/js/demo-data.js on demand; it is never loaded in production.
 */
(function () {
  const cfg = window.PORTAL_CONFIG;
  const TABLES = ["programme", "tasks", "versions", "task_files", "comments", "task_notes", "weekly", "activity"];
  const CHILDREN = ["versions", "task_files", "comments", "task_notes"];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });

  /* ------------------------------------------------------------------ demo */
  const DEMO_KEY = "yekum-portal-demo-data-v1";
  function DemoStore() {
    let data = null; const listeners = [];
    const save = () => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(data)); } catch (e) {} };
    const emit = (t) => listeners.forEach((fn) => fn(t, data[t]));
    return {
      mode: "demo",
      async load() {
        try { const raw = localStorage.getItem(DEMO_KEY); if (raw) data = JSON.parse(raw); } catch (e) {}
        if (!data) { await loadScript("assets/js/demo-data.js?v=1"); data = window.PORTAL_DEMO(); save(); }
        TABLES.forEach((t) => { data[t] = data[t] || []; });
        return data;
      },
      subscribe(fn) { listeners.push(fn); },
      async insert(t, row) { row = Object.assign({ id: uid() }, row); data[t] = t === "activity" ? [row, ...data[t]] : [...data[t], row]; save(); emit(t); return row; },
      async update(t, id, patch) { data[t] = data[t].map((r) => (r.id === id ? Object.assign({}, r, patch) : r)); save(); emit(t); },
      async remove(t, id) {
        data[t] = data[t].filter((r) => r.id !== id);
        if (t === "tasks") CHILDREN.forEach((x) => { data[x] = data[x].filter((r) => r.task_id !== id); emit(x); });
        if (t === "comments") data.comments = data.comments.filter((r) => r.parent_id !== id);
        save(); emit(t);
      },
      async upload(file) { return { path: "local/" + file.name, url: URL.createObjectURL(file) }; },
      async fileUrl(f) { return f.url; },
      reset() { try { localStorage.removeItem(DEMO_KEY); } catch (e) {} location.reload(); },
      async startEmpty() {
        await loadScript("assets/js/demo-data.js?v=1");
        const d = window.PORTAL_DEMO();
        data = { programme: [Object.assign(d.programme[0], { tracks: [], kickoff: null, standing: "", last_client_update: null })], weekly: d.weekly.map((w) => Object.assign(w, { focus: "", sent_at: null, note: "" })) };
        TABLES.forEach((t) => { data[t] = data[t] || []; }); save(); location.reload();
      },
      purge() { data = null; }
    };
  }

  /* -------------------------------------------------------------- supabase */
  function SupabaseStore() {
    const sb = window.PortalAuth.client();
    let data = {}; const listeners = [];
    const emit = (t) => listeners.forEach((fn) => fn(t, data[t]));
    const order = { tasks: ["ord", true], activity: ["at", false], comments: ["created_at", true], versions: ["version", true], task_notes: ["created_at", false] };
    async function fetchTable(t) {
      let q = sb.from(t).select("*");
      if (order[t]) q = q.order(order[t][0], { ascending: order[t][1] });
      if (t === "activity") q = q.limit(400);
      const { data: rows, error } = await q;
      if (error) throw new Error(t + ": " + error.message);
      data[t] = rows || [];
    }
    const prepend = (t) => t === "activity" || t === "task_notes";
    let channel = null;
    return {
      mode: "supabase",
      async load() { await Promise.all(TABLES.map(fetchTable)); return data; },
      subscribe(fn) {
        listeners.push(fn);
        if (channel) return;
        channel = sb.channel("portal").on("postgres_changes", { event: "*", schema: "public" }, (p) => {
          const t = p.table; if (!TABLES.includes(t)) return;
          const rows = data[t] || [];
          if (p.eventType === "DELETE") {
            data[t] = rows.filter((r) => r.id !== p.old.id);
            if (t === "tasks") CHILDREN.forEach((x) => { data[x] = (data[x] || []).filter((r) => r.task_id !== p.old.id); emit(x); });
          } else if (rows.some((r) => r.id === p.new.id)) data[t] = rows.map((r) => (r.id === p.new.id ? p.new : r));
          else data[t] = prepend(t) ? [p.new, ...rows] : [...rows, p.new];
          emit(t);
        }).subscribe();
      },
      async insert(t, row) {
        const { data: r, error } = await sb.from(t).insert(row).select().single();
        if (error) throw new Error(error.message);
        if (!data[t].some((x) => x.id === r.id)) { data[t] = prepend(t) ? [r, ...data[t]] : [...data[t], r]; emit(t); }
        return r;
      },
      async update(t, id, patch) {
        const prev = data[t];
        data[t] = data[t].map((r) => (r.id === id ? Object.assign({}, r, patch) : r)); emit(t); // optimistic
        const { error } = await sb.from(t).update(patch).eq("id", id);
        if (error) { data[t] = prev; emit(t); throw new Error(error.message); }
      },
      async remove(t, id) {
        if (t === "tasks") {
          const paths = (data.task_files || []).filter((f) => f.task_id === id).map((f) => f.path);
          if (paths.length) await sb.storage.from(cfg.storageBucket).remove(paths);
        }
        const { error } = await sb.from(t).delete().eq("id", id);
        if (error) throw new Error(error.message);
        data[t] = data[t].filter((r) => r.id !== id);
        if (t === "tasks") CHILDREN.forEach((x) => { data[x] = (data[x] || []).filter((r) => r.task_id !== id); emit(x); });
        emit(t);
      },
      async upload(file, path) {
        const { error } = await sb.storage.from(cfg.storageBucket).upload(path, file, { upsert: false, contentType: file.type || undefined });
        if (error) throw new Error(error.message);
        return { path };
      },
      async fileUrl(f) {
        const { data: d, error } = await sb.storage.from(cfg.storageBucket).createSignedUrl(f.path, 3600);
        if (error) throw new Error(error.message);
        return d.signedUrl;
      },
      reset() {}, startEmpty() {},
      purge() { data = {}; if (channel) { sb.removeChannel(channel); channel = null; } }
    };
  }

  window.PortalStore = cfg.resolvedMode === "supabase" ? SupabaseStore() : DemoStore();
  window.PortalStore.uid = uid;
})();
