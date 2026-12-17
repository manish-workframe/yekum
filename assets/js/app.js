/* YEKUM × Workframe Delivery Portal — application. Depends on config.js, auth.js and store.js. */
(function () {
  "use strict";
  const cfg = window.PORTAL_CONFIG, store = window.PortalStore, auth = window.PortalAuth;
  const CLIENT = cfg.client.name, CONTACT = cfg.contactName, PARTNER = cfg.partner.name;
  const DEMO = cfg.resolvedMode === "demo";
  const DAY = 864e5;
  const ST = ["Not started", "In progress", "In review", "Changes requested", "Approved", "Done", "Blocked", "On hold"];
  const ST_PLAIN = ["Not started", "In progress", "Done", "Blocked", "On hold"];
  const DONE = new Set(["Approved", "Done"]);
  const WORKING = new Set(["In progress", "Changes requested", "Blocked"]);
  const STC = { "Not started": "mute", "In progress": "info", "In review": "gold", "Changes requested": "risk", Approved: "ok", Done: "ok", Blocked: "off", "On hold": "mute" };
  const HL = { ok: "On track", risk: "At risk", off: "Off track", done: "Complete", planned: "Pre-kickoff", hold: "On hold", upcoming: "Upcoming", empty: "No tasks yet" };
  const HC = { ok: "ok", risk: "risk", off: "off", done: "ok", planned: "mute", hold: "mute", upcoming: "mute", empty: "mute" };
  const VIEWS_LIST = ["overview", "workplan", "approvals", "updates"];
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  const NEW_TRACK = "+ New workstream…";

  const S = {
    d: {}, me: null, view: "overview", param: null,
    f: { track: "All", status: "All", attn: false, q: "", mode: "list" },
    sending: null, sendText: "", replyTo: null,
    pv: { task: null, version: null, file: null, page: 1, zoom: 1, pages: 0 },
    nt: { editing: null, title: "", body: "", pinned: false, confirmDel: null, expanded: {} },
    thumbs: {}, urls: {}, strips: {}, menu: false, err: null, editing: null
  };

  /* ---------------- helpers ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (v) => (/^https?:\/\//i.test(v || "") ? v : "");
  const short = (s, n) => { n = n || 96; s = String(s || ""); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s; };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const fmt = (d, o) => (d ? new Date(d).toLocaleDateString("en-GB", o || { day: "numeric", month: "short" }) : "—");
  const fmtD = (d) => fmt(d, { weekday: "short", day: "numeric", month: "short" });
  const fmtY = (d) => fmt(d, { day: "numeric", month: "short", year: "numeric" });
  const fmtT = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
  const ago = (iso) => { if (!iso) return "—"; const m = (Date.now() - new Date(iso)) / 6e4; if (m < 1) return "just now"; if (m < 60) return Math.round(m) + "m ago"; const hr = m / 60; if (hr < 24) return Math.round(hr) + "h ago"; const d = hr / 24; if (d < 7) return Math.round(d) + "d ago"; return fmt(iso); };
  const daysSince = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso)) / DAY)) : 0);
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
  const wkLbl = (s, e) => (s === e ? "W" + s : "W" + s + "–" + e);
  const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
  const pill = (c, t) => `<span class="pill ${c}">${h(t)}</span>`;
  const now = () => new Date().toISOString();
  const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : "");
  function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast._); toast._ = setTimeout(() => t.classList.remove("show"), 2600); }

  /* ---------------- data access ---------------- */
  const P = () => (S.d.programme && S.d.programme[0]) || {};
  const tasks = () => [...(S.d.tasks || [])].sort((a, b) => a.ord - b.ord);
  const task = (id) => (S.d.tasks || []).find((t) => t.id === id);
  const versionsOf = (id) => (S.d.versions || []).filter((v) => v.task_id === id).sort((a, b) => a.version - b.version);
  const versionRow = (id, n) => (S.d.versions || []).find((v) => v.task_id === id && v.version === n);
  const filesOf = (id, n) => (S.d.task_files || []).filter((f) => f.task_id === id && f.version === n);
  const commentsOf = (id) => (S.d.comments || []).filter((c) => c.task_id === id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const notesOf = (id) => (S.d.task_notes || []).filter((n) => n.task_id === id).sort((a, b) => (b.pinned - a.pinned) || String(b.created_at).localeCompare(String(a.created_at)));
  const tracks = () => (P().tracks && P().tracks.length ? P().tracks : [...new Set(tasks().map((t) => t.track))].map((n) => ({ name: n })));
  const isClient = () => S.me && S.me.org === "client";
  const isWF = () => S.me && S.me.org === "workframe";
  const actor = () => (isClient() ? S.me.name : S.me.name === PARTNER ? PARTNER : PARTNER + " · " + S.me.name);
  const actorFull = (name, org) => (org === "client" && name !== CLIENT ? name + " · " + CLIENT : name);
  const pctOf = (t) => (DONE.has(t.status) ? 100 : Math.max(0, Math.min(100, +t.pct || 0)));
  const isPdf = (f) => f && (/pdf/i.test(f.mime || "") || /\.pdf$/i.test(f.name));
  const isImg = (f) => f && (/^image\//i.test(f.mime || "") || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name));
  const ext = (f) => (f.name.split(".").pop() || "").toUpperCase();
  const needsAppr = (t) => !!t.needs_approval;

  /* ---------------- programme calendar & health ---------------- */
  const K = () => { const k = P().kickoff; if (!k) return null; const d = new Date(k + "T00:00:00"); return isNaN(d) ? null : d; };
  const wkStart = (n) => { const k = K(); return k ? new Date(k.getTime() + (n - 1) * 7 * DAY) : null; };
  const wkEnd = (n) => { const k = K(); return k ? new Date(k.getTime() + (n * 7 - 1) * DAY) : null; };
  const curWeek = () => { const k = K(); return k ? Math.floor((today() - k) / DAY / 7) + 1 : 0; };
  const dueTxt = (n) => (K() ? fmtD(wkEnd(n)) : "W" + n);
  const depsOpen = (t) => (t.deps || []).filter((d) => { const x = task(d); return x && !DONE.has(x.status); });
  const stale = (t) => WORKING.has(t.status) && t.status !== "Blocked" && daysSince(t.updated_at) >= cfg.staleAfterDays;
  function health(t) {
    if (DONE.has(t.status)) return "done";
    if (t.status === "On hold") return "hold";
    if (!K()) return t.status === "Blocked" ? "off" : "planned";
    const n = today(), due = wkEnd(t.end_wk), start = wkStart(t.start_wk), left = (due - n) / DAY;
    if (t.status === "Blocked" || n > due) return "off";
    if (t.status === "Changes requested") return "risk";
    if (t.status === "Not started" && n >= start && left <= 7) return "risk";
    if (left <= 3 && pctOf(t) < 75 && t.status !== "In review") return "risk";
    if (t.status !== "Not started" && depsOpen(t).length) return "risk";
    if (t.status === "Not started" && n < start) return "upcoming";
    return "ok";
  }
  function rollup(list) {
    if (!list.length) return "empty";
    if (list.every((t) => DONE.has(t.status))) return "done";
    if (!K()) return "planned";
    const hs = list.map(health), c = (x) => hs.filter((y) => y === x).length;
    if (list.some((t) => t.priority === "P1" && health(t) === "off") || c("off") >= 3) return "off";
    if (c("off") || c("risk")) return "risk";
    return "ok";
  }
  function planPct() {
    if (!K() || !tasks().length) return 0; const n = today();
    return avg(tasks().map((t) => { const s = wkStart(t.start_wk), e = wkEnd(t.end_wk); if (n < s) return 0; if (n > e) return 100; return Math.round(((n - s) / DAY + 1) / ((e - s) / DAY + 1) * 100); }));
  }
  const inReview = () => tasks().filter((t) => needsAppr(t) && t.status === "In review").sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)));
  const deliveredRecent = () => tasks().filter((t) => DONE.has(t.status) && t.completed_at && Date.now() - new Date(t.completed_at) < 7 * DAY).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)));
  const comingUp = () => tasks().filter((t) => !DONE.has(t.status)).sort((a, b) => a.end_wk - b.end_wk || (a.priority > b.priority ? 1 : -1) || a.ord - b.ord).slice(0, 5);

  /* ---------------- pdf.js (loaded only when a PDF is shown) ---------------- */
  let pdfReady = null;
  function loadPdf() {
    if (window.pdfjsLib) return Promise.resolve();
    if (!pdfReady) pdfReady = new Promise((res, rej) => {
      const add = (src) => new Promise((r, j) => { const s = document.createElement("script"); s.src = src; s.onload = r; s.onerror = j; document.head.appendChild(s); });
      add(PDFJS + "pdf.min.js").then(() => add(PDFJS + "pdf.worker.min.js")).then(res, () => rej(new Error("PDF viewer could not load")));
    });
    return pdfReady;
  }
  function urlOf(f) {
    if (!f) return null;
    if (f.url) return f.url;
    if (S.urls[f.id]) return S.urls[f.id];
    if (S.urls[f.id] !== null) { S.urls[f.id] = null; store.fileUrl(f).then((u) => { S.urls[f.id] = u; schedule(); }).catch(() => {}); }
    return null;
  }
  const docs = new Map();
  async function pdfDoc(url) {
    await loadPdf();
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
    if (!docs.has(url)) docs.set(url, window.pdfjsLib.getDocument({ url, isEvalSupported: false }).promise);
    return docs.get(url);
  }
  async function renderPdf(url, n, width) {
    const doc = await pdfDoc(url); const pg = await doc.getPage(n);
    const base = pg.getViewport({ scale: 1 }); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = pg.getViewport({ scale: (width / base.width) * dpr });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    c.style.width = width + "px";
    return c;
  }
  function thumbFor(f) {
    if (S.thumbs[f.id]) return;
    S.thumbs[f.id] = "pending";
    const url = urlOf(f); if (!url) { S.thumbs[f.id] = null; return; }
    renderPdf(url, 1, 224).then((c) => { S.thumbs[f.id] = c.toDataURL("image/jpeg", 0.86); schedule(); }).catch(() => { S.thumbs[f.id] = "fail"; });
  }
  function thumbHtml(f) {
    if (!f) return `<span class="ph">No file yet</span>`;
    const u = urlOf(f);
    if (isImg(f) && u) return `<img src="${h(u)}" alt="" loading="lazy"><span class="ft">${h(ext(f))}</span>`;
    if (isPdf(f)) { const t = S.thumbs[f.id]; if (t && t.startsWith("data:")) return `<img src="${t}" alt=""><span class="ft">PDF</span>`; return `<span class="ph" data-pdfthumb="${h(f.id)}">PDF</span>`; }
    return `<span class="ph">${h(ext(f))}</span>`;
  }

  /* ---------------- writes ---------------- */
  async function guard(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { console.error(e); toast("Could not save: " + (e.message || "check your connection")); return false; } }
  const logAct = (ref, text, kind) => store.insert("activity", { id: store.uid(), at: now(), ref, actor: actor(), org: S.me.org, text, kind: kind || "task" }).catch(() => {});

  async function approve(id, note) {
    const t = task(id); if (!t || !isClient()) return;
    const v = versionRow(id, t.version);
    await guard(async () => {
      if (v) await store.update("versions", v.id, { outcome: "approved", review_note: note || "", reviewed_by: actorFull(S.me.name, "client"), reviewed_at: now() });
      await store.update("tasks", id, { status: "Approved", pct: 100, completed_at: now(), review_note: note || "", updated_at: now(), updated_by: actorFull(S.me.name, "client") });
      await logAct(id, "Approved v" + (t.version || 1) + (note ? ": " + short(note, 80) : ""), "approval");
    }, id + " approved");
    S.sending = null; S.sendText = ""; schedule();
  }
  async function sendBack(id, note) {
    const t = task(id); if (!t || !isClient()) return false;
    if (!note || !note.trim()) { toast("Add a note so " + PARTNER + " knows what to change."); return false; }
    const v = versionRow(id, t.version);
    const ok = await guard(async () => {
      if (v) await store.update("versions", v.id, { outcome: "changes", review_note: note, reviewed_by: actorFull(S.me.name, "client"), reviewed_at: now() });
      await store.update("tasks", id, { status: "Changes requested", review_note: note, updated_at: now(), updated_by: actorFull(S.me.name, "client") });
      await store.insert("comments", { id: store.uid(), task_id: id, version: t.version, author: S.me.name, org: "client", body: note, page: null, resolved: false, parent_id: null, created_at: now() });
      await logAct(id, "Sent back v" + t.version + ": " + short(note, 90), "approval");
    }, "Sent back to " + PARTNER);
    if (ok) { S.sending = null; S.sendText = ""; schedule(); }
    return ok;
  }
  async function uploadFiles(id, fileList) {
    const t = task(id); const n = needsAppr(t) ? (t.version || 0) + 1 : 1;
    for (const file of fileList) {
      if (file.size > 50 * 1024 * 1024) { toast(file.name + " is over 50 MB."); continue; }
      await guard(async () => {
        const path = `${id}/v${n}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
        const up = await store.upload(file, path);
        const row = { id: store.uid(), task_id: id, version: n, name: file.name, mime: file.type || "", size: file.size, path: up.path, uploaded_by: actor(), uploaded_at: now() };
        if (up.url) row.url = up.url;
        await store.insert("task_files", row);
        if (!needsAppr(t)) await logAct(id, "Shared file: " + file.name);
      }, "Uploaded " + file.name);
    }
    S.pv.version = n; S.pv.file = null; S.pv.page = 1; schedule();
  }
  async function submitVersion(id) {
    const t = task(id); const n = (t.version || 0) + 1;
    const files = filesOf(id, n); const summary = ($("#vSummary") || {}).value || "";
    if (!files.length && !safeUrl(t.evidence)) { toast("Upload the deliverable (or add a link) before submitting."); return; }
    if (!summary.trim()) { toast("Add a one-line summary of what changed."); $("#vSummary") && $("#vSummary").focus(); return; }
    const ok = await guard(async () => {
      await store.insert("versions", { id: id + "-v" + n, task_id: id, version: n, submitted_at: now(), submitted_by: actor(), summary: summary.trim(), outcome: "pending" });
      await store.update("tasks", id, { status: "In review", version: n, submitted_at: now(), pct: Math.max(pctOf(t), 90), review_note: "", updated_at: now(), updated_by: actor() });
      await logAct(id, "Submitted v" + n + " for approval", "approval");
    }, "Version " + n + " sent to " + CONTACT + " for approval");
    if (ok) { S.pv.version = n; const el = $("#vSummary"); if (el) el.value = ""; }
  }
  async function markDone(id) {
    if (await guard(async () => { await store.update("tasks", id, { status: "Done", pct: 100, completed_at: now(), updated_at: now(), updated_by: actor() }); await logAct(id, "Marked done"); }, id + " marked done")) closeDrawer();
  }
  async function postComment(id) {
    const body = ($("#cmBody") || {}).value || ""; if (!body.trim()) { toast("Write a comment first."); return; }
    const t = task(id); const pin = $("#cmPin") && $("#cmPin").checked ? S.pv.page : null;
    const ok = await guard(async () => {
      await store.insert("comments", { id: store.uid(), task_id: id, version: S.pv.version || t.version || 1, author: actor(), org: S.me.org, body: body.trim(), page: pin, resolved: false, parent_id: S.replyTo, created_at: now() });
      await logAct(id, "Commented" + (pin ? " on page " + pin : "") + ": “" + short(body, 70) + "”", "comment");
    }, "Comment posted");
    if (ok) { $("#cmBody").value = ""; S.replyTo = null; schedule(); }
  }
  async function saveNote(id) {
    const n = S.nt; if (!n.body.trim()) { toast("Write the note first."); return; }
    const isNew = n.editing === "new";
    const ok = await guard(async () => {
      if (isNew) await store.insert("task_notes", { id: store.uid(), task_id: id, title: n.title.trim(), body: n.body.trim(), pinned: !!n.pinned, created_by: actor(), created_at: now(), updated_by: null, updated_at: null });
      else await store.update("task_notes", n.editing, { title: n.title.trim(), body: n.body.trim(), pinned: !!n.pinned, updated_by: actor(), updated_at: now() });
      await logAct(id, isNew ? "Added a note" : "Edited a note", "note");
    }, isNew ? "Note added" : "Note saved");
    if (ok) { S.nt = Object.assign(S.nt, { editing: null, title: "", body: "", pinned: false }); schedule(); }
  }

  /* ---------------- render loop ---------------- */
  let raf = 0; const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  let shellKey = null;
  function route() {
    const raw = (location.hash || "#overview").slice(1);
    if (raw.startsWith("task-")) { S.view = "task"; S.param = raw.slice(5); }
    else if (raw === "decisions" || raw === "changes") { location.replace("#overview"); return; }
    else { S.view = VIEWS_LIST.includes(raw) ? raw : "overview"; S.param = null; }
    shellKey = null; closeDrawer(); render(); window.scrollTo(0, 0);
  }
  function render() {
    renderBand();
    const v = $("#view");
    if (S.err) { v.innerHTML = `<div class="card skel"><b>The portal could not load</b>${h(S.err)}</div>`; shellKey = null; return; }
    if (!S.d.tasks) return;
    const V = VIEWS[S.view]; const key = S.view + ":" + (S.param || "") + ":" + S.me.org;
    if (S.view === "task" && !task(S.param)) { v.innerHTML = `<div class="card skel"><b>Task not found</b><a href="#workplan">Back to the workplan</a></div>`; shellKey = null; return; }
    // keep focus and caret across re-renders
    const ae = document.activeElement, focusId = ae && ae.id && v.contains(ae) ? ae.id : null, sel = focusId && "selectionStart" in ae ? [ae.selectionStart, ae.selectionEnd] : null;
    if (shellKey !== key) { v.innerHTML = V.shell(); v.classList.remove("view-enter"); void v.offsetWidth; v.classList.add("view-enter"); shellKey = key; v.querySelectorAll("[data-r]").forEach((el) => (el._html = null)); bindShell(); }
    for (const [k, fn] of Object.entries(V.regions)) {
      const el = v.querySelector(`[data-r="${k}"]`); if (!el) continue;
      const html = fn(); if (el._html !== html) { el.innerHTML = html; el._html = html; }
    }
    if (focusId && document.activeElement !== document.getElementById(focusId)) { const el = document.getElementById(focusId); if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    afterRender();
  }
  function afterRender() {
    document.querySelectorAll("[data-pdfthumb]").forEach((el) => { const f = (S.d.task_files || []).find((x) => x.id === el.dataset.pdfthumb); if (f) thumbFor(f); });
    if (S.view === "task") drawViewer();
  }

  /* ---------------- band ---------------- */
  function renderBand() {
    const k = K(), cw = curWeek(), p = P();
    const overall = S.d.tasks ? rollup(tasks()) : "planned";
    $("#pTitle").textContent = p.title || cfg.portalTitle;
    $("#bandMeta").innerHTML = `<span>As of <b>${fmtD(today())} ${today().getFullYear()}</b></span><span>${k ? "Kickoff <b>" + fmtY(k) + "</b>" : "<b>Kickoff date not set</b>"}</span><span>Last client update <b>${p.last_client_update ? fmtD(p.last_client_update) : "Not yet sent"}</b></span>`;
    const wkTxt = !k ? "Kickoff not set" : cw < 1 ? "Starts " + fmtD(k) : cw > 12 ? "Programme complete" : `<b>Week ${cw}</b> of 12 · ${fmt(wkStart(cw))}–${fmt(wkEnd(cw))}`;
    let cells = "", lbl = "";
    for (let i = 1; i <= 12; i++) { cells += `<span class="${i < cw ? "past" : i === cw ? "now" : ""}" title="Week ${i}${k ? " · " + fmt(wkStart(i)) + " – " + fmt(wkEnd(i)) : ""}"></span>`; lbl += `<span>${i}</span>`; }
    $("#meter").innerHTML = `<div class="meter-cap"><span>${wkTxt}</span>${pill(HC[overall], overall === "planned" ? "Pre-kickoff" : HL[overall])}</div><div class="meter-row">${cells}</div><div class="meter-lbl">${lbl}</div>`;
    const ap = S.d.tasks ? (isClient() ? inReview().length : tasks().filter((t) => t.status === "Changes requested").length) : 0;
    const b = $("#apBadge"); b.hidden = !ap; b.textContent = ap;
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-current", t.dataset.v === S.view || (S.view === "task" && t.dataset.v === "workplan") ? "page" : "false"));
  }
  function renderUser() {
    const me = S.me;
    $("#userChip").innerHTML = `<span class="av ${me.org}">${h(me.name.slice(0, 1))}</span><span class="nm">${h(me.name)}<span>${me.org === "client" ? (me.name === CLIENT ? "Client" : CLIENT) : (me.name === PARTNER ? "Delivery partner" : PARTNER)}${me.title && me.name !== PARTNER && me.title !== CLIENT ? " · " + h(me.title) : ""}</span></span>`;
    $("#digestNote").textContent = "Weekly digest: " + (me.org === "client" ? cfg.digest.client : cfg.digest.workframe);
    $("#demoRibbon").hidden = !DEMO;
    $("#userMenu").innerHTML =
      (DEMO ? `<div class="lbl eyebrow">Demo · view as</div><button data-act="as" data-org="client">${h(CONTACT)} · ${h(CLIENT)}${isClient() ? " ✓" : ""}</button><button data-act="as" data-org="workframe">${PARTNER}${isWF() ? " ✓" : ""}</button><button data-act="resetDemo">Reset to sample plan</button><button data-act="emptyDemo">Start with an empty plan</button><hr>` : "") +
      (isWF() ? `<button data-act="settings">Programme settings</button>` : "") +
      `<button data-act="help">Keyboard shortcuts</button><button data-act="signout">Sign out</button>`;
  }

  /* ---------------- shared bits ---------------- */
  function progBar(list) {
    const n = list.length || 1, d = list.filter((t) => DONE.has(t.status)).length;
    const part = list.filter((t) => !DONE.has(t.status)).reduce((a, t) => a + pctOf(t), 0) / 100;
    return `<div class="prog"><span class="track"><i style="width:${(d / n) * 100}%;background:var(--mint)"></i><i style="width:${(part / n) * 100}%;background:rgba(191,243,218,.35)"></i></span><b>${avg(list.map(pctOf))}%</b></div>`;
  }
  function feedHtml(list) {
    if (!list.length) return `<div class="empty">No activity yet. Every update, approval and comment is recorded here.</div>`;
    return `<div class="feed">${list.map((a) => `<div class="ev"><span class="mono">${h(a.ref || "")}</span><span><b>${h(actorFull(a.actor, a.org))}</b> ${h(lowerFirst(a.text))}</span><span class="w">${ago(a.at)}</span></div>`).join("")}</div>`;
  }
  const feedAll = (n) => (S.d.activity || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, n);
  function waitPill(t) { const w = daysSince(t.submitted_at); return pill(w > cfg.approvalTargetDays ? "risk" : "mute", "Waiting " + plural(w, "day")); }
  function apprCard(t) {
    const n = t.version || 1, f = filesOf(t.id, n)[0], v = versionRow(t.id, n), cm = commentsOf(t.id).length, sending = S.sending === t.id;
    const prev = versionRow(t.id, n - 1);
    const desc = `Submitted by ${h(v ? v.submitted_by : PARTNER)} on ${fmtD(t.submitted_at)}.${v && v.summary ? " " + h(v.summary) : ""}${prev && prev.outcome === "changes" ? ` <span class="muted">v${n - 1} was sent back.</span>` : ""}`;
    let acts;
    if (sending) acts = `<label class="flabel" for="sb-${h(t.id)}" style="color:var(--risk);margin-top:4px">Send back · what needs to change</label><textarea class="input" id="sb-${h(t.id)}" data-sendtext rows="2" style="border-color:var(--risk-line)">${h(S.sendText)}</textarea><div class="acts"><button class="btn backsolid" data-act="sendBackGo" data-id="${h(t.id)}">Send back to ${PARTNER}</button><button class="btn ghost" data-act="sendBackCancel">Cancel</button></div>`;
    else if (isClient()) acts = `<div class="acts"><button class="btn primary" data-act="approve" data-id="${h(t.id)}">Approve v${n}</button><button class="btn back" data-act="sendBack" data-id="${h(t.id)}">Send back</button><a class="btn ghost" href="#task-${h(t.id)}">Review with preview${cm ? " · " + plural(cm, "comment") : ""}</a></div>`;
    else acts = `<div class="acts"><span class="small muted">Waiting on ${h(CONTACT)}.</span><a class="btn ghost" href="#task-${h(t.id)}">Open${cm ? " · " + plural(cm, "comment") : ""}</a></div>`;
    return `<article class="appr${sending ? " sending" : ""}"><a class="thumb" href="#task-${h(t.id)}" aria-label="Open ${h(t.id)} preview">${thumbHtml(f)}</a><div class="bd"><div class="meta"><span class="mono">${h(t.id)}</span>${pill("gold", "Version " + n)}${waitPill(t)}<span class="small muted">${h(t.track)} · due ${dueTxt(t.end_wk)}</span></div><a class="ttl" href="#task-${h(t.id)}">${h(t.title)}</a><div class="desc">${desc}</div>${acts}</div></article>`;
  }
  function taskRow(t, meta) { return `<div class="lrow" data-go="#task-${h(t.id)}" tabindex="0"><span class="mono id">${h(t.id)}</span><span class="t">${h(short(t.title, 74))}</span><span class="m">${meta}</span></div>`; }

  /* ---------------- OVERVIEW ---------------- */
  function autoSummary() {
    if (!tasks().length) return `The plan is being set up. ${PARTNER} adds tasks from the Workplan; progress, approvals and reminders start from there.`;
    if (!K()) return `The programme is set up and waiting for a kickoff date. Once it is set, every due date and on-track signal follows from it.`;
    const groups = { ok: [], risk: [], off: [], done: [], planned: [], empty: [] };
    tracks().forEach((tr) => groups[rollup(tasks().filter((t) => t.track === tr.name))].push(tr));
    const join = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
    let s = "";
    if (groups.ok.length) s += join(groups.ok.map((t) => t.name)) + (groups.ok.length > 1 ? " are" : " is") + " on track. ";
    if (groups.done.length) s += join(groups.done.map((t) => t.name)) + " complete. ";
    [...groups.off, ...groups.risk].forEach((tr) => {
      const blocked = tasks().find((t) => t.track === tr.name && t.status === "Blocked");
      s += `${tr.name} is ${groups.off.includes(tr) ? "off track" : "at risk"}${blocked && blocked.note ? ": " + lowerFirst(short(blocked.note, 90)).replace(/\.$/, "") : ""}. `;
    });
    const r = inReview().length;
    s += r ? `${plural(r, "deliverable")} ${r === 1 ? "is" : "are"} waiting on ${CONTACT}.` : `Nothing is waiting on ${CONTACT}.`;
    return s;
  }
  const summaryText = () => (P().standing && P().standing.trim() ? P().standing.trim() : autoSummary());
  const OV = {
    shell: () => `
      <section class="card standing" data-r="standing"></section>
      <section class="kpis" data-r="kpis"></section>
      <div class="split">
        <div class="main"><section class="card"><div class="card-h"><h2 data-r="apprTitle"></h2><span class="sub">Oldest first${isClient() ? " · approve in one click or send back with a note" : ""}</span></div><div data-r="appr"></div></section></div>
        <div class="side">
          <section class="card"><div class="card-h"><h2>Delivered this week</h2><span class="sub">Approved or done</span></div><div class="card-b" data-r="deliv"></div></section>
          <section class="card"><div class="card-h"><h2>Coming up</h2><a class="sub" href="#workplan">Workplan</a></div><div class="card-b" data-r="next"></div></section>
        </div>
      </div>
      <section class="streams" data-r="streams"></section>
      <section class="card"><div class="card-h"><h2>Latest activity</h2><a class="sub" href="#updates">Full audit trail</a></div><div class="card-b" data-r="feed"></div></section>`,
    regions: {
      standing: () => {
        const own = P().standing && P().standing.trim();
        return `<div><div class="eyebrow">Where the programme stands${own ? "" : " · <span style=\"letter-spacing:.04em;text-transform:none\">automatic summary</span>"}</div><p>${h(summaryText())}</p>${own && P().standing_updated_at ? `<div class="by">Updated by ${h(P().standing_updated_by || PARTNER)} · ${fmtD(P().standing_updated_at)}</div>` : ""}</div><div class="acts">${isWF() ? '<button class="btn sm" data-act="editStanding">Edit</button>' : ""}<a class="btn sm" href="#updates">This week's note</a></div>`;
      },
      kpis: () => {
        const T = tasks(), p = avg(T.map(pctOf)), pl = planPct(), done = T.filter((t) => DONE.has(t.status)).length;
        const r = inReview().length, off = T.filter((t) => health(t) === "off").length;
        return `<div class="kpi"><span class="eyebrow">Programme complete</span><span class="v">${p}<small>%</small></span><span class="bar"><i style="width:${p}%"></i>${K() && T.length ? `<b style="left:calc(${pl}% - 1px)" title="Plan ${pl}%"></b>` : ""}</span><span class="d">${done} of ${T.length} complete${K() && T.length ? " · plan " + pl + "%" : ""}</span></div>
        <div class="kpi ${r ? "warn" : ""}"><span class="eyebrow">Awaiting ${h(CONTACT)}</span><span class="v">${r}</span><span class="d">Deliverables to approve</span></div>
        <div class="kpi"><span class="eyebrow">In motion</span><span class="v">${T.filter((t) => t.status === "In progress" || t.status === "Changes requested").length}</span><span class="d">Being worked by ${PARTNER}</span></div>
        <div class="kpi ${off ? "alert" : ""}"><span class="eyebrow">Off track</span><span class="v">${off}</span><span class="d">Past due or blocked</span></div>`;
      },
      apprTitle: () => (isClient() ? "Awaiting your approval" : `Awaiting ${h(CONTACT)}'s approval`),
      appr: () => { const L = inReview(); return L.length ? L.map(apprCard).join("") : `<div class="card-b"><div class="empty">Nothing is waiting for approval right now.</div></div>`; },
      deliv: () => { const L = deliveredRecent(); return L.length ? L.map((t) => taskRow(t, `${pill("ok", t.status === "Approved" ? "Approved v" + (t.version || 1) : "Done")}<span>${fmtD(t.completed_at)}</span>`)).join("") : `<div class="empty">Nothing completed in the last 7 days.</div>`; },
      next: () => { const L = comingUp(); return L.length ? L.map((t) => taskRow(t, `${pill(HC[health(t)], HL[health(t)])}<span>due ${dueTxt(t.end_wk)}</span>${needsAppr(t) ? '<span class="tag needs">Approval</span>' : ""}`)).join("") : `<div class="empty">No open tasks.</div>`; },
      streams: () => tracks().map((tr) => {
        const L = tasks().filter((t) => t.track === tr.name), r = rollup(L);
        const blocked = L.find((t) => t.status === "Blocked");
        const next = L.filter((t) => !DONE.has(t.status)).sort((a, b) => a.end_wk - b.end_wk || a.ord - b.ord)[0];
        const c = (fn) => L.filter(fn).length;
        const nx = !L.length ? `<span class="eyebrow">Status</span><span>No tasks yet${isWF() ? ` · <a href="#workplan" data-act="newTaskIn" data-v="${h(tr.name)}">Add the first one</a>` : ""}</span>` : blocked ? `<span class="eyebrow">What would unblock it</span><span>${h(blocked.id)}: ${h(short(blocked.note || "Blocked", 90))}</span>` : next ? `<span class="eyebrow">Next</span><span><a href="#task-${h(next.id)}">${h(next.id)}</a> ${h(short(next.title, 70))} · ${dueTxt(next.end_wk)}</span>` : `<span class="eyebrow">Status</span><span>All tasks complete</span>`;
        return `<article class="card stream"><div class="hd"><h3>${h(tr.name)}</h3>${pill(HC[r], HL[r])}</div>${tr.outcome ? `<p>${h(tr.outcome)}</p>` : ""}${progBar(L)}<div class="cts">${c((t) => DONE.has(t.status))} complete · ${c((t) => WORKING.has(t.status))} active · ${c((t) => t.status === "In review")} in review · ${L.length} total</div><div class="nx">${nx}</div></article>`;
      }).join(""),
      feed: () => feedHtml(feedAll(6))
    }
  };

  /* ---------------- WORKPLAN ---------------- */
  function filtered() {
    const f = S.f, q = f.q.trim().toLowerCase();
    return tasks().filter((t) => (f.track === "All" || t.track === f.track) && (f.status === "All" || (f.status === "Open" ? !DONE.has(t.status) : t.status === f.status))
      && (!f.attn || ["off", "risk"].includes(health(t)) || stale(t) || t.status === "In review")
      && (!q || [t.id, t.title, t.lead, t.owner, t.note].join(" ").toLowerCase().includes(q)));
  }
  const WP = {
    shell: () => `<section class="card">
      <div class="card-h" style="border-bottom:0"><div><h2>Workplan</h2><div class="sub" style="margin-top:2px">${isWF() ? "Open a task to log progress, share files or submit it for approval. Press N for a new task." : "Open any task to see the latest version, its history and the discussion."}</div></div>${isWF() ? '<button class="btn primary sm" data-act="newTask">Add task</button>' : ""}</div>
      <div class="toolbar">
        <div class="seg" role="group" aria-label="Workstream">${["All", ...tracks().map((t) => t.name)].map((n) => `<button data-act="fTrack" data-v="${h(n)}" aria-pressed="${S.f.track === n}">${h(n)}</button>`).join("")}</div>
        <select class="select" id="fStatus" aria-label="Status" style="width:auto"><option value="All">All statuses</option><option value="Open"${S.f.status === "Open" ? " selected" : ""}>Open only</option>${ST.map((s) => `<option${S.f.status === s ? " selected" : ""}>${s}</option>`).join("")}</select>
        <label class="check"><input type="checkbox" id="fAttn"${S.f.attn ? " checked" : ""}> Needs attention</label>
        <input class="input search" id="fQ" type="search" placeholder="Search tasks, owners, notes  /" value="${h(S.f.q)}">
        <span class="spacer"></span>
        <div class="seg" role="group" aria-label="View"><button data-act="fMode" data-v="list" aria-pressed="${S.f.mode === "list"}">List</button><button data-act="fMode" data-v="timeline" aria-pressed="${S.f.mode === "timeline"}">Timeline</button></div>
      </div>
      <div data-r="body"></div></section>`,
    regions: { body: () => (S.f.mode === "timeline" ? timeline() : wpTable()) }
  };
  function wpTable() {
    const L = filtered();
    if (!tasks().length) return `<div class="skel"><b>No tasks yet</b>${isWF() ? 'Add the first task to start the plan. Workstreams are created as you go.<br><br><button class="btn primary" data-act="newTask">Add the first task</button>' : PARTNER + " has not added the plan yet."}</div>`;
    if (!L.length) return `<div class="skel"><b>No tasks match</b>Clear a filter to see more of the plan.</div>`;
    let out = "";
    for (const tr of tracks()) {
      const G = L.filter((t) => t.track === tr.name); if (!G.length) continue;
      const all = tasks().filter((t) => t.track === tr.name), r = rollup(all);
      out += `<tr class="grp"><td colspan="8"><div class="grp-h"><b>${h(tr.name)}</b>${progBar(all)}${pill(HC[r], HL[r])}<span class="small muted">${G.length} shown</span></div></td></tr>`;
      out += G.map((t) => { const x = health(t), dO = depsOpen(t); return `<tr data-go="#task-${h(t.id)}" tabindex="0"><td class="mono">${h(t.id)}</td>
        <td><div class="t-title">${h(t.title)}</div>${t.note ? `<div class="t-note">${h(short(t.note, 140))}</div>` : ""}<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">${needsAppr(t) ? '<span class="tag needs">Approval</span>' : ""}${t.priority === "P1" ? '<span class="tag p1">P1</span>' : ""}${stale(t) ? `<span class="tag stale">No update in ${daysSince(t.updated_at)} days</span>` : ""}${dO.length && !DONE.has(t.status) ? `<span class="tag">Waiting on ${h(dO.slice(0, 3).join(", "))}</span>` : ""}${t.version ? `<span class="tag">v${t.version}</span>` : ""}</div></td>
        <td class="who-cell num">${wkLbl(t.start_wk, t.end_wk)}<br><span>${K() ? "Due " + fmt(wkEnd(t.end_wk)) : ""}</span></td>
        <td class="who-cell">${PARTNER} · ${h(t.lead || "—")}<br><span>${h(CLIENT)}: ${h(t.owner || "—")}</span></td>
        <td>${pill(STC[t.status] || "mute", t.status)}</td>
        <td><div class="mini"><span class="track"><i style="width:${pctOf(t)}%"></i></span><span class="num">${pctOf(t)}%</span></div></td>
        <td class="health"><span class="dot ${x}"></span>${HL[x]}</td>
        <td class="who-cell">${t.updated_at ? ago(t.updated_at) : "—"}<br><span>${h(t.updated_by || "")}</span></td></tr>`; }).join("");
    }
    return `<div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Task / deliverable</th><th>Weeks</th><th>Owners</th><th>Status</th><th>Progress</th><th>Health</th><th>Updated</th></tr></thead><tbody>${out}</tbody></table></div>`;
  }
  function timeline() {
    const L = filtered(), cw = curWeek();
    if (!L.length) return `<div class="skel"><b>No tasks to show</b>Add tasks or clear a filter.</div>`;
    let hd = `<div class="tl-row hd"><div style="text-align:left;padding-left:14px">Task</div>`;
    for (let i = 1; i <= 12; i++) hd += `<div class="${i === cw ? "cur" : ""}">W${i}${K() ? "<br>" + fmt(wkStart(i)) : ""}</div>`;
    hd += `</div>`;
    let rows = "";
    for (const tr of tracks()) {
      const G = L.filter((t) => t.track === tr.name); if (!G.length) continue;
      rows += `<div class="tl-row gp"><div class="lbl">${h(tr.name)}</div></div>`;
      rows += G.map((t) => { const x = health(t); const c = DONE.has(t.status) ? "ok" : x === "off" ? "off" : x === "risk" ? "risk" : t.status === "In review" ? "mint" : WORKING.has(t.status) ? "info" : "";
        return `<div class="tl-row"><a class="lbl" href="#task-${h(t.id)}"><span class="mono">${h(t.id)}</span>${h(t.title)}</a><a class="tl-bar ${c}" href="#task-${h(t.id)}" style="grid-column:${t.start_wk + 1} / ${t.end_wk + 2}" title="${h(t.id + " · " + t.status + " · " + pctOf(t) + "%")}" aria-label="${h(t.id + " " + t.status)}">${!DONE.has(t.status) && pctOf(t) ? `<i style="width:${pctOf(t)}%"></i>` : ""}</a></div>`; }).join("");
    }
    let line = "";
    if (K() && cw >= 1 && cw <= 12) { const frac = Math.max(0, Math.min(1, (today() - wkStart(1)) / DAY / 84)); line = `<div class="tl-today" style="left:calc(300px + (100% - 300px) * ${frac.toFixed(4)})"></div>`; }
    return `<div class="legend"><span><i style="background:var(--surface-3)"></i>Not started</span><span><i style="background:var(--info-bg);border-color:var(--info)"></i>In progress</span><span><i style="background:var(--mint-wash);border-color:var(--mint)"></i>Awaiting approval</span><span><i style="background:var(--risk-bg);border-color:var(--risk)"></i>At risk</span><span><i style="background:var(--off-bg);border-color:var(--off)"></i>Off track</span><span><i style="background:var(--ok);border-color:var(--ok)"></i>Complete</span>${line ? '<span><i style="background:var(--gold);width:3px;border:0"></i>Today</span>' : ""}</div>
      <div class="tbl-wrap"><div class="tl"><div class="tl-grid"><div></div>${"<div></div>".repeat(12)}</div>${hd}${rows}${line}</div></div>`;
  }

  /* ---------------- APPROVALS ---------------- */
  const AP = {
    shell: () => `
      <section class="card"><div class="card-h"><div><h2>${isClient() ? "Awaiting your approval" : "Awaiting " + h(CONTACT)}</h2><div class="sub" style="margin-top:2px">Only tasks marked for approval appear here. Every decision is recorded with the version, date and person.</div></div></div><div data-r="tasks"></div></section>
      <section class="card"><div class="card-h"><h2>Sent back for changes</h2><span class="sub">${PARTNER} is revising these</span></div><div class="card-b" data-r="back"></div></section>`,
    regions: {
      tasks: () => { const L = inReview(); return L.length ? L.map(apprCard).join("") : `<div class="card-b"><div class="empty">Nothing is waiting for approval.</div></div>`; },
      back: () => { const L = tasks().filter((t) => t.status === "Changes requested"); return L.length ? L.map((t) => taskRow(t, `${pill("risk", "v" + t.version + " sent back")}<span>${h(short(t.review_note, 110))}</span>`)).join("") : `<div class="empty">Nothing has been sent back.</div>`; }
    }
  };

  /* ---------------- WEEKLY UPDATES ---------------- */
  function clientNote() {
    const cw = curWeek(), T = tasks(), ov = rollup(T), sh = deliveredRecent();
    const moving = T.filter((t) => t.status === "In progress" || t.status === "Changes requested").sort((a, b) => (a.priority > b.priority ? 1 : -1) || a.end_wk - b.end_wk).slice(0, 4);
    const rev = inReview(), risks = T.filter((t) => health(t) === "off"), next = T.filter((t) => !DONE.has(t.status) && t.end_wk === cw + 1).slice(0, 4);
    const L = [`${CLIENT} × ${PARTNER} | ${cw >= 1 && cw <= 12 ? "Week " + cw + " of 12" : "Programme"} update · ${fmtY(today())}`, `Overall: ${HL[ov]} · ${avg(T.map(pctOf))}% complete${K() ? " (plan " + planPct() + "%)" : ""} · ${T.filter((t) => DONE.has(t.status)).length} of ${T.length} complete`, "", summaryText(), "", "Delivered"];
    sh.length ? sh.forEach((t) => L.push(`• ${t.id} ${short(t.title, 90)}`)) : L.push("• Nothing completed this week");
    L.push("", "In motion"); moving.length ? moving.forEach((t) => L.push(`• ${t.id} ${short(t.title, 90)} (${pctOf(t)}%)`)) : L.push("• —");
    L.push("", `Needed from ${CONTACT}`);
    rev.length ? rev.forEach((t) => L.push(`• Approve ${t.id} v${t.version}: ${short(t.title, 70)} (waiting ${plural(daysSince(t.submitted_at), "day")})`)) : L.push("• Nothing this week");
    if (risks.length) { L.push("", "Risks and blockers"); risks.slice(0, 4).forEach((t) => L.push(`• ${t.id} ${short(t.title, 70)}${t.note ? ": " + short(t.note, 80) : ""}`)); }
    L.push("", "Next week"); next.length ? next.forEach((t) => L.push(`• ${t.id} ${short(t.title, 90)}`)) : L.push("• Continue current priorities");
    return L.join("\n");
  }
  function digestPreview(aud) {
    const T = tasks(), cw = curWeek();
    if (aud === "workframe") {
      const waiting = inReview().filter((t) => daysSince(t.submitted_at) >= 3), st = T.filter(stale), bl = T.filter((t) => t.status === "Blocked"), due = T.filter((t) => !DONE.has(t.status) && t.end_wk === cw);
      return [`To: ${PARTNER} · ${cfg.digest.workframe}`, `Subject: Week ${cw} · ${plural(waiting.length, "item")} waiting on ${CONTACT}, ${plural(st.length, "task")} without an update`, "",
        `Waiting on ${CONTACT} over 3 days`, ...(waiting.length ? waiting.map((t) => `• ${t.id} ${short(t.title, 60)} · ${daysSince(t.submitted_at)} days`) : ["• Nothing"]), "",
        `Needs a ${PARTNER} update`, ...(st.length + bl.length ? [...st.map((t) => `• ${t.id} ${short(t.title, 60)} · no update in ${daysSince(t.updated_at)} days`), ...bl.map((t) => `• ${t.id} blocked: ${short(t.note, 60)}`)] : ["• Everything is current"]), "",
        "Due this week", ...(due.length ? due.map((t) => `• ${t.id} ${short(t.title, 60)}`) : ["• Nothing due"]), `• Weekly note to ${CONTACT} (Friday)`].join("\n");
    }
    return [`To: ${CONTACT}, ${CLIENT} · ${cfg.digest.client}`, `Subject: Your week with ${PARTNER} · ${deliveredRecent().length} delivered, ${inReview().length} to approve`, "",
      `Good morning${cfg.client.contact ? ", " + CONTACT : ""}.`, summaryText(), "", "Ready for your approval", ...(inReview().length ? inReview().map((t) => `• ${t.id} ${short(t.title, 60)} · v${t.version}`) : ["• Nothing waiting"]), "",
      "Delivered this week", ...(deliveredRecent().length ? deliveredRecent().map((t) => `• ${t.id} ${short(t.title, 60)}`) : ["• —"])].join("\n");
  }
  const UP = {
    shell: () => `
      <div class="split">
        <div class="main"><section class="card"><div class="card-h"><div><h2>This week's note to ${h(CONTACT)}</h2><div class="sub" style="margin-top:2px">Drafted live from the portal. Copy it into email or WhatsApp.</div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="copyNote">Copy note</button>${isWF() ? '<button class="btn sm primary" data-act="markSent">Mark as sent</button>' : ""}</div></div><div class="card-b" style="padding-top:16px"><pre class="note-text" id="draft" data-r="draft"></pre></div></section></div>
        <div class="side">
          <section class="card"><div class="card-h"><h2>Weekly reminders</h2><span class="sub">Sent automatically</span></div><div class="card-b" style="padding-top:10px">
            <div class="lrow" data-act="digest" data-v="workframe" tabindex="0"><span class="mono id">MON</span><span class="t">${PARTNER}: what is waiting and what needs an update</span><span class="m">${h(cfg.digest.workframe)} · preview</span></div>
            <div class="lrow" data-act="digest" data-v="client" tabindex="0"><span class="mono id">FRI</span><span class="t">${h(CONTACT)}: delivered and to approve</span><span class="m">${h(cfg.digest.client)} · preview</span></div>
          </div></section>
          <section class="card"><div class="card-h"><h2>Audit trail</h2><span class="sub">Newest first</span></div><div class="card-b" style="max-height:520px;overflow:auto" data-r="feed"></div></section>
        </div>
      </div>
      <section class="card"><div class="card-h"><h2>Weekly record</h2><span class="sub">Plan against what was sent each week</span></div><div data-r="weeks"></div></section>`,
    regions: {
      draft: () => h(clientNote()),
      feed: () => feedHtml(feedAll(80)),
      weeks: () => { const cw = curWeek(); const L = [...(S.d.weekly || [])].sort((a, b) => a.week - b.week);
        return `<div class="tbl-wrap"><table><thead><tr><th>Week</th><th>Planned focus</th><th>Delivered</th><th>Sent</th></tr></thead><tbody>${L.map((w) => `<tr data-act="openWk" data-id="${h(w.id)}" data-go="" tabindex="0"><td class="who-cell"><b class="mono" style="color:${w.week === cw ? "var(--gold)" : "inherit"}">W${w.week}</b><br><span>${K() ? fmt(wkStart(w.week)) + "–" + fmt(wkEnd(w.week)) : ""}</span></td><td style="max-width:420px">${w.focus ? h(w.focus) : '<span class="muted">—</span>'}</td><td class="small" style="max-width:320px;white-space:pre-line">${w.shipped ? h(short(w.shipped, 160)) : '<span class="muted">—</span>'}</td><td>${w.sent_at ? pill("ok", "Sent " + fmt(w.sent_at)) : w.week === cw ? pill("gold", "This week") : w.week < cw ? pill("risk", "Not sent") : pill("mute", "Upcoming")}</td></tr>`).join("")}</tbody></table></div>`; }
    }
  };

  /* ---------------- TASK PAGE ---------------- */
  function pvSync(t) {
    if (S.pv.task !== t.id) { S.pv = { task: t.id, version: null, file: null, page: 1, zoom: 1, pages: 0 }; S.nt = { editing: null, title: "", body: "", pinned: false, confirmDel: null, expanded: {} }; }
    if (!needsAppr(t)) S.pv.version = 1;
    else {
      const vs = [...new Set((S.d.task_files || []).filter((f) => f.task_id === t.id).map((f) => f.version))];
      if (S.pv.version == null || (!vs.includes(S.pv.version) && S.pv.version !== t.version)) S.pv.version = t.version || (vs.length ? Math.max(...vs) : 0);
    }
    const fs = filesOf(t.id, S.pv.version);
    if (!fs.find((f) => f.id === S.pv.file)) { S.pv.file = fs[0] ? fs[0].id : null; S.pv.page = 1; S.pv.pages = 0; }
    return fs;
  }
  const curFile = () => (S.d.task_files || []).find((f) => f.id === S.pv.file);
  const TK = {
    shell: () => { const t = task(S.param), A = needsAppr(t); return `
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#overview">Overview</a><span>/</span><a href="#workplan">Workplan</a><span>/</span><span>${h(t.track)}</span><span>/</span><span style="color:var(--ink)">${h(t.id)}</span></nav>
      <section class="card thead" data-r="head"></section>
      <div data-r="callout"></div>
      <div class="split">
        <div class="main">
          <section class="card viewer"><div class="vbar" data-r="vbar"></div><div data-r="stage"></div><div data-r="strip"></div></section>
          ${isWF() && A ? `<section class="card" data-r="prepWrap"></section>` : ""}
          ${isWF() && !A ? `<section class="card"><div class="card-h"><h2>Files</h2><span class="sub">Shared with ${h(CLIENT)} · this task does not need approval</span></div><div class="card-b" style="display:grid;gap:12px;padding-top:16px">
            <label class="drop" id="drop" for="fileIn">Drop files here or <u>choose files</u><br><span class="small muted">PDF, images, Office files · up to 50 MB each</span></label><input type="file" id="fileIn" multiple hidden>
            <div style="display:flex;gap:8px;flex-wrap:wrap" data-r="plainActs"></div></div></section>` : ""}
          <section class="card"><div class="card-h"><div><h2>Notes</h2><div class="sub" style="margin-top:2px">${isWF() ? "Visible to " + h(CLIENT) + " · only " + PARTNER + " can edit" : "Kept by " + PARTNER}</div></div>${isWF() ? '<button class="btn sm" data-act="noteNew">Add note</button>' : ""}</div><div class="notes" data-r="notes"></div></section>
          <section class="card" data-r="versionsWrap"></section>
        </div>
        <aside class="side"><section class="card" style="display:flex;flex-direction:column">
          <div class="card-h"><h2>Discussion</h2><span class="sub" data-r="cmCount"></span></div>
          <div class="thread" data-r="thread"></div>
          <div class="composer">
            <div data-r="replying"></div>
            <label for="cmBody" class="flabel">Add a comment</label>
            <textarea class="input" id="cmBody" rows="3" placeholder="Comment on this task"></textarea>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><label class="check" data-r="pinLbl"></label><button class="btn primary sm" data-act="postComment">Post comment</button></div>
          </div>
        </section>
        <section class="card"><div class="card-h"><h2>Task details</h2>${isWF() ? '<button class="btn sm" data-act="editTask">Edit</button>' : ""}</div><div class="card-b" data-r="facts" style="padding-top:12px"></div></section>
        </aside>
      </div>`; },
    regions: {
      head: () => { const t = task(S.param), x = health(t), n = t.version || 0, A = needsAppr(t);
        let acts = "";
        if (isClient() && A && t.status === "In review") acts = `<button class="btn back" data-act="sendBackDrawer" data-id="${h(t.id)}">Send back with changes</button><button class="btn primary" data-act="approve" data-id="${h(t.id)}">Approve version ${n}</button>`;
        else if (isWF() && !DONE.has(t.status)) acts = `<button class="btn" data-act="editTask">Update progress</button>${!A ? `<button class="btn primary" data-act="markDoneNow" data-id="${h(t.id)}">Mark as done</button>` : ""}`;
        return `<div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span class="mono">${h(t.id)} · ${h(t.track)}${t.priority === "P1" ? " · P1" : ""}</span>${pill(STC[t.status] || "mute", t.status + (A && n && ["In review", "Approved", "Changes requested"].includes(t.status) ? " · v" + n : ""))}${A && t.status === "In review" ? waitPill(t) : ""}${pill(HC[x], HL[x])}</div>
          <h1>${h(t.title)}</h1>
          <div class="facts"><span>Window <b>${wkLbl(t.start_wk, t.end_wk)} · due ${dueTxt(t.end_wk)}</b></span><span>${PARTNER} lead <b>${h(t.lead || "—")}</b></span><span>Approval <b>${A ? h(actorFull(t.approver || CONTACT, "client")) : "Not required"}</b></span>${(t.deps || []).length ? `<span>Depends on <b>${t.deps.map((d) => { const y = task(d); return h(d) + (y && DONE.has(y.status) ? " ✓" : ""); }).join(", ")}</b></span>` : ""}</div></div><div class="acts">${acts}</div>`; },
      callout: () => { const t = task(S.param); const dO = depsOpen(t);
        if (t.status === "Changes requested") return `<div class="callout risk"><span><b>Sent back on v${t.version}:</b> ${h(t.review_note)}</span></div>`;
        if (t.status === "Approved") { const v = versionRow(t.id, t.version); return `<div class="callout ok"><span><b>Approved v${t.version}</b> by ${h(v && v.reviewed_by ? v.reviewed_by : CONTACT)} on ${fmtD(t.completed_at)}${t.review_note ? ": " + h(t.review_note) : ""}</span></div>`; }
        if (t.status === "Done") return `<div class="callout ok"><span><b>Done</b> on ${fmtD(t.completed_at)}</span></div>`;
        if (t.status === "Blocked") return `<div class="callout risk"><span><b>Blocked.</b> ${h(t.note || "")}</span></div>`;
        if (dO.length) return `<div class="callout info"><span>Depends on <b>${h(dO.join(", "))}</b>, not complete yet.</span></div>`;
        return ""; },
      vbar: () => { const t = task(S.param), fs = pvSync(t), f = curFile(), A = needsAppr(t);
        const tabs = fs.length ? fs.map((x) => `<button class="ftab" data-act="pvFile" data-id="${h(x.id)}" aria-pressed="${x.id === S.pv.file}" title="${h(x.name)}">${h(x.name)}</button>`).join("") : `<span class="small muted" style="padding:8px">${A && S.pv.version ? "Version " + S.pv.version : "No file yet"}</span>`;
        const vlabel = A && S.pv.version ? (S.pv.version > (t.version || 0) ? pill("mute", "Draft v" + S.pv.version) : pill("gold", "v" + S.pv.version)) : "";
        const ctl = f && isPdf(f) ? `<button class="btn sm" data-act="pvPage" data-d="-1" aria-label="Previous page">‹</button><span class="num">Page ${S.pv.page} of ${S.pv.pages || "…"}</span><button class="btn sm" data-act="pvPage" data-d="1" aria-label="Next page">›</button><button class="btn sm" data-act="pvZoom">${Math.round(S.pv.zoom * 100)}%</button>` : "";
        const dl = f && urlOf(f) ? `<a class="btn sm" href="${h(urlOf(f))}" target="_blank" rel="noopener" download="${h(f.name)}">Download</a>` : "";
        return `<div class="ftabs">${vlabel}${tabs}</div><div class="vctl">${ctl}${dl}</div>`; },
      stage: () => { const f = curFile(); return `<div class="stage" id="stage" data-f="${h(f ? f.id : "")}">${f ? '<div class="msg"><div class="skel-line" style="width:220px"></div><div class="skel-line" style="width:160px"></div></div>' : `<div class="msg"><b>No file uploaded yet</b><span>${isWF() ? "Upload the first file below." : PARTNER + " has not shared a file for this task yet."}</span></div>`}</div>`; },
      strip: () => { const f = curFile(); if (!f || !isPdf(f)) return ""; const u = urlOf(f); const st = u && S.strips[u]; if (!st || st.length < 2) return "";
        return `<div class="strip">${st.map((src, i) => `<button data-act="pvGo" data-p="${i + 1}" aria-pressed="${S.pv.page === i + 1}" aria-label="Page ${i + 1}"><img src="${src}" alt=""></button>`).join("")}</div>`; },
      prepWrap: () => { const t = task(S.param); if (!t || !needsAppr(t) || DONE.has(t.status) || t.status === "In review") return t && t.status === "In review" ? `<div class="card-b" style="padding-top:16px"><div class="empty">Version ${t.version} is with ${h(CONTACT)} for approval.</div></div>` : t && DONE.has(t.status) ? `<div class="card-b" style="padding-top:16px"><div class="empty">Approved. No further versions needed.</div></div>` : "";
        const n = (t.version || 0) + 1, fs = filesOf(t.id, n);
        return `<div class="card-h"><h2>Prepare version ${n}</h2><span class="sub">Upload files, then submit to ${h(CONTACT)}</span></div><div class="card-b" style="display:grid;gap:12px;padding-top:16px">
          <label class="drop" id="drop" for="fileIn">Drop files here or <u>choose files</u><br><span class="small muted">PDF, images, Office files · up to 50 MB each</span></label><input type="file" id="fileIn" multiple hidden>
          <div class="filelist">${fs.map((f) => `<div><span>${h(f.name)}</span><span class="muted">${Math.max(1, Math.round(f.size / 1024))} KB</span></div>`).join("")}</div>
          <div class="field"><label for="vSummary">What changed in this version</label><input class="input" id="vSummary" placeholder="One line ${h(CONTACT)} will read first"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="submitV">Submit for approval</button><button class="btn" data-act="editTask">Update progress</button></div></div>`; },
      plainActs: () => { const t = task(S.param); return !DONE.has(t.status) ? `<button class="btn primary" data-act="markDoneNow" data-id="${h(t.id)}">Mark as done</button><button class="btn" data-act="editTask">Update progress</button>` : `<span class="small muted">Done ${fmtD(t.completed_at)}.</span>`; },
      notes: () => {
        const L = notesOf(S.param), n = S.nt;
        const editor = (id) => `<div class="note-editor"><input class="input" id="ntTitle" data-nt="title" placeholder="Title (optional)" value="${h(n.title)}"><textarea class="input" id="ntBody" data-nt="body" rows="5" placeholder="Write the note. Line breaks and • bullets are kept.">${h(n.body)}</textarea><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><label class="check"><input type="checkbox" id="ntPin" data-nt="pinned"${n.pinned ? " checked" : ""}> Pin to top</label><div style="display:flex;gap:8px"><button class="btn ghost sm" data-act="noteCancel">Cancel</button><button class="btn primary sm" data-act="noteSave">Save note</button></div></div><span class="small muted">⌘/Ctrl + Enter to save · Esc to cancel</span></div>`;
        let out = n.editing === "new" && isWF() ? editor("new") : "";
        out += L.map((x) => {
          if (n.editing === x.id && isWF()) return editor(x.id);
          const long = (x.body || "").split("\n").length > 10 || (x.body || "").length > 900, open = n.expanded[x.id];
          const ctrls = isWF() ? (n.confirmDel === x.id ? `<span class="confirm">Delete this note? <button class="linkbtn danger" data-act="noteDelGo" data-id="${h(x.id)}">Delete</button><button class="linkbtn" data-act="noteDelCancel">Cancel</button></span>` : `<button class="linkbtn" data-act="noteEdit" data-id="${h(x.id)}">Edit</button><button class="linkbtn" data-act="notePin" data-id="${h(x.id)}">${x.pinned ? "Unpin" : "Pin"}</button><button class="linkbtn danger" data-act="noteDel" data-id="${h(x.id)}">Delete</button>`) : "";
          return `<article class="note${x.pinned ? " pinned" : ""}">${x.title || x.pinned ? `<h4>${h(x.title || "")}${x.pinned ? '<span class="tag needs">Pinned</span>' : ""}</h4>` : ""}<div class="tx${long && !open ? " clamp" : ""}">${h(x.body)}</div>${long ? `<button class="linkbtn" data-act="noteMore" data-id="${h(x.id)}">${open ? "Show less" : "Show more"}</button>` : ""}<div class="meta"><span>${h(x.created_by || PARTNER)} · ${fmtT(x.created_at)}${x.updated_at ? " · edited " + fmtD(x.updated_at) : ""}</span>${ctrls}</div></article>`;
        }).join("");
        return out || `<div class="empty">No notes yet.</div>`;
      },
      versionsWrap: () => { const t = task(S.param), V = versionsOf(t.id).slice().reverse();
        if (!needsAppr(t) || !V.length) return "";
        return `<div class="card-h"><h2>Version history</h2><span class="sub">Every version is kept</span></div><div class="card-b">${V.map((v) => { const o = v.outcome === "approved" ? pill("ok", "Approved " + fmt(v.reviewed_at)) : v.outcome === "changes" ? pill("risk", "Sent back " + fmt(v.reviewed_at)) : pill("gold", "Awaiting " + CONTACT);
          return `<div class="vh"><b style="color:${v.version === t.version ? "var(--ink)" : "var(--ink-3)"}">v${v.version}</b><span class="small">Submitted by ${h(v.submitted_by)}, ${fmtD(v.submitted_at)} · ${plural(filesOf(t.id, v.version).length, "file")}${v.summary ? `<br><span class="muted">${h(v.summary)}</span>` : ""}${v.review_note ? `<br><span class="muted">${h(v.reviewed_by || CONTACT)}: “${h(v.review_note)}”</span>` : ""}</span><span style="display:grid;gap:6px;justify-items:end">${o}${S.pv.version !== v.version ? `<button class="btn sm ghost" data-act="pvVersion" data-v="${v.version}">View v${v.version}</button>` : '<span class="small muted">Showing</span>'}</span></div>`; }).join("")}</div>`; },
      cmCount: () => { const c = commentsOf(S.param); const open = c.filter((x) => !x.resolved && !x.parent_id).length; return plural(c.length, "comment") + (open ? " · " + open + " open" : ""); },
      thread: () => { const all = commentsOf(S.param); if (!all.length) return `<div class="empty">No comments yet. Questions and feedback on this task stay here, next to the file.</div>`;
        const top = all.filter((c) => !c.parent_id || !all.find((p) => p.id === c.parent_id));
        const one = (c, reply) => `<div class="cm${!c.resolved && !reply && c.org === "client" ? " open" : ""}${reply ? " reply" : ""}"><span class="av ${c.org}">${h((c.author || "?").slice(0, 1))}</span><div class="bd"><div class="hd"><b>${h(c.author)}</b> <span>${c.author === CLIENT || String(c.author).startsWith(PARTNER) ? "" : "· " + (c.org === "client" ? h(CLIENT) : PARTNER) + " "}· v${c.version}${c.page ? ` · <button class="linkbtn" data-act="pvGo" data-p="${c.page}" data-v="${c.version}">page ${c.page}</button>` : ""} · ${ago(c.created_at)}</span></div><div class="tx">${h(c.body)}</div><div class="ln">${c.resolved ? pill("ok", "Resolved") : ""}${!reply ? `<button class="linkbtn" data-act="reply" data-id="${h(c.id)}">Reply</button><button class="linkbtn" data-act="resolve" data-id="${h(c.id)}" data-v="${c.resolved ? 0 : 1}">${c.resolved ? "Reopen" : "Mark resolved"}</button>` : ""}</div></div></div>`;
        return top.map((c) => one(c, false) + all.filter((r) => r.parent_id === c.id).map((r) => one(r, true)).join("")).join(""); },
      replying: () => { if (!S.replyTo) return ""; const c = (S.d.comments || []).find((x) => x.id === S.replyTo); return c ? `<div class="small muted" style="display:flex;gap:8px;align-items:center">Replying to ${h(c.author)} <button class="btn sm ghost" data-act="cancelReply">Cancel</button></div>` : ""; },
      pinLbl: () => { const f = curFile(); return f && isPdf(f) ? `<input type="checkbox" id="cmPin"> Pin to page ${S.pv.page}` : ""; },
      facts: () => { const t = task(S.param);
        const row = (k, v) => `<div style="display:grid;grid-template-columns:120px minmax(0,1fr);gap:10px;padding:9px 0;border-bottom:1px solid var(--line-2);font-size:13px"><span class="muted">${k}</span><span>${v}</span></div>`;
        return row("Progress", `<div class="mini"><span class="track"><i style="width:${pctOf(t)}%"></i></span><span class="num">${pctOf(t)}%</span></div>`) + row("Latest update", h(t.note || "—")) + row(h(CLIENT) + " owner", h(t.owner || "—")) + row("Dependencies", h(t.dependency || ((t.deps || []).join(", ")) || "—")) + (safeUrl(t.evidence) ? row("Link", `<a href="${h(t.evidence)}" target="_blank" rel="noopener">Open link</a>`) : "") + row("Updated", t.updated_at ? ago(t.updated_at) + " · " + h(t.updated_by || "") : "—"); }
    }
  };
  async function drawViewer() {
    const st = $("#stage"); if (!st) return;
    const f = curFile(); if (!f) return;
    const url = urlOf(f); if (!url) return;
    const key = f.id + "|" + S.pv.page + "|" + S.pv.zoom;
    if (st._drawn === key) return; st._drawn = key;
    if (isImg(f)) { st.innerHTML = `<img src="${h(url)}" alt="${h(f.name)}" style="width:${Math.round(100 * S.pv.zoom)}%">`; return; }
    if (!isPdf(f)) { st.innerHTML = `<div class="msg"><b>${h(f.name)}</b><span>This file type opens outside the portal.</span><a class="btn primary" href="${h(url)}" target="_blank" rel="noopener" download="${h(f.name)}">Download</a></div>`; return; }
    try {
      const doc = await pdfDoc(url);
      if (S.pv.pages !== doc.numPages) { S.pv.pages = doc.numPages; schedule(); }
      if (S.pv.page > doc.numPages) S.pv.page = doc.numPages;
      const w = Math.min(Math.max(280, st.clientWidth - 56), 900) * S.pv.zoom;
      const c = await renderPdf(url, S.pv.page, w);
      if (st._drawn !== key) return;
      st.innerHTML = ""; st.appendChild(c);
      if (!S.strips[url]) { S.strips[url] = []; buildStrip(url, Math.min(doc.numPages, 40)); }
    } catch (e) { console.error(e); st.innerHTML = `<div class="msg"><b>The preview could not load</b><a class="btn" href="${h(url)}" target="_blank" rel="noopener">Open the file</a></div>`; }
  }
  async function buildStrip(url, n) { const out = []; for (let i = 1; i <= n; i++) { try { const c = await renderPdf(url, i, 76); out.push(c.toDataURL("image/jpeg", 0.8)); } catch (e) { break; } } S.strips[url] = out; schedule(); }

  const VIEWS = { overview: OV, workplan: WP, approvals: AP, updates: UP, task: TK };

  /* ---------------- drawers ---------------- */
  const dr = $("#drawer"), scrim = $("#scrim"); let lastFocus = null;
  function openDrawer(html) { lastFocus = document.activeElement; dr.innerHTML = html; dr.classList.add("open"); scrim.classList.add("open"); dr.setAttribute("aria-hidden", "false"); setTimeout(() => { const f = dr.querySelector("textarea,input:not([type=checkbox]),select,button:not(.x)"); f && f.focus({ preventScroll: true }); }, 60); }
  function closeDrawer() { if (!dr.classList.contains("open")) return; dr.classList.remove("open"); scrim.classList.remove("open"); dr.setAttribute("aria-hidden", "true"); lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true }); }
  const drHead = (eb, title, right) => `<div class="dr-h"><div class="top"><span class="eyebrow">${eb}</span><div style="display:flex;gap:8px;align-items:center">${right || ""}<button class="x" data-act="close" aria-label="Close">×</button></div></div><h2>${h(title)}</h2></div>`;
  const val = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };
  const sel = (id, opts, v) => `<select class="select" id="${id}">${opts.map((o) => `<option${o === v ? " selected" : ""}>${h(o)}</option>`).join("")}</select>`;
  const inp = (id, v, ph, type) => `<input class="input" id="${id}" type="${type || "text"}" value="${h(v == null ? "" : v)}" placeholder="${h(ph || "")}">`;
  const ta = (id, v, ph, r) => `<textarea class="input" id="${id}" rows="${r || 3}" placeholder="${h(ph || "")}">${h(v == null ? "" : v)}</textarea>`;
  const weeks = [...Array(12)].map((_, i) => "W" + (i + 1));
  function nextId(list, prefix) { const n = (list || []).map((x) => +String(x.id).replace(/\D/g, "") || 0); return prefix + String((n.length ? Math.max(...n) : 0) + 1).padStart(2, "0"); }

  function statusOptions(A, cur) { const base = A ? ST.filter((s) => s !== "Approved" && s !== "In review" && s !== "Changes requested" && s !== "Done") : ST_PLAIN; return base.includes(cur) ? base : [...base, cur]; }
  function editTask(id) {
    if (!isWF()) return;
    const isNew = !id; let t = id ? task(id) : null;
    if (isNew) {
      const tr = S.f.track !== "All" ? S.f.track : (tracks()[0] || {}).name || "";
      const w = Math.max(1, Math.min(12, curWeek() || 1));
      t = { id: nextId(S.d.tasks, "T"), title: "", track: tr, status: "Not started", priority: "P2", pct: 0, note: "", evidence: "", approver: CONTACT, lead: "", owner: "", start_wk: w, end_wk: w, deps: [], dependency: "", needs_approval: false };
    }
    S.editing = { id: t.id, isNew };
    const locked = !isNew && needsAppr(t) && (t.status === "In review" || t.status === "Changes requested");
    const trackOpts = [...tracks().map((x) => x.name), NEW_TRACK];
    openDrawer(`${drHead(h(t.id) + (isNew ? " · New task" : " · Edit task"), isNew ? "Add a task to the plan" : t.title)}<div class="dr-b"><div class="fields">
      <div class="field full"><label for="eT">Task or deliverable</label>${ta("eT", t.title, "What will be delivered, in one sentence", 2)}</div>
      <label class="switch full" for="eAp"><input type="checkbox" id="eAp"${needsAppr(t) ? " checked" : ""}${locked ? " disabled" : ""}><span><b>Needs approval from ${h(CLIENT)}</b><span>${locked ? "Locked while a version is with " + h(CONTACT) + " or being revised." : "Turn on for deliverables " + h(CONTACT) + " must sign off. Leave off for internal or routine work."}</span></span></label>
      <div class="field"><label for="eTr">Workstream</label>${sel("eTr", trackOpts, t.track || trackOpts[0])}</div>
      <div class="field" id="eTrNewWrap" ${tracks().length ? "hidden" : ""}><label for="eTrNew">New workstream name</label>${inp("eTrNew", "", "e.g. Brand & Identity")}</div>
      <div class="field"><label for="eSw">Start week</label>${sel("eSw", weeks, "W" + t.start_wk)}</div>
      <div class="field"><label for="eEw">End week</label>${sel("eEw", weeks, "W" + t.end_wk)}</div>
      <div class="field"><label for="eS">Status</label><span id="eSWrap">${sel("eS", statusOptions(needsAppr(t), t.status), t.status)}</span></div>
      <div class="field"><label for="ePr">Priority</label>${sel("ePr", ["P1", "P2", "P3"], t.priority || "P2")}</div>
      <div class="field full"><label for="eP">Progress</label><div style="display:flex;gap:12px;align-items:center"><input type="range" id="eP" min="0" max="100" step="5" value="${pctOf(t)}" style="flex:1;accent-color:var(--mint)"><b class="num" id="ePv" style="width:44px;text-align:right">${pctOf(t)}%</b></div></div>
      <div class="field"><label for="eL">${PARTNER} lead</label>${inp("eL", t.lead, "e.g. Design")}</div>
      <div class="field"><label for="eO">${h(CLIENT)} owner</label>${inp("eO", t.owner, "e.g. Founder")}</div>
      <div class="field" id="eAWrap" ${needsAppr(t) ? "" : "hidden"}><label for="eA">Approver</label>${inp("eA", t.approver || CONTACT)}</div>
      <div class="field"><label for="eD">Depends on tasks</label>${inp("eD", (t.deps || []).join(", "), "e.g. T02, T03")}</div>
      <div class="field full"><label for="eDn">Dependency notes</label>${inp("eDn", t.dependency, "e.g. Needs logo source files")}</div>
      <div class="field full"><label for="eN">Latest update</label>${ta("eN", t.note, "What moved, what is next, anything blocking", 3)}</div>
      <div class="field full"><label for="eE">Link (optional)</label>${inp("eE", t.evidence, "https://…", "url")}</div></div></div>
      <div class="dr-f"><button class="btn primary" data-act="saveTask">${isNew ? "Add task" : "Save changes"}</button><span class="spacer"></span>${isNew ? "" : '<button class="btn danger" data-act="deleteTask" id="delBtn">Delete task</button>'}</div>`);
    const r = $("#eP"); r.addEventListener("input", () => { $("#ePv").textContent = r.value + "%"; });
    const trSel = $("#eTr"); const syncTrack = () => { $("#eTrNewWrap").hidden = trSel.value !== NEW_TRACK; if (trSel.value === NEW_TRACK) $("#eTrNew").focus(); };
    trSel.addEventListener("change", syncTrack); if (!tracks().length) trSel.value = NEW_TRACK;
    const ap = $("#eAp"); ap.addEventListener("change", () => { $("#eAWrap").hidden = !ap.checked; let cur = val("eS"); if (ap.checked && cur === "Done") cur = "Not started"; $("#eSWrap").innerHTML = sel("eS", statusOptions(ap.checked, cur), cur); });
  }
  async function saveTask() {
    const { id, isNew } = S.editing || {}; if (!id) return;
    const t = isNew ? {} : task(id);
    let track = val("eTr"); const newTrack = val("eTrNew").trim();
    if (track === NEW_TRACK) { if (!newTrack) { toast("Name the new workstream."); $("#eTrNew").focus(); return; } track = newTrack; }
    const A = $("#eAp").checked;
    const p = { title: val("eT").trim(), track, needs_approval: A, status: val("eS"), priority: val("ePr"), pct: +val("eP"), note: val("eN").trim(), evidence: val("eE").trim(), approver: val("eA").trim() || CONTACT, lead: val("eL").trim(), owner: val("eO").trim(), dependency: val("eDn").trim(), start_wk: +val("eSw").slice(1), end_wk: +val("eEw").slice(1),
      deps: val("eD").toUpperCase().split(/[\s,;]+/).filter((x) => /^T\d+$/.test(x) && x !== id) };
    if (!p.title) { toast("Describe the task first."); $("#eT").focus(); return; }
    if (p.end_wk < p.start_wk) { toast("End week must be on or after the start week."); return; }
    const missing = p.deps.filter((d) => !task(d)); if (missing.length) { toast("No task called " + missing.join(", ") + "."); return; }
    if (DONE.has(p.status) && !DONE.has(t.status)) { p.pct = 100; p.completed_at = now(); }
    if (!DONE.has(p.status) && DONE.has(t.status)) p.completed_at = null;
    p.updated_at = now(); p.updated_by = actor();
    const ok = await guard(async () => {
      if (!tracks().some((x) => x.name === track)) await store.update("programme", P().id || "main", { tracks: [...tracks(), { name: track, outcome: "", input: "" }] });
      if (isNew) {
        const ord = Math.max(0, ...(S.d.tasks || []).map((x) => x.ord || 0)) + 1;
        await store.insert("tasks", Object.assign({ id, ord, version: 0, submitted_at: null, completed_at: p.completed_at || null, review_note: "" }, p));
        await logAct(id, "Added task: " + short(p.title, 80));
      } else {
        const ch = [];
        if (p.title !== t.title) ch.push("Renamed");
        if (p.track !== t.track) ch.push("Moved to " + p.track);
        if (p.needs_approval !== !!t.needs_approval) ch.push(p.needs_approval ? "Approval required" : "Approval not required");
        if (p.status !== t.status) ch.push("Status → " + p.status);
        if (p.pct !== pctOf(t)) ch.push(p.pct + "%");
        if (p.note !== (t.note || "")) ch.push(p.note ? short(p.note, 90) : "Note cleared");
        if (p.start_wk !== t.start_wk || p.end_wk !== t.end_wk) ch.push("Window → " + wkLbl(p.start_wk, p.end_wk));
        if (p.priority !== t.priority) ch.push("Priority → " + p.priority);
        await store.update("tasks", id, p);
        await logAct(id, ch.length ? ch.join(" · ") : "Updated");
      }
    }, isNew ? id + " added" : "Changes saved");
    if (ok) { shellKey = null; closeDrawer(); render(); }
  }
  async function deleteTask() {
    const id = S.editing && S.editing.id; if (!id) return;
    if (!S.editing.delArmed) { S.editing.delArmed = true; const b = $("#delBtn"); b.className = "btn dangersolid"; b.textContent = "Click again to delete " + id + " with its files, notes and comments"; return; }
    const ok = await guard(async () => {
      for (const t of (S.d.tasks || []).filter((x) => (x.deps || []).includes(id))) await store.update("tasks", t.id, { deps: t.deps.filter((d) => d !== id) });
      await store.remove("tasks", id);
      await logAct(id, "Deleted task");
    }, id + " deleted");
    if (ok) { closeDrawer(); if (S.view === "task") location.hash = "#workplan"; }
  }
  function sendBackDrawer(id) {
    const t = task(id);
    openDrawer(`${drHead(h(id) + " · Review v" + t.version, t.title)}<div class="dr-b"><div class="field"><label for="sbNote">What needs to change</label>${ta("sbNote", "", "Be specific so the next version can be approved", 6)}</div><div class="callout mint"><span>${PARTNER} is notified, the note is added to the discussion and the version is recorded as sent back.</span></div></div><div class="dr-f"><button class="btn backsolid" data-act="sendBackDrawerGo" data-id="${h(id)}">Send back to ${PARTNER}</button><button class="btn" data-act="close">Cancel</button></div>`);
  }
  function editStanding() {
    const cur = P().standing || "";
    openDrawer(`${drHead("Programme summary", "Where the programme stands")}<div class="dr-b"><div class="field"><label for="stTx">Summary ${h(CONTACT)} reads first</label>${ta("stTx", cur, "Two or three plain sentences: what is on track, what needs attention, what is needed from " + CONTACT + ".", 6)}<span class="small muted" id="stCt">${cur.length} / 600</span></div><div class="callout info"><span>Leave it empty to show the automatic summary, written from the live plan.</span></div><button class="linkbtn" data-act="standingAuto" style="justify-self:start">Use the automatic summary instead</button></div><div class="dr-f"><button class="btn primary" data-act="saveStanding">Save summary</button><button class="btn" data-act="close">Cancel</button></div>`);
    const tx = $("#stTx"); tx.maxLength = 600; tx.addEventListener("input", () => { $("#stCt").textContent = tx.value.length + " / 600"; });
  }
  async function saveStanding(clear) {
    const text = clear ? "" : val("stTx").trim();
    if (await guard(async () => { await store.update("programme", P().id || "main", { standing: text, standing_updated_at: now(), standing_updated_by: actor() }); await logAct("Plan", text ? "Updated the programme summary" : "Switched to the automatic summary", "meta"); }, "Summary saved")) closeDrawer();
  }
  function openWk(id) {
    const w = (S.d.weekly || []).find((x) => x.id === id); if (!w) return;
    openDrawer(`${drHead("Week " + w.week + (K() ? " · " + fmt(wkStart(w.week)) + "–" + fmt(wkEnd(w.week)) : ""), w.focus || "Week " + w.week)}<div class="dr-b"><div class="fields">
      <div class="field full"><label for="wF">Planned focus</label>${ta("wF", w.focus, "", 2)}</div>
      <div class="field full"><label for="wS">Delivered</label>${ta("wS", w.shipped, "", 3)}</div>
      <div class="field full"><label for="wR">Risks or blockers</label>${ta("wR", w.risk, "", 2)}</div>
      <div class="field full"><label for="wN">Next week</label>${ta("wN", w.next, "", 2)}</div></div>
      ${w.note ? `<div><div class="flabel" style="margin-bottom:6px">Note as sent ${fmtD(w.sent_at)}</div><pre class="note-text">${h(w.note)}</pre></div>` : ""}</div>
      ${isWF() ? `<div class="dr-f"><button class="btn primary" data-act="saveWk" data-id="${h(id)}">Save week</button></div>` : ""}`);
  }
  async function saveWk(id) { const p = { focus: val("wF").trim(), shipped: val("wS").trim(), risk: val("wR").trim(), next: val("wN").trim() }; if (await guard(() => store.update("weekly", id, p), "Week saved")) closeDrawer(); }
  const wsRow = (r, i) => `<div class="card" style="padding:14px;display:grid;gap:10px;background:var(--surface-2)" data-ws="${i}" data-old="${h(r.old)}">
      <div class="field"><label for="wsN${i}">Workstream ${i + 1}</label>${inp("wsN" + i, r.name, "e.g. Brand & Identity")}</div>
      <div class="field"><label for="wsO${i}">12-week outcome</label>${inp("wsO" + i, r.outcome, "What " + CLIENT + " will have at the end")}</div>
      <div class="field"><label for="wsI${i}">Input needed from ${h(CLIENT)}</label>${inp("wsI" + i, r.input, "Decisions, access or approvals")}</div></div>`;
  function openSettings() {
    const p = P();
    const rows = tracks().map((t) => ({ name: t.name, outcome: t.outcome || "", input: t.input || "", old: t.name }));
    if (!rows.length) rows.push({ name: "", outcome: "", input: "", old: "" });
    S.wsRows = rows.length;
    openDrawer(`${drHead("Programme settings", p.title || cfg.portalTitle)}<div class="dr-b"><div class="fields">
      <div class="field full"><label for="sT">Programme name</label>${inp("sT", p.title)}</div>
      <div class="field"><label for="sK">Kickoff date (Week 1, day 1)</label>${inp("sK", p.kickoff, "", "date")}</div>
      <div class="field"><label for="sU">Last client update</label>${inp("sU", p.last_client_update ? String(p.last_client_update).slice(0, 10) : "", "", "date")}</div></div>
      <div class="callout info"><span>Every due date, week number and on-track signal is calculated from the kickoff date.</span></div>
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="flabel">Workstreams</span><button class="btn sm" data-act="addWs">Add workstream</button></div>
      <div style="display:grid;gap:10px" id="wsList">${rows.map(wsRow).join("")}</div>
      <p class="small muted" style="margin:0">Renaming a workstream moves its tasks with it. Clear a name to remove an empty workstream.</p></div>
      <div class="dr-f"><button class="btn primary" data-act="saveSettings">Save settings</button></div>`);
  }
  function addWs() { const i = S.wsRows++; $("#wsList").insertAdjacentHTML("beforeend", wsRow({ name: "", outcome: "", input: "", old: "" }, i)); $("#wsN" + i).focus(); }
  async function saveSettings() {
    const p = { title: val("sT").trim() || cfg.portalTitle, kickoff: val("sK") || null, last_client_update: val("sU") ? new Date(val("sU") + "T12:00:00").toISOString() : null };
    const ws = [...document.querySelectorAll("[data-ws]")].map((el) => { const i = el.dataset.ws; return { old: el.dataset.old, name: val("wsN" + i).trim(), outcome: val("wsO" + i).trim(), input: val("wsI" + i).trim() }; });
    for (const w of ws) if (!w.name && w.old && tasks().some((t) => t.track === w.old)) { toast(w.old + " still has tasks. Move or delete them first."); return; }
    const names = ws.filter((w) => w.name).map((w) => w.name);
    if (new Set(names).size !== names.length) { toast("Two workstreams have the same name."); return; }
    p.tracks = ws.filter((w) => w.name).map((w) => ({ name: w.name, outcome: w.outcome, input: w.input }));
    const was = P().kickoff;
    const ok = await guard(async () => {
      await store.update("programme", P().id || "main", p);
      for (const w of ws) if (w.old && w.name && w.old !== w.name) for (const t of tasks().filter((x) => x.track === w.old)) await store.update("tasks", t.id, { track: w.name });
      if (p.kickoff !== was) await logAct("Plan", "Set kickoff to " + (p.kickoff ? fmtY(p.kickoff) : "none"), "meta");
    }, "Settings saved");
    if (ok) { shellKey = null; closeDrawer(); render(); }
  }
  function showDigest(aud) { openDrawer(`${drHead("Weekly reminder · preview", aud === "client" ? CONTACT + ", " + CLIENT : PARTNER)}<div class="dr-b"><pre class="note-text">${h(digestPreview(aud))}</pre><div class="callout info"><span>Sent automatically by the weekly-digest function (${h(aud === "client" ? cfg.digest.client : cfg.digest.workframe)}). This preview uses the same rules on today's data.</span></div></div>`); }
  function showHelp() { openDrawer(`${drHead("Keyboard shortcuts", "Move faster")}<div class="dr-b"><div class="keys">${isWF() ? "<kbd>N</kbd><span>New task</span>" : ""}<kbd>/</kbd><span>Search the workplan</span><kbd>G</kbd> <span>then <kbd>O</kbd> Overview · <kbd>W</kbd> Workplan · <kbd>A</kbd> Approvals · <kbd>U</kbd> Weekly updates</span><kbd>Esc</kbd><span>Close a panel</span><kbd>?</kbd><span>Show this list</span></div></div>`); }
  async function copyNote() { const t = clientNote(); try { await navigator.clipboard.writeText(t); toast("Note copied"); } catch (e) { const el = $("#draft"); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast("Press Ctrl or ⌘ + C to copy"); } }
  async function markSent() {
    const cw = curWeek(), note = clientNote(), w = (S.d.weekly || []).find((x) => x.week === cw);
    await guard(async () => {
      await store.update("programme", P().id || "main", { last_client_update: now() });
      if (w) await store.update("weekly", w.id, { sent_at: now(), note, shipped: w.shipped || deliveredRecent().map((t) => t.id + " " + short(t.title, 60)).join("\n") });
      await logAct("W" + cw, "Weekly note sent to " + CONTACT, "meta");
    }, "Recorded as sent");
  }

  /* ---------------- events ---------------- */
  function bindShell() {
    const v = $("#view");
    const fs = v.querySelector("#fStatus"); fs && fs.addEventListener("change", () => { S.f.status = fs.value; render(); });
    const fa = v.querySelector("#fAttn"); fa && fa.addEventListener("change", () => { S.f.attn = fa.checked; render(); });
    const fq = v.querySelector("#fQ"); fq && fq.addEventListener("input", () => { S.f.q = fq.value; render(); });
  }
  document.addEventListener("change", (e) => {
    if (e.target.id === "fileIn" && e.target.files.length) { uploadFiles(S.param, [...e.target.files]); e.target.value = ""; }
    if (e.target.dataset.nt === "pinned") S.nt.pinned = e.target.checked;
  });
  ["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => { const d = e.target.closest && e.target.closest("#drop"); if (d) { e.preventDefault(); d.classList.add("over"); } }));
  ["dragleave", "drop"].forEach((ev) => document.addEventListener(ev, (e) => { const d = e.target.closest && e.target.closest("#drop"); if (d) { e.preventDefault(); d.classList.remove("over"); if (ev === "drop" && e.dataTransfer.files.length) uploadFiles(S.param, [...e.dataTransfer.files]); } }));
  document.addEventListener("input", (e) => {
    if (e.target.matches("[data-sendtext]")) S.sendText = e.target.value;
    if (e.target.dataset.nt === "title") S.nt.title = e.target.value;
    if (e.target.dataset.nt === "body") S.nt.body = e.target.value;
  });
  document.addEventListener("click", (e) => {
    const chip = e.target.closest("#userChip");
    if (chip) { S.menu = !S.menu; $("#userMenu").hidden = !S.menu; chip.setAttribute("aria-expanded", S.menu); return; }
    if (S.menu && !e.target.closest("#userMenu")) { S.menu = false; $("#userMenu").hidden = true; }
    const el = e.target.closest("[data-act],[data-go]"); if (!el) return;
    if (el.tagName === "A" && el.getAttribute("href") && !el.dataset.act) return;
    const d = el.dataset, a = d.act;
    if (!a && d.go) { location.hash = d.go; return; }
    const menuClose = () => { S.menu = false; $("#userMenu").hidden = true; };
    switch (a) {
      case "close": return closeDrawer();
      case "approve": return approve(d.id, "");
      case "sendBack": S.sending = d.id; S.sendText = ""; render(); setTimeout(() => { const t = document.getElementById("sb-" + d.id); t && t.focus(); }, 30); return;
      case "sendBackCancel": S.sending = null; render(); return;
      case "sendBackGo": return sendBack(d.id, S.sendText);
      case "sendBackDrawer": return sendBackDrawer(d.id);
      case "sendBackDrawerGo": return sendBack(d.id, val("sbNote")).then((ok) => ok && closeDrawer());
      case "editTask": return editTask(d.id || S.param);
      case "newTask": return editTask(null);
      case "newTaskIn": e.preventDefault(); S.f.track = d.v; return editTask(null);
      case "saveTask": return saveTask();
      case "deleteTask": return deleteTask();
      case "markDoneNow": return markDone(d.id);
      case "submitV": return submitVersion(S.param);
      case "postComment": return postComment(S.param);
      case "reply": S.replyTo = d.id; render(); $("#cmBody").focus(); return;
      case "cancelReply": S.replyTo = null; render(); return;
      case "resolve": return guard(async () => { await store.update("comments", d.id, { resolved: d.v === "1" }); }, d.v === "1" ? "Marked resolved" : "Reopened");
      case "noteNew": S.nt = Object.assign(S.nt, { editing: "new", title: "", body: "", pinned: false, confirmDel: null }); render(); setTimeout(() => $("#ntBody") && $("#ntBody").focus(), 20); return;
      case "noteEdit": { const n = (S.d.task_notes || []).find((x) => x.id === d.id); S.nt = Object.assign(S.nt, { editing: d.id, title: n.title || "", body: n.body || "", pinned: !!n.pinned, confirmDel: null }); render(); setTimeout(() => $("#ntBody") && $("#ntBody").focus(), 20); return; }
      case "noteCancel": S.nt.editing = null; render(); return;
      case "noteSave": return saveNote(S.param);
      case "notePin": { const n = (S.d.task_notes || []).find((x) => x.id === d.id); return guard(() => store.update("task_notes", d.id, { pinned: !n.pinned }), n.pinned ? "Unpinned" : "Pinned"); }
      case "noteDel": S.nt.confirmDel = d.id; render(); return;
      case "noteDelCancel": S.nt.confirmDel = null; render(); return;
      case "noteDelGo": S.nt.confirmDel = null; return guard(async () => { await store.remove("task_notes", d.id); await logAct(S.param, "Deleted a note", "note"); }, "Note deleted");
      case "noteMore": S.nt.expanded[d.id] = !S.nt.expanded[d.id]; render(); return;
      case "pvFile": S.pv.file = d.id; S.pv.page = 1; S.pv.pages = 0; render(); return;
      case "pvVersion": S.pv.version = +d.v; S.pv.file = null; render(); return;
      case "pvPage": S.pv.page = Math.max(1, Math.min(S.pv.pages || 1, S.pv.page + +d.d)); render(); return;
      case "pvGo": if (d.v && +d.v !== S.pv.version && needsAppr(task(S.param))) { S.pv.version = +d.v; S.pv.file = null; pvSync(task(S.param)); } S.pv.page = +d.p; render(); $(".viewer") && $(".viewer").scrollIntoView({ behavior: "smooth", block: "start" }); return;
      case "pvZoom": S.pv.zoom = S.pv.zoom >= 1.5 ? 0.75 : S.pv.zoom + 0.25; render(); return;
      case "fTrack": S.f.track = d.v; shellKey = null; render(); return;
      case "fMode": S.f.mode = d.v; shellKey = null; render(); return;
      case "editStanding": return editStanding();
      case "saveStanding": return saveStanding(false);
      case "standingAuto": return saveStanding(true);
      case "openWk": return openWk(d.id);
      case "saveWk": return saveWk(d.id);
      case "copyNote": return copyNote();
      case "markSent": return markSent();
      case "digest": return showDigest(d.v);
      case "settings": menuClose(); return openSettings();
      case "addWs": return addWs();
      case "saveSettings": return saveSettings();
      case "help": menuClose(); return showHelp();
      case "as": return auth.demoSwitch(d.org);
      case "resetDemo": return store.reset();
      case "emptyDemo": return store.startEmpty();
      case "signout": return signOutNow("");
    }
  });
  let gMode = 0;
  document.addEventListener("keydown", (e) => {
    const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
    if (e.key === "Escape") {
      if (S.nt.editing && typing && e.target.dataset.nt) { S.nt.editing = null; render(); return; }
      closeDrawer(); if (S.menu) { S.menu = false; $("#userMenu").hidden = true; } return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && e.target.dataset && e.target.dataset.nt) { e.preventDefault(); saveNote(S.param); return; }
    if (typing) return;
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[tabindex='0'][data-act],[tabindex='0'][data-go]")) { e.preventDefault(); e.target.click(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (gMode) { gMode = 0; const map = { o: "#overview", w: "#workplan", a: "#approvals", u: "#updates" }; if (map[e.key]) location.hash = map[e.key]; return; }
    if (e.key === "g") { gMode = 1; setTimeout(() => (gMode = 0), 1200); return; }
    if (e.key === "?") { showHelp(); return; }
    if (e.key === "n" && isWF()) { e.preventDefault(); editTask(null); return; }
    if (e.key === "/") { e.preventDefault(); if (S.view !== "workplan") location.hash = "#workplan"; setTimeout(() => $("#fQ") && $("#fQ").focus(), 60); }
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("resize", () => { const st = $("#stage"); if (st) { st._drawn = null; schedule(); } });

  /* ---------------- sign-out & inactivity ---------------- */
  async function signOutNow(reason) { try { store.purge && store.purge(); } catch (e) {} await auth.signOut(); location.href = "login.html" + (reason ? "?reason=" + reason : ""); }
  function startIdleTimer() {
    if (DEMO || !cfg.idleMinutes) return;
    const limit = cfg.idleMinutes * 6e4; let last = Date.now(), warned = false, box = null, tick = null;
    const reset = () => { if (warned) return; last = Date.now(); };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) => document.addEventListener(ev, reset, { passive: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    function check() {
      const left = limit - (Date.now() - last);
      if (left <= 0) { clearInterval(tick); signOutNow("timeout"); return; }
      if (left <= 6e4 && !warned) {
        warned = true; box = document.createElement("div"); box.className = "idle"; box.setAttribute("role", "alertdialog");
        box.innerHTML = `<span>For security you'll be signed out in <b id="idleS">60</b> seconds.</span><button class="btn primary sm" id="idleStay">Stay signed in</button>`;
        document.body.appendChild(box);
        $("#idleStay").addEventListener("click", () => { warned = false; last = Date.now(); box.remove(); box = null; });
      }
      if (warned && box) { const s = $("#idleS"); if (s) s.textContent = Math.max(0, Math.ceil(left / 1000)); }
    }
    tick = setInterval(check, 1000);
  }

  /* ---------------- boot ---------------- */
  (async function boot() {
    try {
      S.me = await auth.getUser();
      if (!S.me) { location.replace("login.html" + (sessionStorage.getItem("yekum-portal-noaccess") ? "?error=no_access" : "")); return; }
      renderUser();
      S.d = await store.load();
      store.subscribe((t, rows) => { S.d[t] = rows; schedule(); });
      startIdleTimer();
      route();
    } catch (e) { console.error(e); S.err = e.message || String(e); render(); }
  })();
})();
