/* Sample data for DEMO MODE ONLY. Never loaded when the portal is connected to Supabase,
   and excluded from the production deployment by .vercelignore. Illustrative, not a real plan. */
window.PORTAL_DEMO = function () {
  const cfg = window.PORTAL_CONFIG, C = cfg.contactName, DAY = 864e5, now = Date.now();
  const ago = (d, h) => new Date(now - d * DAY - (h || 0) * 36e5).toISOString();
  const k = new Date(); k.setHours(0, 0, 0, 0); k.setDate(k.getDate() - 16);
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const WF = (n) => "Workframe · " + n;
  const tracks = [
    { name: "Brand & Identity", outcome: "A brand system that carries the yekum idea of giving across app, web and community.", input: "Brand decisions, approved voice, cause partners" },
    { name: "Platform & Product", outcome: "Clear product journeys for discover, connect and give, with a tested prototype.", input: "Product priorities, access to analytics and app builds" },
    { name: "Launch & Community", outcome: "A launch plan and the first community programme, ready to run.", input: "Launch dates, partner list, approvals on public copy" }
  ];
  let o = 0;
  const T = (id, track, title, s, e, lead, owner, extra) => Object.assign({
    id, ord: ++o, track, title, start_wk: s, end_wk: e, lead, owner, approver: C, status: "Not started", priority: "P2", pct: 0,
    evidence: "", deps: [], dependency: "", note: "", version: 0, submitted_at: null, completed_at: null, review_note: "",
    needs_approval: false, updated_at: null, updated_by: null
  }, extra || {});
  const tasks = [
    T("T01", tracks[0].name, "Brand discovery workshop and founder interviews", 1, 1, "Brand", "Founder", { status: "Done", pct: 100, completed_at: ago(9), updated_at: ago(9), updated_by: WF("Brand") }),
    T("T02", tracks[0].name, "Brand strategy: purpose, positioning and voice", 1, 2, "Brand", "Founder", { status: "Approved", pct: 100, needs_approval: true, version: 1, submitted_at: ago(6), completed_at: ago(4), priority: "P1", updated_at: ago(4), updated_by: C }),
    T("T03", tracks[0].name, "Brand guidelines: logo, colour, type, motion and imagery", 2, 3, "Design", "Founder", { status: "In review", pct: 95, needs_approval: true, version: 2, submitted_at: ago(3), priority: "P1", deps: ["T02"], note: "v2 tightens the mint palette and adds the motion principles for the network mark.", updated_at: ago(0, 2), updated_by: WF("Design") }),
    T("T04", tracks[0].name, "Voice and messaging kit for app, web and social", 3, 4, "Brand", "Marketing", { status: "In progress", pct: 40, deps: ["T02"], note: "Headlines and app microcopy drafted; social templates next.", updated_at: ago(1), updated_by: WF("Brand") }),
    T("T05", tracks[1].name, "Product audit and analytics review", 1, 2, "Product", "Product", { status: "Done", pct: 100, completed_at: ago(7), updated_at: ago(7), updated_by: WF("Product") }),
    T("T06", tracks[1].name, "Journey maps: discover, connect, give", 2, 3, "UX", "Product", { status: "In review", pct: 90, needs_approval: true, version: 1, submitted_at: ago(1), priority: "P1", note: "Three journeys mapped end to end with the giving moment at checkout.", updated_at: ago(1), updated_by: WF("UX") }),
    T("T07", tracks[1].name, "App home and studio screens: clickable prototype", 3, 5, "Design", "Product", { status: "In progress", pct: 25, needs_approval: true, deps: ["T03", "T06"], note: "Home layout explored in three directions.", updated_at: ago(4), updated_by: WF("Design") }),
    T("T08", tracks[1].name, "Cause-partner data model and reporting", 3, 4, "Data", "Operations", { status: "Blocked", pct: 15, note: "Waiting on access to the partner payout exports.", updated_at: ago(2), updated_by: WF("Data") }),
    T("T09", tracks[2].name, "Launch plan and milestone calendar", 2, 3, "Strategy", "Founder", { status: "Changes requested", pct: 70, needs_approval: true, version: 1, submitted_at: ago(5), review_note: "Move the city launch after the partner onboarding and add a soft-launch week.", updated_at: ago(2), updated_by: C }),
    T("T10", tracks[2].name, "Community programme: hosts, events and rewards", 4, 6, "Community", "Community", { needs_approval: true }),
    T("T11", tracks[2].name, "Launch website and waitlist", 5, 7, "Web", "Marketing", { needs_approval: true, deps: ["T03"] }),
    T("T12", tracks[2].name, "Weekly operating rhythm with the founder", 1, 12, "Programme", "Founder", { status: "In progress", pct: 20, note: "Monday priorities and Friday review agreed.", updated_at: ago(0, 5), updated_by: WF("Programme") })
  ];
  const f = (task, v, name, mime) => ({ id: task + "-v" + v + "-" + name, task_id: task, version: v, name, mime, size: 180000, path: "assets/demo/" + name, url: "assets/demo/" + name, uploaded_by: "Workframe", uploaded_at: ago(3) });
  return {
    programme: [{ id: "main", title: cfg.portalTitle, client: cfg.client.name, partner: "Workframe", sponsor: C, kickoff: ymd(k), last_client_update: ago(5), tracks,
      standing: "Brand is on track and the guidelines are ready for your sign-off. Platform work is moving, with one blocker on partner data access. The launch plan is being revised after your notes.",
      standing_updated_at: ago(0, 3), standing_updated_by: "Workframe" }],
    tasks,
    versions: [
      { id: "T02-v1", task_id: "T02", version: 1, submitted_at: ago(6), submitted_by: WF("Brand"), summary: "Purpose, positioning and voice.", outcome: "approved", reviewed_by: C, reviewed_at: ago(4) },
      { id: "T03-v1", task_id: "T03", version: 1, submitted_at: ago(8), submitted_by: WF("Design"), summary: "First guidelines draft.", outcome: "changes", review_note: "The green reads too bright on dark screens. Calm it down and show the mark in motion.", reviewed_by: C, reviewed_at: ago(6) },
      { id: "T03-v2", task_id: "T03", version: 2, submitted_at: ago(3), submitted_by: WF("Design"), summary: "Mint palette tightened; motion principles added.", outcome: "pending" },
      { id: "T06-v1", task_id: "T06", version: 1, submitted_at: ago(1), submitted_by: WF("UX"), summary: "Discover, connect and give journeys.", outcome: "pending" },
      { id: "T09-v1", task_id: "T09", version: 1, submitted_at: ago(5), submitted_by: WF("Strategy"), summary: "Launch milestones and calendar.", outcome: "changes", review_note: "Move the city launch after the partner onboarding and add a soft-launch week.", reviewed_by: C, reviewed_at: ago(2) }
    ],
    task_files: [
      f("T03", 1, "Yekum-Brand-Guidelines-v1.pdf", "application/pdf"),
      f("T03", 2, "Yekum-Brand-Guidelines-v2.pdf", "application/pdf"),
      f("T06", 1, "Journey-Maps-v1.png", "image/png"),
      f("T09", 1, "Launch-Plan-v1.pdf", "application/pdf")
    ],
    comments: [
      { id: "c1", task_id: "T03", version: 1, author: C, org: "client", body: "The green reads too bright on dark screens. Calm it down and show the mark in motion.", page: 2, resolved: true, parent_id: null, created_at: ago(6) },
      { id: "c2", task_id: "T03", version: 2, author: WF("Design"), org: "workframe", body: "Mint is now #BFF3DA on #070E0C, with gold kept to the single centre node. Motion is on page 3.", page: 3, resolved: false, parent_id: "c1", created_at: ago(3) },
      { id: "c3", task_id: "T03", version: 2, author: C, org: "client", body: "Can we see the mark animating on the app splash screen too?", page: 3, resolved: false, parent_id: null, created_at: ago(0, 4) }
    ],
    task_notes: [
      { id: "n1", task_id: "T03", title: "Before sign-off", body: "• Confirm splash animation timing (1.2s)\n• Export mark in SVG + Lottie\n• Share accessibility check on mint-on-dark", pinned: true, created_by: "Workframe", created_at: ago(1), updated_by: null, updated_at: null }
    ],
    weekly: Array.from({ length: 12 }, (_, i) => ({ id: "W" + String(i + 1).padStart(2, "0"), week: i + 1, focus: ["Discovery and founder interviews", "Strategy and journeys", "Guidelines and prototype", "Voice kit and data model", "Prototype testing", "Community programme", "Launch website", "Partner onboarding", "Soft launch", "Launch", "Measure and refine", "Handover"][i], shipped: i === 0 ? "T01 Discovery workshop\nT05 Product audit" : i === 1 ? "T02 Brand strategy" : "", decision: "", risk: "", next: "", note: "", sent_at: i < 2 ? ago(12 - i * 7) : null })),
    activity: [
      { id: "a1", at: ago(0, 3), ref: "Plan", actor: "Workframe", org: "workframe", text: "Updated the programme summary", kind: "meta" },
      { id: "a2", at: ago(0, 4), ref: "T03", actor: C, org: "client", text: "Commented on page 3: “Can we see the mark animating on the app splash screen too?”", kind: "comment" },
      { id: "a3", at: ago(1), ref: "T06", actor: WF("UX"), org: "workframe", text: "Submitted v1 for approval", kind: "approval" },
      { id: "a4", at: ago(2), ref: "T09", actor: C, org: "client", text: "Sent back v1: Move the city launch after the partner onboarding", kind: "approval" },
      { id: "a5", at: ago(2), ref: "T08", actor: WF("Data"), org: "workframe", text: "Status → Blocked · Waiting on access to the partner payout exports", kind: "task" },
      { id: "a6", at: ago(3), ref: "T03", actor: WF("Design"), org: "workframe", text: "Submitted v2 for approval", kind: "approval" },
      { id: "a7", at: ago(4), ref: "T02", actor: C, org: "client", text: "Approved v1", kind: "approval" }
    ]
  };
};
