// My Impact Hub app (hub.thatsjustgood.com). One page; screens are drawn from the API.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $("#app");
const BASE = location.hostname.startsWith("hub.") ? "" : "/hub";
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hrs = (n) => { const v = Math.round(Number(n || 0) * 100) / 100; return `${v.toLocaleString("en-US")} ${v === 1 ? "hour" : "hours"}`; };
const dateNice = (d) => new Date(d + (d.length === 10 ? "T12:00:00Z" : "")).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const href = (p) => BASE + (p.startsWith("/") ? p : "/" + p);
const toast = (m) => { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = m; document.body.append(t); setTimeout(() => t.remove(), 2800); };
const busy = (b, on, label) => { if (!b) return; b.disabled = on; if (on) { b.dataset.l = b.textContent; b.textContent = label || "Working…"; } else if (b.dataset.l) b.textContent = b.dataset.l; };
const pct = (a, b) => (b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const STATUS = {
  verified: `<span class="pill ok">Confirmed</span>`, awaiting_supervisor: `<span class="pill warn">Waiting on reply</span>`,
  unverified: `<span class="pill">Self-reported</span>`, declined: `<span class="pill hot">Declined</span>`,
};
const statusPill = (e) => (STATUS[e.status] || "") + (e.evidence === "proof" ? `<span class="pill sky">Photo proof</span>` : "");
const ageFrom = (d) => { if (!d) return null; const [y, m, dd] = d.split("-").map(Number), n = new Date(); return n.getFullYear() - y - (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < dd) ? 1 : 0); };
const approvalPill = (e) => (e.approval === "approved" ? `<span class="pill ok">Approved</span>` : e.approval === "returned" ? `<span class="pill hot">Sent back</span>` : e.group_id ? `<span class="pill">Waiting on leader</span>` : "");
const KINDS = { club: "Club", chapter: "Chapter", school: "School", company: "Company", nonprofit: "Nonprofit", faith: "Faith group", team: "Team", other: "Other" };
const badgeEl = (b, size = "") => `<span class="badge ${{ spark: "", shine: "shine", glow: "glow", legend: "legend", cause: "cause", streak: "streak", day: "day" }[b.tier] ?? ""}" aria-hidden="true" ${size}>${esc(b.label)}</span>`;

let sb = null, token = null, cfg = null, me = null, homeCache = null, trainingCatalog = null;

/* ---------------- API ---------------- */
async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (res.status === 401 && token) { await signOut(true); render(); throw new Error("Please sign in again."); }
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { status: res.status });
  return data;
}

/* ---------------- Sign-in ---------------- */
async function boot() {
  cfg = await fetch("/api/config").then((r) => r.json()).catch(() => ({ mode: "dev" }));
  if (cfg.mode === "live" && cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, storageKey: "tjg-hub" } });
    const { data } = await sb.auth.getSession();
    token = data.session?.access_token || null;
    sb.auth.onAuthStateChange((_e, s) => { const had = token; token = s?.access_token || null; if (!had && token) render(); });
  } else {
    try { token = localStorage.getItem("tjg-hub-dev"); } catch {}
  }
  $$("[data-tab]").forEach((a) => { a.href = href(a.dataset.tab === "home" ? "/" : "/" + a.dataset.tab); });
  $$(".hub-brand").forEach((a) => { a.href = href("/"); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || a.hasAttribute("download")) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith(BASE + "/") && u.pathname !== BASE && BASE) return;
    if (!BASE && (u.pathname.startsWith("/api/") || u.pathname.startsWith("/assets/"))) return;
    e.preventDefault();
    go(u.pathname + u.search);
  });
  window.addEventListener("popstate", render);
  render();
}
function go(path) { history.pushState(null, "", path.startsWith(BASE) ? path : href(path)); render(); }
async function signOut(silent) {
  try { if (sb) await sb.auth.signOut(); localStorage.removeItem("tjg-hub-dev"); } catch {}
  token = null; me = null; homeCache = null;
  if (!silent) go("/");
}

function chrome(signedIn) {
  $("#hub-nav").hidden = !signedIn; $("#hub-tabbar").hidden = !signedIn;
  $("#hub-account").innerHTML = signedIn ? `<button class="btn ghost small" type="button" id="so">Sign out</button>` : "";
  $("#so")?.addEventListener("click", () => signOut());
}
function mark(tab) { $$("[data-tab]").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === tab)); $$("[data-tab][aria-current]").forEach((a) => a.setAttribute("aria-current", "page")); }

function signinView(next) {
  chrome(false);
  const live = sb != null;
  if (!live && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    app.innerHTML = `<div class="signin card"><span class="pill sky">Coming soon</span><h1>My Impact Hub is almost ready</h1><p class="muted">We're putting the finishing touches on it. Join the waitlist and we'll invite you as soon as it opens.</p><div><a class="btn" href="https://thatsjustgood.com/impact-hub#waitlist">Join the waitlist</a></div></div>`;
    return;
  }
  app.innerHTML = `<div class="signin card">
    <h1>Sign in to My Impact Hub</h1>
    <p class="muted">${live ? "Enter your email and we'll send you a link to sign in. New here? The same link creates your free account." : "Test mode: the Hub isn't connected to its database yet, so anything you add is temporary."}</p>
    <form id="si" class="stack" style="gap:14px">
      <div class="field"><label for="si-email">Email</label><input id="si-email" type="email" required autocomplete="email" inputmode="email"></div>
      <div><button class="btn" type="submit">${live ? "Email me a sign-in link" : "Continue"}</button></div>
      <div id="si-msg" aria-live="polite"></div>
    </form>
    <p class="muted" style="font-size:.92rem">Tip: use your personal email so your record stays with you after you graduate or change jobs. You can join your school or company groups either way.</p>
  </div>`;
  $("#si").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#si-email").value.trim();
    if (!live) { token = `dev-member:${email.toLowerCase()}`; try { localStorage.setItem("tjg-hub-dev", token); } catch {} return render(); }
    const b = e.target.querySelector("button"); busy(b, true, "Sending…");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + (next || href("/")), shouldCreateUser: true } });
    busy(b, false);
    $("#si-msg").innerHTML = error ? `<div class="alert error">${esc(error.message)}</div>` : `<div class="alert success">Check your inbox for your sign-in link. You can close this tab.</div>`;
  });
}

function setupView(email, existing) {
  chrome(false);
  const legacy = Boolean(existing);
  app.innerHTML = `<div class="signin card">
    <h1>${legacy ? "One more thing" : "Welcome to My Impact Hub"}</h1>
    <p class="muted">${legacy ? "Add your birthday so we can keep your account set up the right way for your age." : "Set up your free profile. It takes 20 seconds."}</p>
    <form id="pf" class="stack" style="gap:14px" novalidate>
      <div class="field"><label for="pf-name">Your name</label><input id="pf-name" required autocomplete="name" value="${esc(existing?.name || "")}"></div>
      <div class="field"><label for="pf-bd">Birthday</label><input id="pf-bd" type="date" required max="${today()}" autocomplete="bday"></div>
      <div class="field" id="pf-parent" hidden><label for="pf-pe">Parent or guardian's email</label><input id="pf-pe" type="email" inputmode="email" autocomplete="off"><span class="muted" style="font-size:.9rem">Because you're under 18, we'll send them a link to see your record. Your account stays private: no public profile, first name and last initial only on leaderboards.</span></div>
      <p id="pf-young" class="alert" hidden>My Impact Hub is for ages 13 and up for now. A parent account for younger volunteers is coming soon.</p>
      <div class="field"><label for="pf-grad">Graduation year <span class="muted">(students, optional)</span></label><input id="pf-grad" inputmode="numeric" placeholder="2028" value="${esc(existing?.grad_year || "")}"></div>
      <div><button class="btn" type="submit">${legacy ? "Save" : "Create my profile"}</button></div>
      <div id="pf-msg" aria-live="polite"></div>
    </form>
    <p class="muted" style="font-size:.9rem">Signed in as ${esc(email)}. We never sell your data or show ads.</p>
  </div>`;
  const syncAge = () => { const a = ageFrom($("#pf-bd").value); $("#pf-parent").hidden = !(a != null && a >= 13 && a < 18); $("#pf-young").hidden = !(a != null && a < 13); };
  $("#pf-bd").addEventListener("change", syncAge); $("#pf-bd").addEventListener("input", syncAge);
  $("#pf").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button"); busy(b, true, "Saving…");
    try {
      const r = await api("/api/hub/me", { method: "POST", body: { name: $("#pf-name").value, birthdate: $("#pf-bd").value, parent_email: $("#pf-pe").value || null, grad_year: $("#pf-grad").value || null } });
      me = r.profile; homeCache = null;
      const pending = sessionStorage.getItem("tjg-hub-join"); sessionStorage.removeItem("tjg-hub-join");
      if (pending) return go(`/join/${pending}`);
      go("/");
    } catch (err) { busy(b, false); $("#pf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}

/* ---------------- Router ---------------- */
async function render() {
  const path = (location.pathname.slice(BASE.length) || "/").replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  window.scrollTo(0, 0);
  try {
    // Public screens: no sign-in needed
    if (parts[0] === "confirm") return await confirmView(parts[1]);
    if (parts[0] === "verify") return await verifyView(parts[1]);
    if (parts[0] === "parent") return await parentView(parts[1]);
    if (!token) { if (parts[0] === "join") sessionStorage.setItem("tjg-hub-join", parts[1]); return signinView(location.pathname); }
    if (!me) {
      const r = await api("/api/hub/me");
      if (!r.profile) { if (parts[0] === "join") sessionStorage.setItem("tjg-hub-join", parts[1]); return setupView(r.email); }
      me = r.profile;
    }
    if (!me.birthdate) return setupView(me.email, me);
    chrome(true);
    app.innerHTML = `<p class="app-loading">Loading…</p>`;
    const [a, b, c] = parts;
    if (!a) { mark("home"); return await homeView(); }
    if (a === "log") { mark("log"); return await logView(); }
    if (a === "hours") { mark("hours"); return await hoursView(); }
    if (a === "projects" && !b) { mark("hours"); return await projectsView(); }
    if (a === "projects" && b === "new") { mark("hours"); return await projectFormView(); }
    if (a === "projects") { mark("hours"); return await projectView(b, c); }
    if (a === "memories") { mark("hours"); return await memoriesView(); }
    if (a === "unwrapped") { mark("hours"); return await unwrappedView(b); }
    if (a === "badges") { mark("points"); return await badgesView(); }
    if (a === "points") { mark("points"); return await pointsView(); }
    if (a === "learn" && !b) { mark("learn"); return await learnView(); }
    if (a === "learn" && b === "story") { mark("learn"); return await storyView(c); }
    if (a === "learn" && b === "training") { mark("learn"); return await trainingView(c); }
    if (a === "pro") { mark("transcripts"); return await proView(); }
    if (a === "resume") { mark("transcripts"); return await resumeView(); }
    if (a === "groups" && !b) { mark("groups"); return await groupsView(); }
    if (a === "groups" && b) { mark("groups"); return await groupView(b, c || "overview"); }
    if (a === "join") { mark("groups"); return await joinView(b); }
    if (a === "transcripts") { mark("transcripts"); return await transcriptsView(); }
    app.innerHTML = `<div class="card"><h1>Page not found</h1><a class="btn" href="${href("/")}">Go home</a></div>`;
  } catch (e) {
    app.innerHTML = `<div class="alert error">${esc(e.message)}</div>`;
  }
}

/* ---------------- Shared pieces ---------------- */
const KIND_PILL = (e) => (e.kind === "act" ? `<span class="pill sun">Act of good</span>` : e.kind === "ongoing" ? (e.end_date ? `<span class="pill">Commitment</span>` : `<span class="pill sky">Still going</span>`) : "");
const dateLine = (e) => (e.kind === "ongoing" ? (e.end_date ? `${dateNice(e.date)} to ${dateNice(e.end_date)}` : `Since ${dateNice(e.date)}`) : dateNice(e.date));
const thumbs = (e, removable) => (e.photos?.length ? `<div class="thumbs">${e.photos.map((u, i) => `<span class="thumb"><a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Photo ${i + 1} from ${esc(e.activity)}" loading="lazy"></a>${removable ? `<button type="button" class="thumb-x" data-rmphoto="${e.id}:${i}" aria-label="Remove photo ${i + 1}">×</button>` : ""}</span>`).join("")}</div>` : "");
const monthName = (m) => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric" });
const impactTabs = (cur) => `<nav class="subtabs" aria-label="My impact">${[["/hours", "Activity"], ["/projects", "Skills projects"], ["/memories", "Memory book"], ["/unwrapped", "Impact Unwrapped"]].map(([p, l]) => `<a href="${href(p)}" ${p === cur ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
const impactHead = (cur, action = `<a class="btn" href="${href("/log")}">Log impact</a>`) => `<div class="row between"><h1>My impact</h1>${action}</div>${impactTabs(cur)}`;
const uploadPhotos = async (entryId, files) => {
  let failed = 0;
  for (const f of files) { try { await api(`/api/hub/entries/${entryId}/photo`, { method: "POST", body: await photoPayload(f) }); } catch { failed++; } }
  return failed;
};

/* ---------------- Home ---------------- */
const num1 = (n) => Math.round(n * 100) / 100;
async function homeView() {
  const h = homeCache = await api("/api/hub/home");
  const first = esc(h.profile.name.split(" ")[0]);
  const year = new Date().getFullYear();
  app.innerHTML = `<div class="stack-lg">
    <div class="row between"><h1>Hi ${first}</h1><a class="btn" href="${href("/log")}">Log impact</a></div>
    ${h.teen && h.teen.parent_status !== "approved" ? `<div class="alert" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between"><span>${h.teen.parent_status === "revoked" ? "Your parent removed their approval. Your account stays private." : `We sent your parent (${esc(h.teen.parent_email)}) a link to approve your account. Until then, your name stays off group leaderboards.`}</span><button class="btn ghost small" type="button" id="re-parent">Send it again</button></div>` : ""}
    <a class="card points-card" href="${href("/points")}">
      <div class="row between"><span class="pill sun">${esc(h.points.status.name)} status</span><span class="meta">${esc(h.points.lifetime.points.toLocaleString())} lifetime points</span></div>
      <div class="row between" style="align-items:flex-end"><b class="points-big">${esc(h.points.year.points.toLocaleString())}</b><span>${h.points.year.year} status points</span></div>
      <div class="bar"><i style="width:${pct(h.points.year.next?.progress ?? 1, 1)}%"></i></div>
      <span class="meta">${h.points.year.next ? `${esc(h.points.year.next.needed.toLocaleString())} more this year for ${esc(h.points.year.next.name)}` : "Top status for the year"}${h.points.waiting_to_double ? ` · ${esc(h.points.waiting_to_double)} more points waiting on confirmation` : ""}</span>
    </a>
    <div class="kpis">
      <div class="kpi"><b>${esc(h.totals.verified)}</b><span>confirmed hours</span></div>
      <div class="kpi"><b>${esc(h.totals.pending)}</b><span>hours waiting on a reply</span></div>
      <div class="kpi"><b>${esc(num1(h.totals.proof + h.totals.self))}</b><span>self-reported hours${h.totals.proof ? `, ${esc(h.totals.proof)} with photo proof` : ""}</span></div>
      <div class="kpi"><b>${esc(h.totals.acts)}</b><span>acts of good and commitments</span></div>
    </div>
    <div class="grid2">
      <div class="stack">
        ${h.ongoing.length ? `<div class="card"><div class="row between"><h2>Still going</h2><a class="btn ghost small" href="${href("/hours")}">Update</a></div>
          <div class="list">${h.ongoing.map((e) => `<div style="display:grid;gap:4px;justify-content:stretch"><div class="row between"><b>${esc(e.activity)}</b><span>${esc(e.amount)}</span></div><span class="meta">${esc(dateLine(e))}${e.org_name ? " · " + esc(e.org_name) : ""}</span></div>`).join("")}</div></div>` : ""}
        <div class="card">
          <div class="row between"><h2>My groups</h2><a class="btn ghost small" href="${href("/groups")}">Join or create</a></div>
          ${h.groups.length ? `<div class="list">${h.groups.map((g) => `<a class="rowlink" href="${href("/groups/" + g.id)}" style="display:grid;gap:8px">
            <div class="row between"><b>${esc(g.name)}</b>${g.to_review ? `<span class="pill hot">${g.to_review} to review</span>` : g.role === "leader" ? `<span class="pill sky">Leader</span>` : ""}</div>
            ${g.goal_hours ? `<div class="bar"><i style="width:${pct(g.group_hours, g.goal_hours)}%"></i></div><span class="meta">${esc(g.group_hours)} of ${esc(g.goal_hours)} group hours${g.goal_label ? " · " + esc(g.goal_label) : ""}</span>` : `<span class="meta">${hrs(g.group_hours)} approved for the group</span>`}
            ${g.per_member_hours ? `<span class="meta">You: ${esc(g.my_hours)} of ${esc(g.per_member_hours)} required hours</span>` : ""}
          </a>`).join("")}</div>` : `<p class="muted">You're not in a group yet. Got a join code from your club, school or company? Add it under Groups.</p>`}
        </div>
        <div class="card">
          <div class="row between"><h2>Recent activity</h2><a class="btn ghost small" href="${href("/hours")}">See all</a></div>
          ${h.recent.length ? `<div class="list">${h.recent.map((e) => entryRow(e)).join("")}</div>` : `<div class="empty"><p>Nothing logged yet.</p><a class="btn small" href="${href("/log")}">Log your first activity</a></div>`}
        </div>
      </div>
      <div class="stack">
        <a class="card challenge-card" href="${href("/points")}"><span class="pill">This month's challenge</span><h2>${esc(h.points.challenge.title)}</h2><p class="muted" style="margin:0">${esc(h.points.challenge.how)}. Finish for 100 bonus points.</p><div class="bar"><i style="width:${pct(h.points.challenge.done, h.points.challenge.goal)}%"></i></div><span class="meta">${Math.min(h.points.challenge.done, h.points.challenge.goal)} of ${h.points.challenge.goal} logged${h.points.challenge.complete ? " · Complete!" : ""}</span></a>
        <a class="card unwrap-teaser" href="${href("/unwrapped")}"><span class="pill sun">Impact Unwrapped</span><h2>Your ${year} in good</h2><p>Your hours, causes, badges and favorite photos from the year, ready to share.</p></a>
        <div class="card">
          <div class="row between"><h2>Skills projects</h2><a class="btn ghost small" href="${href("/projects")}">${h.projects.length ? "All projects" : "Start one"}</a></div>
          ${h.projects.length ? `<div class="list">${h.projects.map((p) => `<a class="rowlink" href="${href("/projects/" + p.id)}"><span><b>${esc(p.title)}</b><br><span class="meta">${esc(p.skill)}${p.org_name ? " · " + esc(p.org_name) : ""}</span></span><span class="pill sky">Active</span></a>`).join("")}</div>`
            : `<p class="muted">Use what you do at work for a cause: a logo for a shelter, a website for a food bank, books for a nonprofit.</p>`}
        </div>
        <div class="card">
          <div class="row between"><h2>Badges</h2><a class="btn ghost small" href="${href("/badges")}">All badges</a></div>
          ${h.badges.earned.length ? `<div class="badge-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${h.badges.earned.map((b) => `<div style="display:grid;justify-items:center;gap:6px;text-align:center">${badgeEl(b)}<small>${esc(b.name)}</small></div>`).join("")}</div>` : `<p class="muted">Your first badge comes with your first confirmed activity.</p>`}
          ${h.badges.next.length ? `<div class="stack" style="gap:10px"><b>Almost there</b>${h.badges.next.map((b) => `<div style="display:grid;gap:6px"><div class="row between"><span>${esc(b.name)}</span><span class="meta">${pct(b.progress, 1)}%</span></div><div class="bar"><i style="width:${pct(b.progress, 1)}%"></i></div></div>`).join("")}</div>` : ""}
        </div>
        <div class="card">
          <div class="row between"><h2>${h.pro.ok ? "Pro" : "Go Pro"}</h2>${h.pro.ok ? `<span class="pill ok">Included${h.pro.own ? "" : " with " + esc(h.pro.via)}</span>` : `<span class="pill sun">$5 a month</span>`}</div>
          ${h.pro.ok ? `<p class="muted" style="margin:0">Verified transcripts and your service resume for college, scholarships and jobs.</p><div class="row" style="gap:8px"><a class="btn small" href="${href("/transcripts")}">Transcripts</a><a class="btn ghost small" href="${href("/resume")}">Service resume</a></div>`
            : `<p class="muted" style="margin:0">Verified transcripts with a check code, awards tracking and a service resume for applications.</p><div><a class="btn small" href="${href("/pro")}">See Pro</a></div>`}
        </div>
      </div>
    </div>
  </div>`;
  $("#re-parent")?.addEventListener("click", async (e) => { busy(e.target, true, "Sending…"); try { await api("/api/hub/me/parent-resend", { method: "POST" }); toast("Sent."); } catch (err) { toast(err.message); } busy(e.target, false); });
}
const entryRow = (e, removable) => `<div class="entry" style="display:grid;gap:6px;justify-content:stretch">
  <div class="row between"><b>${esc(e.activity)}</b><span class="amt">${e.amount === "Act of good" ? "" : esc(e.amount || hrs(e.hours))}</span></div>
  <div class="row between"><span class="meta">${esc(dateLine(e))}${e.org_name ? " · " + esc(e.org_name) : ""}</span><span class="row" style="gap:6px">${KIND_PILL(e)}${statusPill(e)}${approvalPill(e)}</span></div>
  ${thumbs(e, removable)}
  ${e.approval === "returned" && e.return_note ? `<span class="meta">Leader note: ${esc(e.return_note)}</span>` : ""}
</div>`;

/* ---------------- Log impact ---------------- */
async function logView() {
  const h = homeCache || await api("/api/hub/home");
  const params = new URLSearchParams(location.search);
  const kinds = [["hours", "Time I spent", "A shift, an event, a day of service"], ["act", "Something I did", "Rescued a pup, gave blood, ran a drive"], ["ongoing", "Ongoing commitment", "Fostering, mentoring, a weekly route"]];
  const startKind = kinds.some(([k]) => k === params.get("kind")) ? params.get("kind") : "hours";
  const proj = h.projects.find((p) => p.id === params.get("project"));
  app.innerHTML = `<div class="stack-lg" style="max-width:780px">
    <h1>Log your impact</h1>
    ${h.recentActivities.length ? `<div class="card"><b>Do it again</b><p class="muted" style="margin-top:-6px">Tap something you've logged before to fill in the details.</p><div class="row">${h.recentActivities.map((r, i) => `<button class="btn ghost small" type="button" data-again="${i}">${esc(r.activity)}</button>`).join("")}</div></div>` : ""}
    <form id="lf" class="card" novalidate>
      <fieldset class="seg"><legend>What are you logging?</legend>
        ${kinds.map(([k, l, d]) => `<label class="seg-opt"><input type="radio" name="kind" value="${k}" ${k === startKind ? "checked" : ""}><span><b>${l}</b><small>${d}</small></span></label>`).join("")}
      </fieldset>
      <div class="form-row">
        <div class="field"><label for="lf-cause">Cause</label><select id="lf-cause" name="cause"><option value="">Choose one</option>${h.causes.map((c) => `<option value="${c.code}" ${proj?.cause === c.code ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></div>
        <div class="field org-field"><label for="lf-org">Organization</label><input id="lf-org" name="org_name" maxlength="140" placeholder="Start typing: Community Food Bank" value="${esc(proj?.org_name || "")}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="lf-orgs" aria-autocomplete="list"><input type="hidden" name="org_id" id="lf-orgid"><ul id="lf-orgs" class="org-list" role="listbox" hidden></ul></div>
      </div>
      <div id="lf-ideas" class="ideas" aria-live="polite"></div>
      <div class="field"><label for="lf-act">What did you do?</label><input id="lf-act" name="activity" required maxlength="140" placeholder="Sorted food at the food bank"></div>
      ${h.projects.length ? `<div class="field" data-for="hours act"><label for="lf-proj">Part of a skills project? <span class="muted">(optional)</span></label><select id="lf-proj" name="project_id"><option value="">No</option>${h.projects.map((p) => `<option value="${p.id}" ${proj?.id === p.id ? "selected" : ""}>${esc(p.title)}</option>`).join("")}</select></div>`
        : `<p class="muted" data-for="hours" style="font-size:.95rem;margin:0">Using your work skills for a cause? <a href="${href("/projects/new")}">Start a skills project</a> to track it from start to finish.</p>`}
      <div class="form-row">
        <div class="field"><label for="lf-date" id="lf-date-l">Date</label><input id="lf-date" name="date" type="date" required max="${today()}" value="${today()}"></div>
        <div class="field" data-for="ongoing"><label for="lf-end">End date <span class="muted">(leave blank if it's still going)</span></label><input id="lf-end" name="end_date" type="date" max="${today()}"></div>
        <div class="field" data-for="hours act"><label for="lf-hours" id="lf-hours-l">Hours</label><input id="lf-hours" name="hours" type="number" inputmode="decimal" min="0" max="24" step="0.25" placeholder="2"></div>
      </div>
      <div class="form-row" data-for="act ongoing">
        <div class="field"><label for="lf-qty">How many? <span class="muted">(optional)</span></label><input id="lf-qty" name="quantity" type="number" inputmode="numeric" min="1" step="1" placeholder="1"></div>
        <div class="field"><label for="lf-unit">Of what?</label><input id="lf-unit" name="unit" maxlength="40" placeholder="pets, meals, trees"></div>
        <div class="field" data-for="ongoing"><label for="lf-hours2">Total hours so far <span class="muted">(optional)</span></label><input id="lf-hours2" type="number" inputmode="decimal" min="0" max="2000" step="0.5"></div>
      </div>
      ${h.groups.length ? `<div class="field"><label for="lf-group">Count it toward a group</label><select id="lf-group" name="group_id"><option value="">Just for me</option>${h.groups.map((g) => `<option value="${g.id}" ${params.get("group") === g.id ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></div>` : ""}
      <fieldset class="stack" style="border:0;padding:0;margin:0;gap:10px">
        <legend style="font-weight:700;padding:0;margin-bottom:6px">Who can confirm it?</legend>
        <p id="lf-orgnote" class="alert success" hidden></p>
        <p class="muted" style="font-size:.95rem" id="lf-contact-help">We'll email them one link to confirm, and remind them if they don't reply. Confirmed activity earns full points and counts toward badges and transcripts. For a foster or rescue, this is usually someone at the shelter or rescue group.</p>
        <div class="form-row" id="lf-contact">
          <div class="field"><label for="lf-sn">Their name</label><input id="lf-sn" name="supervisor_name" maxlength="120" autocomplete="off"></div>
          <div class="field"><label for="lf-se">Their email</label><input id="lf-se" name="supervisor_email" type="email" inputmode="email" maxlength="160" autocomplete="off"></div>
        </div>
        <label class="check"><input type="checkbox" id="lf-none" name="no_contact"><span>No one to ask right now. It will count as self-reported (half points) until someone confirms it.</span></label>
      </fieldset>
      <div class="field"><label for="lf-ref">What did you learn or notice? <span class="muted">(optional)</span></label><textarea id="lf-ref" name="reflection" rows="3" maxlength="2000"></textarea></div>
      <div class="field"><label for="lf-photo">Photos for your memory book <span class="muted">(up to 3, optional)</span></label><input id="lf-photo" type="file" accept="image/*" multiple><div id="lf-previews" class="thumbs"></div><span class="muted" style="font-size:.9rem">Your photos show up in your memory book and your Impact Unwrapped at the end of the year.</span></div>
      <label class="check"><input type="checkbox" id="lf-honor" name="honor"><span>I confirm this is true and accurate.</span></label>
      <div><button class="btn" type="submit">Save</button></div>
      <div id="lf-msg" aria-live="polite"></div>
    </form>
  </div>`;
  const f = $("#lf");
  let photos = [];
  const kindNow = () => f.querySelector("input[name=kind]:checked").value;
  const sync = () => {
    const k = kindNow();
    $$("[data-for]", f).forEach((el) => { el.hidden = !el.dataset.for.split(" ").includes(k); });
    $("#lf-date-l").textContent = k === "ongoing" ? "Start date" : "Date";
    $("#lf-hours-l").innerHTML = k === "hours" ? "Hours" : `Hours <span class="muted">(optional)</span>`;
    $("#lf-act").placeholder = { hours: "Sorted food at the food bank", act: "Rescued a pup from the highway", ongoing: "Fostered a litter of puppies" }[k];
  };
  const ideas = () => {
    const list = h.ideas[f.cause.value] || [];
    $("#lf-ideas").innerHTML = list.length ? `<span class="meta">Ideas:</span>${list.map(([k, a, u], i) => `<button type="button" class="chip" data-idea="${i}">${esc(a)}</button>`).join("")}` : "";
    $$("[data-idea]").forEach((b) => b.addEventListener("click", () => {
      const [k, a, u] = list[Number(b.dataset.idea)];
      f.activity.value = a; f.querySelector(`input[name=kind][value=${k}]`).checked = true; f.unit.value = u || ""; sync(); f.activity.focus();
    }));
  };
  const previews = () => {
    $("#lf-previews").innerHTML = photos.map((p, i) => `<span class="thumb"><img src="${p.url}" alt="Photo ${i + 1} to upload"><button type="button" class="thumb-x" data-unpick="${i}" aria-label="Remove photo ${i + 1}">×</button></span>`).join("");
    $$("[data-unpick]").forEach((b) => b.addEventListener("click", () => { URL.revokeObjectURL(photos[b.dataset.unpick].url); photos.splice(Number(b.dataset.unpick), 1); previews(); }));
  };
  $("#lf-photo").addEventListener("change", (e) => {
    const picked = [...e.target.files];
    if (photos.length + picked.length > 3) toast("You can add up to 3 photos. We kept the first ones.");
    photos = [...photos, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 3);
    e.target.value = ""; previews();
  });
  $$("input[name=kind]", f).forEach((r) => r.addEventListener("change", sync));
  f.cause.addEventListener("change", ideas);
  $$("[data-again]").forEach((b) => b.addEventListener("click", () => {
    const r = h.recentActivities[Number(b.dataset.again)];
    f.querySelector(`input[name=kind][value=${r.kind || "hours"}]`).checked = true;
    f.activity.value = r.activity || ""; f.org_name.value = r.org_name || ""; f.cause.value = r.cause || ""; f.unit.value = r.unit || "";
    setOrg(null);
    f.supervisor_name.value = r.supervisor_name || ""; f.supervisor_email.value = r.supervisor_email || ""; f.hours.value = Number(r.hours) > 0 && r.kind !== "ongoing" ? r.hours : "";
    if (f.group_id && r.group_id) f.group_id.value = r.group_id;
    if (f.project_id && r.project_id) f.project_id.value = r.project_id;
    sync(); ideas(); f.date.focus();
  }));
  // Organization directory: pick a saved organization and the request goes to their contact automatically
  let orgTimer, orgPicked = null;
  const orgList = $("#lf-orgs"), orgInput = $("#lf-org");
  const setOrg = (o) => {
    orgPicked = o; $("#lf-orgid").value = o?.id || "";
    const auto = Boolean(o?.has_contact);
    $("#lf-orgnote").hidden = !auto;
    if (auto) $("#lf-orgnote").innerHTML = `We'll send this to ${esc(o.name)}'s volunteer contact to confirm. <button type="button" class="linkish" id="lf-other">Ask someone else</button>`;
    $("#lf-contact").hidden = auto; $("#lf-contact-help").hidden = auto;
    $("#lf-other")?.addEventListener("click", () => { $("#lf-orgnote").hidden = true; $("#lf-contact").hidden = false; $("#lf-contact-help").hidden = false; $("#lf-orgid").value = ""; f.supervisor_email.focus(); });
  };
  const closeOrgs = () => { orgList.hidden = true; orgInput.setAttribute("aria-expanded", "false"); };
  orgInput.addEventListener("input", () => {
    if (orgPicked && orgInput.value !== orgPicked.name) setOrg(null);
    clearTimeout(orgTimer);
    const q = orgInput.value.trim();
    if (q.length < 2) return closeOrgs();
    orgTimer = setTimeout(async () => {
      try {
        const { orgs } = await api(`/api/hub/orgs?q=${encodeURIComponent(q)}`);
        if (!orgs.length) return closeOrgs();
        orgList.innerHTML = orgs.map((o, i) => `<li role="option" tabindex="-1" data-o="${i}"><b>${esc(o.name)}</b>${o.has_contact ? `<span class="meta">Confirms on My Impact Hub</span>` : ""}</li>`).join("");
        orgList.hidden = false; orgInput.setAttribute("aria-expanded", "true");
        $$("[data-o]", orgList).forEach((li) => li.addEventListener("mousedown", (ev) => { ev.preventDefault(); const o = orgs[Number(li.dataset.o)]; orgInput.value = o.name; setOrg(o); closeOrgs(); }));
      } catch { closeOrgs(); }
    }, 200);
  });
  orgInput.addEventListener("blur", () => setTimeout(closeOrgs, 150));
  $("#lf-none").addEventListener("change", (e) => { $("#lf-contact").hidden = e.target.checked || Boolean(orgPicked?.has_contact && $("#lf-orgid").value); });
  sync(); ideas();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = f.querySelector("button[type=submit]"); busy(b, true, "Saving…");
    const data = Object.fromEntries(new FormData(f)); data.honor = $("#lf-honor").checked; data.no_contact = $("#lf-none").checked;
    if (!data.org_id) delete data.org_id;
    const k = data.kind;
    if (k === "ongoing") { data.hours = $("#lf-hours2").value; delete data.project_id; } else { delete data.end_date; }
    if (k === "hours") { delete data.quantity; delete data.unit; }
    try {
      const { entry } = await api("/api/hub/entries", { method: "POST", body: data });
      if (photos.length) { busy(b, true, "Adding photos…"); const failed = await uploadPhotos(entry.id, photos.map((p) => p.file)); if (failed) toast(`Saved, but ${failed} photo${failed > 1 ? "s" : ""} didn't upload. You can add them from My impact.`); }
      homeCache = null;
      toast(entry.status === "awaiting_supervisor" ? "Saved. We emailed them to confirm." : "Saved as self-reported.");
      go(data.project_id ? "/projects/" + data.project_id : "/hours");
    } catch (err) { busy(b, false); $("#lf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}
async function photoPayload(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.85);
  return { content_type: "image/jpeg", data_base64: url.split(",")[1] };
}

/* ---------------- My impact: activity ---------------- */
async function hoursView() {
  const { entries } = await api("/api/hub/entries");
  app.innerHTML = `<div class="stack-lg">
    ${impactHead("/hours")}
    <div class="card">${entries.length ? `<div class="list">${entries.map((e) => `<div style="display:grid;gap:8px;justify-content:stretch">${entryRow(e, e.approval !== "approved")}
      <div class="row" style="gap:8px">
        ${e.kind === "ongoing" && !e.end_date ? `<button class="btn ghost small" type="button" data-finish="${e.id}" data-start="${e.date}">Mark it finished</button>` : ""}
        ${(e.photos?.length || 0) < 3 ? `<label class="btn ghost small file-btn">Add photo<input type="file" accept="image/*" multiple data-addphoto="${e.id}" data-left="${3 - (e.photos?.length || 0)}"></label>` : ""}
        ${e.status === "awaiting_supervisor" ? `<button class="btn ghost small" type="button" data-resend="${e.id}">Send the confirm email again</button>` : ""}
        ${e.approval !== "approved" ? `<button class="btn ghost small" type="button" data-del="${e.id}">Delete</button>` : ""}
      </div></div>`).join("")}</div>` : `<div class="empty"><p>Nothing logged yet.</p><a class="btn small" href="${href("/log")}">Log your first activity</a></div>`}</div>
  </div>`;
  $$("[data-resend]").forEach((b) => b.addEventListener("click", async () => { busy(b, true, "Sending…"); try { await api(`/api/hub/entries/${b.dataset.resend}/resend`, { method: "POST" }); toast("Sent again."); } catch (e) { toast(e.message); } busy(b, false); }));
  $$("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again to delete"; return; }
    try { await api(`/api/hub/entries/${b.dataset.del}`, { method: "DELETE" }); homeCache = null; hoursView(); } catch (e) { toast(e.message); }
  }));
  $$("[data-addphoto]").forEach((inp) => inp.addEventListener("change", async () => {
    const files = [...inp.files].slice(0, Number(inp.dataset.left));
    if (inp.files.length > files.length) toast("You can add up to 3 photos per activity.");
    toast("Adding photos…");
    const failed = await uploadPhotos(inp.dataset.addphoto, files);
    if (failed) toast("A photo didn't upload. Try again."); else toast("Added to your memory book.");
    hoursView();
  }));
  $$("[data-rmphoto]").forEach((b) => b.addEventListener("click", async () => {
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Remove?"; b.classList.add("sure"); return; }
    const [id, i] = b.dataset.rmphoto.split(":");
    try { await api(`/api/hub/entries/${id}/photos/${i}`, { method: "DELETE" }); hoursView(); } catch (e) { toast(e.message); }
  }));
  $$("[data-finish]").forEach((b) => b.addEventListener("click", () => {
    const row = b.parentNode;
    row.innerHTML = `<div class="field" style="min-width:200px"><label for="fe-${b.dataset.finish}">When did it end?</label><input id="fe-${b.dataset.finish}" type="date" min="${b.dataset.start}" max="${today()}" value="${today()}"></div><button class="btn small" type="button" id="fs-${b.dataset.finish}">Save</button>`;
    $(`#fs-${b.dataset.finish}`).addEventListener("click", async (ev) => {
      busy(ev.target, true);
      try { await api(`/api/hub/entries/${b.dataset.finish}`, { method: "PATCH", body: { end_date: $(`#fe-${b.dataset.finish}`).value } }); homeCache = null; toast("Nice work. It's marked finished."); hoursView(); }
      catch (e) { busy(ev.target, false); toast(e.message); }
    });
  }));
}

/* ---------------- Skills projects ---------------- */
async function projectsView() {
  const { projects } = await api("/api/hub/projects");
  app.innerHTML = `<div class="stack-lg">
    ${impactHead("/projects", `<a class="btn" href="${href("/projects/new")}">Start a project</a>`)}
    <p class="muted" style="max-width:60ch">Use your work skills for a cause: design, legal, marketing, tech, accounting and more. Log hours to the project as you go, then mark it done with what you delivered. Finished projects show on your transcript.</p>
    ${projects.length ? `<div class="project-grid">${projects.map((p) => `<a class="card rowlink project-card" href="${href("/projects/" + p.id)}">
      <div class="row between"><span class="pill sky">${esc(p.skill)}</span>${p.status === "completed" ? `<span class="pill ok">Done</span>` : `<span class="pill">Active</span>`}</div>
      <h2>${esc(p.title)}</h2>
      <span class="meta">${p.org_name ? esc(p.org_name) + " · " : ""}Started ${esc(dateNice(p.start_date))}</span>
      <span><b>${esc(p.total_hours)}</b> hours logged${p.verified_hours !== p.total_hours ? `, ${esc(p.verified_hours)} confirmed` : ""}</span>
    </a>`).join("")}</div>` : `<div class="card empty"><p>No projects yet.</p><a class="btn small" href="${href("/projects/new")}">Start your first project</a></div>`}
  </div>`;
}
async function projectFormView(existing) {
  const h = homeCache || await api("/api/hub/home");
  const p = existing || {};
  app.innerHTML = `<div class="stack-lg" style="max-width:760px">
    <h1>${existing ? "Edit project" : "Start a skills project"}</h1>
    <form id="pf" class="card" novalidate>
      <div class="field"><label for="pf-t">Project name</label><input id="pf-t" name="title" required maxlength="140" value="${esc(p.title || "")}" placeholder="New logo for Paws Rescue"></div>
      <div class="form-row">
        <div class="field"><label for="pf-s">Main skill</label><select id="pf-s" name="skill" required><option value="">Choose one</option>${h.skills.map((s) => `<option ${p.skill === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></div>
        <div class="field"><label for="pf-c">Cause</label><select id="pf-c" name="cause"><option value="">Choose one</option>${h.causes.map((c) => `<option value="${c.code}" ${p.cause === c.code ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="pf-o">Who is it for?</label><input id="pf-o" name="org_name" maxlength="140" value="${esc(p.org_name || "")}" placeholder="Paws Rescue of Dallas"></div>
        <div class="field"><label for="pf-d">Start date</label><input id="pf-d" name="start_date" type="date" value="${esc(p.start_date || today())}"></div>
      </div>
      <div class="field"><label for="pf-desc">What's the goal? <span class="muted">(optional)</span></label><textarea id="pf-desc" name="description" rows="3" maxlength="2000" placeholder="A new logo and brand colors they can use on adoption flyers.">${esc(p.description || "")}</textarea></div>
      <div><button class="btn" type="submit">${existing ? "Save changes" : "Start project"}</button></div>
      <div id="pf-msg" aria-live="polite"></div>
    </form>
  </div>`;
  $("#pf").addEventListener("submit", async (e) => {
    e.preventDefault(); const b = e.target.querySelector("button"); busy(b, true, "Saving…");
    try {
      const body = Object.fromEntries(new FormData(e.target));
      const { project } = existing ? await api(`/api/hub/projects/${existing.id}`, { method: "PATCH", body }) : await api("/api/hub/projects", { method: "POST", body });
      homeCache = null; go("/projects/" + project.id);
    } catch (err) { busy(b, false); $("#pf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}
async function projectView(id, mode) {
  const { project: p } = await api(`/api/hub/projects/${id}`);
  if (mode === "edit") return projectFormView(p);
  const done = p.status === "completed";
  app.innerHTML = `<div class="stack-lg" style="max-width:880px">
    <a class="meta" href="${href("/projects")}">‹ Skills projects</a>
    <div class="row between"><div><div class="row" style="gap:8px"><span class="pill sky">${esc(p.skill)}</span>${done ? `<span class="pill ok">Done ${esc(dateNice(p.completed_on))}</span>` : `<span class="pill">Active</span>`}</div><h1 style="margin-top:8px">${esc(p.title)}</h1><p class="muted">${p.org_name ? esc(p.org_name) + " · " : ""}Started ${esc(dateNice(p.start_date))}</p></div>
      ${done ? "" : `<a class="btn" href="${href("/log?project=" + p.id)}">Log hours to this project</a>`}</div>
    <div class="kpis"><div class="kpi"><b>${esc(p.total_hours)}</b><span>hours logged</span></div><div class="kpi"><b>${esc(p.verified_hours)}</b><span>hours confirmed</span></div><div class="kpi"><b>${p.sessions}</b><span>work sessions</span></div></div>
    ${p.description ? `<div class="card"><h2>The goal</h2><p>${esc(p.description)}</p></div>` : ""}
    ${done ? `<div class="card"><h2>What was delivered</h2><p>${esc(p.outcome)}</p>${p.outcome_url ? `<p><a href="${esc(p.outcome_url)}" target="_blank" rel="noopener">See the work</a></p>` : ""}</div>`
      : `<form id="cf" class="card" novalidate><h2>Finished?</h2><p class="muted" style="margin-top:-6px">Say what you delivered. It shows on your record and your transcript.</p>
        <div class="field"><label for="cf-o">What did you deliver?</label><textarea id="cf-o" name="outcome" rows="3" maxlength="2000" placeholder="A new logo, color palette and adoption flyer template."></textarea></div>
        <div class="form-row"><div class="field"><label for="cf-u">Link to the work <span class="muted">(optional)</span></label><input id="cf-u" name="outcome_url" type="url" inputmode="url" placeholder="https://"></div><div class="field"><label for="cf-d">Finished on</label><input id="cf-d" name="completed_on" type="date" max="${today()}" value="${today()}"></div></div>
        <div><button class="btn" type="submit">Mark project done</button></div><div id="cf-msg" aria-live="polite"></div></form>`}
    <div class="card"><h2>Work sessions</h2>${p.entries.length ? `<div class="list">${p.entries.map((e) => entryRow(e)).join("")}</div>` : `<p class="muted">No hours logged yet.${done ? "" : ` <a href="${href("/log?project=" + p.id)}">Log your first session</a>.`}</p>`}</div>
    <div class="row" style="gap:8px"><a class="btn ghost small" href="${href(`/projects/${p.id}/edit`)}">Edit details</a>${done ? `<button class="btn ghost small" type="button" id="reopen">Reopen project</button>` : ""}${p.entries.length ? "" : `<button class="btn ghost small" type="button" id="pdel">Delete project</button>`}</div>
  </div>`;
  $("#cf")?.addEventListener("submit", async (e) => {
    e.preventDefault(); const b = e.target.querySelector("button"); busy(b, true, "Saving…");
    try { await api(`/api/hub/projects/${p.id}`, { method: "PATCH", body: { ...Object.fromEntries(new FormData(e.target)), status: "completed" } }); homeCache = null; toast("Project done. Nice work."); projectView(p.id); }
    catch (err) { busy(b, false); $("#cf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
  $("#reopen")?.addEventListener("click", async () => { try { await api(`/api/hub/projects/${p.id}`, { method: "PATCH", body: { status: "active" } }); homeCache = null; projectView(p.id); } catch (e) { toast(e.message); } });
  $("#pdel")?.addEventListener("click", async (e) => {
    if (e.target.dataset.sure !== "1") { e.target.dataset.sure = "1"; e.target.textContent = "Tap again to delete"; return; }
    try { await api(`/api/hub/projects/${p.id}`, { method: "DELETE" }); homeCache = null; go("/projects"); } catch (err) { toast(err.message); }
  });
}

/* ---------------- Memory book ---------------- */
async function memoriesView() {
  const y = new URLSearchParams(location.search).get("year") || "";
  const r = await api(`/api/hub/memories${y ? "?year=" + y : ""}`);
  app.innerHTML = `<div class="stack-lg">
    ${impactHead("/memories")}
    <div class="row between"><p class="muted" style="max-width:60ch">Every photo you add to an activity lands here, up to 3 each. Your favorites also show up in your Impact Unwrapped.</p>
      ${r.years.length > 1 ? `<div class="field" style="min-width:140px"><label for="my">Year</label><select id="my">${r.years.map((x) => `<option ${x === r.year ? "selected" : ""}>${x}</option>`).join("")}</select></div>` : ""}</div>
    ${r.months.length ? r.months.map((m) => `<section class="stack"><h2>${esc(monthName(m.month))}</h2><div class="memory-grid">${m.items.map((e) => `<figure class="memory">
      <div class="memory-photos n${e.photos.length}">${e.photos.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Photo ${i + 1} from ${esc(e.activity)}" loading="lazy"></a>`).join("")}</div>
      <figcaption><b>${esc(e.activity)}</b><span class="meta">${esc(dateNice(e.date))}${e.org_name ? " · " + esc(e.org_name) : ""}</span>${e.reflection ? `<span class="memory-quote">“${esc(e.reflection)}”</span>` : ""}</figcaption>
    </figure>`).join("")}</div></section>`).join("")
      : `<div class="card empty"><p>No photos yet. Add up to 3 photos when you log an activity, or add them to something you already logged.</p><div class="row" style="justify-content:center"><a class="btn small" href="${href("/log")}">Log impact</a><a class="btn ghost small" href="${href("/hours")}">Add to past activity</a></div></div>`}
  </div>`;
  $("#my")?.addEventListener("change", (e) => go(`/memories?year=${e.target.value}`));
}

/* ---------------- Impact Unwrapped ---------------- */
async function unwrappedView(year) {
  const thisYear = new Date().getFullYear();
  const y = Number(year) || thisYear;
  const u = await api(`/api/hub/unwrapped/${y}`);
  const pro = (homeCache || await api("/api/hub/home")).pro?.ok;
  const years = Array.from({ length: 4 }, (_, i) => thisYear - i);
  const picker = `<div class="field" style="min-width:140px"><label for="uy">Year</label><select id="uy">${years.map((x) => `<option ${x === y ? "selected" : ""}>${x}</option>`).join("")}</select></div>`;
  if (!u.activities && !u.commitments) {
    app.innerHTML = `<div class="stack-lg">${impactHead("/unwrapped")}<div class="row between"><span></span>${picker}</div><div class="card empty"><p>Nothing logged in ${y} yet. Everything you log this year turns into your Impact Unwrapped in December.</p><a class="btn small" href="${href("/log")}">Log impact</a></div></div>`;
    $("#uy").addEventListener("change", (e) => go(`/unwrapped/${e.target.value}`));
    return;
  }
  const bm = u.busiest_month;
  app.innerHTML = `<div class="stack-lg">
    ${impactHead("/unwrapped")}
    <div class="row between">${u.preview ? `<p class="alert" style="margin:0">Sneak peek. Your full ${y} Impact Unwrapped opens December 1, and it keeps counting until the year ends.</p>` : `<span></span>`}${picker}</div>
    <div class="story">
      <section class="story-card navy"><span class="story-kicker">My Impact Hub</span><h2>${esc(u.name)}'s ${y}<br>Impact Unwrapped</h2><p>A look back at the good you did this year.</p></section>
      <section class="story-card coral"><span class="story-kicker">You gave</span><b class="story-big">${esc(u.hours)}</b><h2>hours of good</h2><p>across ${u.activities} ${u.activities === 1 ? "activity" : "activities"}${u.months_active > 1 ? ` in ${u.months_active} different months` : ""}.</p></section>
      ${u.top_cause ? `<section class="story-card sky"><span class="story-kicker">Your year in one word</span><h2>You were ${esc(u.persona.replace(/^The /, "the "))}</h2><p>${esc(u.top_cause.share)}% of your activity went to ${esc(u.top_cause.label.toLowerCase())}.</p>${u.causes.length > 1 ? `<ol class="story-list">${u.causes.slice(0, 5).map((c) => `<li><span>${esc(c.label)}</span><b>${c.activities}</b></li>`).join("")}</ol>` : ""}</section>` : ""}
      ${u.acts || u.commitments ? `<section class="story-card sun"><span class="story-kicker">Beyond the hours</span>${u.acts ? `<b class="story-big">${u.acts}</b><h2>${u.acts === 1 ? "act" : "acts"} of good</h2>` : ""}${u.commitment_days ? `<p class="story-mid"><b>${u.commitment_days}</b> days of ongoing commitment, like fostering and mentoring.</p>` : ""}</section>` : ""}
      <section class="story-card navy"><span class="story-kicker">Where you showed up</span>${u.organizations ? `<b class="story-big">${u.organizations}</b><h2>${u.organizations === 1 ? "organization" : "organizations"} helped</h2>` : ""}${bm ? `<p class="story-mid">Your busiest month was <b>${esc(monthName(bm.month).split(" ")[0])}</b>, with ${bm.activities} ${bm.activities === 1 ? "activity" : "activities"}.</p>` : ""}${u.first ? `<p>It started with “${esc(u.first.activity)}” on ${esc(dateNice(u.first.date))}.</p>` : ""}</section>
      ${u.projects_completed.length || u.skills.length ? `<section class="story-card sky"><span class="story-kicker">Skills for good</span>${u.projects_completed.length ? `<b class="story-big">${u.projects_completed.length}</b><h2>${u.projects_completed.length === 1 ? "project" : "projects"} delivered</h2><ul class="story-list">${u.projects_completed.slice(0, 4).map((p) => `<li><span>${esc(p.title)}</span><b>${esc(p.skill)}</b></li>`).join("")}</ul>` : `<h2>You put your skills to work</h2>`}${u.skills.length ? `<p>Skills you shared: ${esc(u.skills.join(", "))}.</p>` : ""}</section>` : ""}
      ${u.points ? `<section class="story-card sun"><span class="story-kicker">Good Points</span><b class="story-big">${esc(u.points.year.toLocaleString())}</b><h2>points this year</h2><p class="story-mid">You earned <b>${esc(u.points.status)}</b> status${u.points.status !== "Spark" ? `, good through the end of ${u.year + 1}` : ""}.</p><p>${esc(u.points.lifetime.toLocaleString())} lifetime points and counting.</p></section>` : ""}
      ${u.badges.length ? `<section class="story-card coral"><span class="story-kicker">New this year</span><b class="story-big">${u.badges.length}</b><h2>${u.badges.length === 1 ? "badge" : "badges"} earned</h2><div class="story-badges">${u.badges.slice(0, 8).map((b) => `<span class="story-badge">${esc(b.name)}</span>`).join("")}</div></section>` : ""}
      ${u.photos.length ? `<section class="story-card paper wide"><span class="story-kicker">Your year in pictures</span><div class="story-photos">${u.photos.map((p) => `<img src="${esc(p.url)}" alt="${esc(p.activity)}" loading="lazy">`).join("")}</div></section>` : ""}
      <section class="story-card navy wide"><span class="story-kicker">Share your year</span><h2>Do good together. See it add up.</h2><p>Save your story image for Instagram or LinkedIn, or share it with friends.</p>
        <div class="row themes" role="radiogroup" aria-label="Story design" style="justify-content:center">${Object.entries(THEMES).map(([k, t], i) => `<label class="theme-opt"><input type="radio" name="th" value="${k}" ${i === 0 ? "checked" : ""} ${t.pro && !pro ? "disabled" : ""}><span style="background:${t.bg};color:${t.ink}">${esc(t.name)}${t.pro ? " · Pro" : ""}</span></label>`).join("")}</div>
        ${pro ? "" : `<p style="font-size:.95rem">More designs come with <a href="${href("/pro")}" style="color:inherit">Pro</a>.</p>`}
        <div class="row" style="justify-content:center"><button class="btn" type="button" id="u-img">Save story image</button><button class="btn ghost light" type="button" id="u-share">Share</button></div></section>
    </div>
  </div>`;
  $("#uy").addEventListener("change", (e) => go(`/unwrapped/${e.target.value}`));
  const summary = `My ${y} Impact Unwrapped: ${u.hours} hours of good${u.acts ? `, ${u.acts} acts of good` : ""}${u.top_cause ? `, mostly for ${u.top_cause.label.toLowerCase()}` : ""}. Tracked on My Impact Hub by That's Just Good.`;
  $("#u-share").addEventListener("click", async () => {
    try { if (navigator.share) await navigator.share({ title: `My ${y} Impact Unwrapped`, text: summary, url: "https://thatsjustgood.com/impact-hub" }); else { await navigator.clipboard.writeText(summary + " https://thatsjustgood.com/impact-hub"); toast("Copied. Paste it anywhere."); } } catch {}
  });
  $("#u-img").addEventListener("click", async (e) => { busy(e.target, true, "Making image…"); try { await storyImage(u, THEMES[document.querySelector("input[name=th]:checked")?.value || "navy"]); } catch { toast("We couldn't make the image. Try again."); } busy(e.target, false); });
}
const THEMES = {
  navy: { name: "Navy", bg: "#13294B", ink: "#FFFFFF", soft: "#D6E2EE", a: "#FF5B4A", b: "#FFC83D", hi: "#8ED1FC", big: "#FFC83D" },
  coral: { name: "Coral", bg: "#FF5B4A", ink: "#13294B", soft: "#13294B", a: "#FFC83D", b: "#8ED1FC", hi: "#FFFFFF", big: "#FFFFFF", pro: true },
  sky: { name: "Sky", bg: "#8ED1FC", ink: "#13294B", soft: "#13294B", a: "#FFFFFF", b: "#FF5B4A", hi: "#13294B", big: "#FF5B4A", pro: true },
  sun: { name: "Sunshine", bg: "#FFC83D", ink: "#13294B", soft: "#13294B", a: "#FF5B4A", b: "#FFFFFF", hi: "#13294B", big: "#FF5B4A", pro: true },
};
async function storyImage(u, th = THEMES.navy) {
  await document.fonts?.ready;
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
  const x = c.getContext("2d");
  x.fillStyle = th.bg; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = th.a; x.beginPath(); x.arc(980, 180, 260, 0, Math.PI * 2); x.fill();
  x.fillStyle = th.b; x.beginPath(); x.arc(1020, 1760, 190, 0, Math.PI * 2); x.fill();
  const t = (s, y, size, color = th.ink, weight = 800, font = "Unbounded") => { x.fillStyle = color; x.font = `${weight} ${size}px ${font}, sans-serif`; x.fillText(s, 90, y); };
  t(`MY ${u.year}`, 300, 64, th.hi);
  t("IMPACT", 400, 110); t("UNWRAPPED", 520, 110);
  t(String(u.hours), 760, 190, th.big); t("hours of good", 830, 52, th.ink, 600, "Figtree");
  let y = 980;
  const line = (big, small) => { t(big, y, 84, th.ink); t(small, y + 56, 44, th.soft, 600, "Figtree"); y += 170; };
  if (u.acts) line(String(u.acts), u.acts === 1 ? "act of good" : "acts of good");
  if (u.organizations) line(String(u.organizations), u.organizations === 1 ? "organization helped" : "organizations helped");
  if (u.badges.length) line(String(u.badges.length), u.badges.length === 1 ? "new badge" : "new badges");
  if (u.top_cause && y < 1560) { t("I was", y, 44, th.soft, 600, "Figtree"); t(u.persona.replace(/^The /, "the "), y + 70, 60, th.hi); }
  t("My Impact Hub by That's Just Good", 1820, 36, th.ink, 700, "Figtree");
  const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = `impact-unwrapped-${u.year}.png`; a.click();
}

/* ---------------- Badges ---------------- */
async function badgesView() {
  const r = await api("/api/hub/badges");
  const groups = [...new Set(r.badges.map((b) => b.group))];
  app.innerHTML = `<div class="stack-lg">
    ${rewardsTabs("/badges")}
    <div><p class="muted">${r.earnedCount} earned. Badges count confirmed or approved activity: hours, acts of good, commitments like fostering, and skills projects.</p></div>
    ${groups.map((g) => `<section class="stack"><h2>${esc(g)}</h2><div class="badge-grid">${r.badges.filter((b) => b.group === g).map((b) => `<div class="badge-card ${b.earned ? "" : "locked"}">
      ${badgeEl(b)}<b>${esc(b.name)}</b>${b.stars ? `<span class="stars" aria-label="${b.stars} stars">${"★".repeat(b.stars)}</span>` : ""}<small>${esc(b.how)}</small>
      ${!b.earned && b.progress > 0 ? `<div class="bar" style="width:100%"><i style="width:${pct(b.progress, 1)}%"></i></div>` : ""}
    </div>`).join("")}</div></section>`).join("")}
  </div>`;
}

/* ---------------- Groups ---------------- */
async function groupsView() {
  const h = homeCache = await api("/api/hub/home");
  app.innerHTML = `<div class="stack-lg">
    <h1>Groups</h1>
    <div class="grid2">
      <div class="card">
        <h2>My groups</h2>
        ${h.groups.length ? `<div class="list">${h.groups.map((g) => `<a class="rowlink" href="${href("/groups/" + g.id)}"><span><b>${esc(g.name)}</b><br><span class="meta">${esc(KINDS[g.kind] || "")}${g.role === "leader" ? " · Leader" : ""}</span></span><span>${hrs(g.group_hours)}</span></a>`).join("")}</div>` : `<p class="muted">No groups yet.</p>`}
      </div>
      <div class="stack">
        <form id="jf" class="card"><h2>Join a group</h2><div class="field"><label for="jf-code">Join code</label><input id="jf-code" required maxlength="10" autocapitalize="characters" placeholder="ABC123" style="text-transform:uppercase"></div><div><button class="btn" type="submit">Join</button></div><div id="jf-msg" aria-live="polite"></div></form>
        <form id="cf" class="card"><h2>Start a group</h2><p class="muted" style="margin-top:-6px">Free for up to 25 members.</p>
          <div class="field"><label for="cf-name">Group name</label><input id="cf-name" required maxlength="120" placeholder="Lincoln High NHS"></div>
          <div class="form-row"><div class="field"><label for="cf-kind">Type</label><select id="cf-kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
          <div class="field"><label for="cf-goal">Group hour goal <span class="muted">(optional)</span></label><input id="cf-goal" type="number" inputmode="numeric" min="1"></div></div>
          <div><button class="btn dark" type="submit">Create group</button></div><div id="cf-msg" aria-live="polite"></div></form>
      </div>
    </div>
  </div>`;
  $("#jf").addEventListener("submit", (e) => { e.preventDefault(); go(`/join/${$("#jf-code").value.trim().toUpperCase()}`); });
  $("#cf").addEventListener("submit", async (e) => {
    e.preventDefault(); const b = e.target.querySelector("button"); busy(b, true, "Creating…");
    try { const { group } = await api("/api/hub/groups", { method: "POST", body: { name: $("#cf-name").value, kind: $("#cf-kind").value, goal_hours: $("#cf-goal").value || null } }); homeCache = null; go(`/groups/${group.id}/share`); }
    catch (err) { busy(b, false); $("#cf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}

async function joinView(code) {
  const info = await api(`/api/hub/join/${encodeURIComponent(code)}`);
  app.innerHTML = `<div class="signin card"><h1>Join ${esc(info.group.name)}</h1><p class="muted">${esc(KINDS[info.group.kind] || "Group")} · ${info.group.members} member${info.group.members === 1 ? "" : "s"}</p><p>Your hours logged for this group go to its leaders for approval. Your personal record stays yours.</p><div class="row"><button class="btn" id="jn" type="button">Join group</button><a class="btn ghost" href="${href("/groups")}">Not now</a></div><div id="jn-msg" aria-live="polite"></div></div>`;
  $("#jn").addEventListener("click", async (e) => {
    busy(e.target, true, "Joining…");
    try { const r = await api(`/api/hub/join/${encodeURIComponent(code)}`, { method: "POST" }); homeCache = null; toast("You're in."); go(`/groups/${r.group_id}`); }
    catch (err) { busy(e.target, false); $("#jn-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}

async function groupView(id, tab) {
  const v = await api(`/api/hub/groups/${id}`);
  const g = v.group, lead = v.me.role === "leader";
  const tabs = [["overview", "Overview"], ...(lead ? [["review", `Review${v.queue.length ? ` (${v.queue.length})` : ""}`], ["members", "Members"], ["report", "Report"], ["share", "Invite"], ["settings", "Settings"]] : [])];
  if (!tabs.some(([t]) => t === tab)) tab = "overview";
  app.innerHTML = `<div class="stack-lg">
    <div class="row between"><div><h1>${esc(g.name)}</h1><p class="muted">${esc(KINDS[g.kind] || "")} · ${v.members} member${v.members === 1 ? "" : "s"}${lead ? ` · ${esc(g.plan_label)}` : ""}</p></div><a class="btn" href="${href("/log?group=" + g.id)}">Log for this group</a></div>
    ${tabs.length > 1 ? `<nav class="subtabs" aria-label="Group">${tabs.map(([t, l]) => `<a href="${href(`/groups/${g.id}/${t}`)}" ${t === tab ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>` : ""}
    <div id="gt"></div>
  </div>`;
  const box = $("#gt");
  if (tab === "overview") {
    box.innerHTML = `<div class="grid2"><div class="stack">
      <div class="kpis"><div class="kpi"><b>${esc(v.total_hours)}</b><span>approved hours${g.goal_hours ? ` of ${esc(g.goal_hours)} goal` : ""}</span></div>${v.total_acts ? `<div class="kpi"><b>${v.total_acts}</b><span>acts of good and commitments</span></div>` : ""}<div class="kpi"><b>${v.members}</b><span>members</span></div></div>
      ${g.goal_hours ? `<div class="card"><b>${esc(g.goal_label || "Group goal")}</b><div class="bar"><i style="width:${pct(v.total_hours, g.goal_hours)}%"></i></div><span class="muted">${pct(v.total_hours, g.goal_hours)}% of ${esc(g.goal_hours)} hours${g.goal_ends ? " by " + esc(dateNice(g.goal_ends)) : ""}</span></div>` : ""}
      <div class="card"><div class="row between"><h2>This month's leaderboard</h2><span class="pill sun">${esc(v.challenge.title)}</span></div>${v.leaderboard.length ? `<ol class="list" style="padding:0;margin:0;list-style:none">${v.leaderboard.map((r, i) => `<li${r.me ? ' class="me"' : ""}><span><b>${i + 1}.</b> ${esc(r.name)}${r.me ? " (you)" : ""}</span><span>${esc(r.points.toLocaleString())} pts</span></li>`).join("")}</ol>` : `<p class="muted">Good Points from activity logged for this group show up here. Challenge: ${esc(v.challenge.how)}.</p>`}<span class="meta">Teens show as first name and last initial, and only after a parent approves.</span></div>
      ${v.training ? `<div class="card"><div class="row between"><h2>Required training</h2><span class="pill ${v.training.complete === v.training.members.length ? "ok" : ""}">${v.training.complete} of ${v.training.members.length} finished</span></div><p class="meta" style="margin:0">${v.training.required.map((r) => esc(r.title)).join(", ")}</p><div class="list">${v.training.members.map((m) => `<div><span>${esc(m.name)}</span><span>${m.done === v.training.required.length ? `<span class="pill ok">Done</span>` : `${m.done} of ${v.training.required.length}`}</span></div>`).join("")}</div></div>`
        : v.required_training?.length ? `<a class="card rowlink" href="${href("/learn")}"><h2>Required training</h2><p class="muted" style="margin:0">This group asks members to finish ${v.required_training.length} short ${v.required_training.length === 1 ? "training" : "trainings"}. Open Learn to start.</p></a>` : ""}
    </div><div class="stack">
      <div class="card"><h2>Group badges</h2><div class="badge-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">${v.badges.map((b) => `<div class="badge-card ${b.earned ? "" : "locked"}" style="border:0;padding:6px"><span class="badge giving" aria-hidden="true">${esc(b.label)}</span><b>${esc(b.name)}</b><small>${esc(b.how)}</small></div>`).join("")}</div></div>
      ${!lead ? `<div class="no-print"><button class="btn ghost small" id="leave" type="button">Leave group</button></div>` : ""}
    </div></div>`;
    $("#leave")?.addEventListener("click", async (e) => {
      if (e.target.dataset.sure !== "1") { e.target.dataset.sure = "1"; e.target.textContent = "Tap again to leave"; return; }
      try { await api(`/api/hub/groups/${g.id}/leave`, { method: "POST" }); homeCache = null; go("/groups"); } catch (err) { toast(err.message); }
    });
  }
  if (tab === "review") {
    const verified = v.queue.filter((e) => e.status === "verified");
    box.innerHTML = `<div class="stack">
      <div class="row between"><p class="muted">Activity members logged for ${esc(g.name)}. Confirmed means the supervisor already said yes by email.</p>${verified.length ? `<button class="btn" id="all" type="button">Approve all confirmed (${verified.length})</button>` : ""}</div>
      ${v.queue.length ? `<div class="card"><div class="list">${v.queue.map((e) => `<div style="display:grid;gap:8px">
        <div class="row between"><b>${esc(e.member_name)}</b><span>${esc(e.amount)}</span></div>
        <div><b>${esc(e.activity)}</b>${e.org_name ? ` · ${esc(e.org_name)}` : ""}<br><span class="meta">${esc(dateLine(e))}${e.supervisor_email ? " · Supervisor: " + esc(e.supervisor_name || e.supervisor_email) : " · No supervisor listed"}</span></div>
        ${e.reflection ? `<p class="meta">“${esc(e.reflection)}”</p>` : ""}
        ${thumbs(e)}
        <div class="row" style="gap:8px">${KIND_PILL(e)}${statusPill(e)}
          <button class="btn small" type="button" data-ok="${e.id}">Approve</button><button class="btn ghost small" type="button" data-back="${e.id}">Send back</button></div>
      </div>`).join("")}</div></div>` : `<div class="card empty"><p>You're all caught up.</p></div>`}
    </div>`;
    const doReview = async (ids, action, note, btn) => { busy(btn, true); try { await api(`/api/hub/groups/${g.id}/review`, { method: "POST", body: { ids, action, note } }); homeCache = null; toast(action === "approve" ? "Approved." : "Sent back."); groupView(g.id, "review"); } catch (e) { busy(btn, false); toast(e.message); } };
    $("#all")?.addEventListener("click", (e) => doReview(verified.map((x) => x.id), "approve", null, e.target));
    $$("[data-ok]").forEach((b) => b.addEventListener("click", () => doReview([b.dataset.ok], "approve", null, b)));
    $$("[data-back]").forEach((b) => b.addEventListener("click", () => {
      const row = b.parentNode;
      row.innerHTML = `<div class="field" style="flex:1;min-width:220px"><label for="n-${b.dataset.back}">Note so they know what to fix (optional)</label><input id="n-${b.dataset.back}"></div><button class="btn small" type="button" id="sb-${b.dataset.back}">Send back</button>`;
      $(`#n-${b.dataset.back}`).focus();
      $(`#sb-${b.dataset.back}`).addEventListener("click", (ev) => doReview([b.dataset.back], "return", $(`#n-${b.dataset.back}`).value, ev.target));
    }));
  }
  if (tab === "members") {
    box.innerHTML = `<div class="card"><div class="row between"><h2>Members</h2><a class="btn ghost small" href="/api/hub/groups/${g.id}/export" data-csv>Download hours (CSV)</a></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Role</th><th class="num">Approved hours</th>${g.per_member_hours ? "<th>On track</th>" : ""}<th></th></tr></thead><tbody>
      ${v.roster.map((m) => `<tr><td><b>${esc(m.name)}</b><br><span class="meta">${esc(m.email || "")}</span></td><td>${m.role === "leader" ? "Leader" : "Member"}</td><td class="num">${esc(m.hours)}</td>${g.per_member_hours ? `<td>${m.on_track ? `<span class="pill ok">Yes</span>` : `<span class="pill warn">Not yet</span>`}</td>` : ""}
        <td class="row" style="gap:6px;justify-content:flex-end">${m.profile_id === me.id ? "" : `<button class="btn ghost small" type="button" data-role="${m.member_id}" data-to="${m.role === "leader" ? "member" : "leader"}">${m.role === "leader" ? "Make member" : "Make leader"}</button><button class="btn ghost small" type="button" data-rm="${m.member_id}">Remove</button>`}</td></tr>`).join("")}
      </tbody></table></div></div>`;
    $("[data-csv]").addEventListener("click", async (e) => {
      e.preventDefault();
      const res = await fetch(`/api/hub/groups/${g.id}/export`, { headers: { authorization: `Bearer ${token}` } });
      const blob = await res.blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${g.name.replace(/[^a-z0-9]+/gi, "-")}-hours.csv`; a.click();
    });
    $$("[data-role]").forEach((b) => b.addEventListener("click", async () => { try { await api(`/api/hub/groups/${g.id}/members/${b.dataset.role}`, { method: "PATCH", body: { role: b.dataset.to } }); groupView(g.id, "members"); } catch (e) { toast(e.message); } }));
    $$("[data-rm]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap to confirm"; return; }
      try { await api(`/api/hub/groups/${g.id}/members/${b.dataset.rm}`, { method: "PATCH", body: { status: "removed" } }); groupView(g.id, "members"); } catch (e) { toast(e.message); }
    }));
  }
  if (tab === "report") {
    const now = new Date(); const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
    const sel = new URLSearchParams(location.search).get("month") || months[0];
    const r = await api(`/api/hub/groups/${g.id}/report?month=${sel}`);
    const label = new Date(sel + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric" });
    box.innerHTML = `<div class="stack">
      <div class="row between no-print"><div class="field" style="min-width:220px"><label for="rm">Month</label><select id="rm">${months.map((m) => `<option value="${m}" ${m === sel ? "selected" : ""}>${new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric" })}</option>`).join("")}</select></div><button class="btn" type="button" onclick="print()">Print or save as PDF</button></div>
      <div class="transcript-doc">
        <div class="row between"><img class="logo" src="/images/brand/logo-horizontal.svg" alt="That's Just Good"><span class="muted">My Impact Hub</span></div>
        <div><span class="eyebrow">${esc(label)} impact report</span><h1 style="font-size:clamp(1.6rem,4vw,2.6rem)">${esc(g.name)} showed up</h1></div>
        <div class="kpis"><div class="kpi"><b>${esc(r.hours)}</b><span>hours of service</span></div><div class="kpi"><b>${r.volunteers}</b><span>members served</span></div><div class="kpi"><b>${r.activities}</b><span>activities</span></div>${r.acts ? `<div class="kpi"><b>${r.acts}</b><span>acts of good and commitments</span></div>` : ""}<div class="kpi"><b>${r.new_members}</b><span>new members</span></div></div>
        ${g.goal_hours ? `<div><b>${esc(r.total_to_date)} of ${esc(g.goal_hours)} hours toward the ${esc(g.goal_label || "group goal")}</b><div class="bar" style="margin-top:8px"><i style="width:${pct(r.total_to_date, g.goal_hours)}%"></i></div></div>` : ""}
        <div class="grid2">
          <div><h2>Top members</h2>${r.top.length ? `<ol>${r.top.map((t) => `<li>${esc(t.name)}: ${hrs(t.hours)}</li>`).join("")}</ol>` : `<p class="muted">No approved hours this month.</p>`}</div>
          <div><h2>Causes</h2>${r.causes.length ? `<ul>${r.causes.map((c) => `<li>${esc(c.cause)}: ${hrs(c.hours)}</li>`).join("")}</ul>` : `<p class="muted">No causes tagged.</p>`}${r.organizations.length ? `<h2 style="margin-top:14px">Where we served</h2><ul>${r.organizations.map((o) => `<li>${esc(o.name)}</li>`).join("")}</ul>` : ""}</div>
        </div>
        ${r.photos?.length ? `<div class="story-photos report-photos">${r.photos.map((p) => `<img src="${esc(p.url)}" alt="${esc(p.activity)}" loading="lazy">`).join("")}</div>` : ""}
        <p class="muted" style="font-size:.9rem">Counts activity approved by group leaders. Tracked on My Impact Hub by That's Just Good.</p>
      </div>
    </div>`;
    $("#rm").addEventListener("change", (e) => go(`/groups/${g.id}/report?month=${e.target.value}`));
  }
  if (tab === "share") {
    box.innerHTML = `<div class="grid2"><div class="card">
      <h2>Invite members</h2><p class="muted">Share this link or have people scan the code. They'll sign in and join in seconds.</p>
      <div class="copy"><code>${esc(g.join_url)}</code><button class="btn small" type="button" id="cp">Copy</button></div>
      <p>Join code: <b style="font-size:1.3rem;letter-spacing:.08em">${esc(g.join_code)}</b></p>
      ${g.member_limit ? `<p class="muted">Your ${esc(g.plan_label)} includes up to ${g.member_limit} members.</p>` : ""}
    </div><div class="card" style="justify-items:center"><img class="qr" src="/api/hub/qr/${esc(g.join_code)}.png" alt="QR code to join ${esc(g.name)}"><a class="btn ghost small" href="/api/hub/qr/${esc(g.join_code)}.png" download="${esc(g.join_code)}-qr.png">Download QR code</a></div></div>`;
    $("#cp").addEventListener("click", async () => { try { await navigator.clipboard.writeText(g.join_url); toast("Link copied."); } catch { toast("Press and hold the link to copy it."); } });
  }
  if (tab === "settings") {
    if (!trainingCatalog) { try { trainingCatalog = (await api("/api/hub/learn")).modules; } catch { trainingCatalog = []; } }
    box.innerHTML = `<form id="sf" class="card" style="max-width:720px">
      <div class="field"><label for="sf-name">Group name</label><input id="sf-name" name="name" value="${esc(g.name)}" required></div>
      <div class="form-row"><div class="field"><label for="sf-goal">Group hour goal</label><input id="sf-goal" name="goal_hours" type="number" min="1" value="${esc(g.goal_hours ?? "")}"></div><div class="field"><label for="sf-label">Goal name</label><input id="sf-label" name="goal_label" value="${esc(g.goal_label ?? "")}" placeholder="Fall semester"></div></div>
      <div class="form-row"><div class="field"><label for="sf-ends">Goal ends</label><input id="sf-ends" name="goal_ends" type="date" value="${esc(g.goal_ends ?? "")}"></div><div class="field"><label for="sf-per">Hours required per member</label><input id="sf-per" name="per_member_hours" type="number" min="0" step="0.5" value="${esc(g.per_member_hours ?? "")}"></div></div>
      <div class="field"><label for="sf-dom">Auto-join email domain <span class="muted">(optional)</span></label><input id="sf-dom" name="email_domain" value="${esc(g.email_domain ?? "")}" placeholder="lincolnisd.org"><span class="muted" style="font-size:.9rem">People who sign up with this school or work email join automatically.</span></div>
      <fieldset class="stack" style="border:0;padding:0;margin:0;gap:8px"><legend style="font-weight:700;padding:0;margin-bottom:4px">Required trainings</legend><span class="muted" style="font-size:.9rem">Members see these at the top of their Learn page, and you can see who finished them.</span>
        <div class="req-grid">${(trainingCatalog || []).map((m) => `<label class="check"><input type="checkbox" name="required_training" value="${m.id}" ${(v.required_training || []).includes(m.id) ? "checked" : ""}><span>${esc(m.title)} <span class="muted">(${m.minutes} min)</span></span></label>`).join("")}</div></fieldset>
      <div><button class="btn" type="submit">Save settings</button></div><div id="sf-msg" aria-live="polite"></div>
      <p class="muted" style="font-size:.92rem">Plan: ${esc(g.plan_label)}. To upgrade, email <a href="mailto:dogood@thatsjustgood.com?subject=Upgrade%20${encodeURIComponent(g.name)}">dogood@thatsjustgood.com</a>.</p>
    </form>`;
    $("#sf").addEventListener("submit", async (e) => {
      e.preventDefault(); const b = e.target.querySelector("button"); busy(b, true, "Saving…");
      const fd = new FormData(e.target); const body = Object.fromEntries(fd); body.required_training = fd.getAll("required_training");
      try { await api(`/api/hub/groups/${g.id}`, { method: "PATCH", body }); homeCache = null; toast("Saved."); groupView(g.id, "settings"); }
      catch (err) { busy(b, false); $("#sf-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
    });
  }
}

/* ---------------- Transcripts ---------------- */
async function transcriptsView() {
  const r = await api("/api/hub/transcripts");
  app.innerHTML = `<div class="stack-lg" style="max-width:820px">
    <div class="row between"><h1>Verified transcripts</h1>${r.access.ok ? `<a class="btn ghost small" href="${href("/resume")}">Service resume</a>` : ""}</div>
    <p class="muted">A transcript is a snapshot of your confirmed hours with a check code. Colleges, scholarship programs and employers can confirm it's real.</p>
    ${r.access.ok ? `<div class="card"><div class="row between"><span>Included through <b>${esc(r.access.via)}</b>.</span><button class="btn" id="mk" type="button">Create a new transcript</button></div><div id="mk-msg" aria-live="polite"></div></div>`
      : `<div class="card"><b>Transcripts come with Pro ($5 a month), or free when your group or company is on a paid plan.</b><div><a class="btn small" href="${href("/pro")}">See Pro</a></div></div>`}
    <div class="card"><h2>My transcripts</h2>${r.transcripts.length ? `<div class="list">${r.transcripts.map((t) => `<a class="rowlink" href="${esc(t.url)}" target="_blank" rel="noopener"><span><b>${esc(t.code)}</b><br><span class="meta">${esc(dateNice(t.created_at.slice(0, 10)))} · ${hrs(t.total)}</span></span><span class="btn ghost small">Open</span></a>`).join("")}</div>` : `<p class="muted">None yet.</p>`}</div>
  </div>`;
  $("#mk")?.addEventListener("click", async (e) => {
    busy(e.target, true, "Creating…");
    try { const t = await api("/api/hub/transcripts", { method: "POST" }); window.open(t.url, "_blank", "noopener"); transcriptsView(); }
    catch (err) { busy(e.target, false); $("#mk-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  });
}

/* ---------------- Public: transcript check and supervisor confirmation ---------------- */
async function verifyView(code) {
  chrome(Boolean(token && me));
  const t = await api(`/api/hub/verify/${encodeURIComponent(code)}`);
  app.innerHTML = `<div class="stack" style="max-width:860px;margin:0 auto">
    <div class="row between no-print"><span class="pill ok">Verified by My Impact Hub</span><button class="btn small" type="button" onclick="print()">Print or save as PDF</button></div>
    <div class="transcript-doc">
      <div class="row between"><img class="logo" src="/images/brand/logo-horizontal.svg" alt="That's Just Good"><span class="muted">Issued ${esc(dateNice(t.issued))} · ${esc(t.code)}</span></div>
      <h1 style="font-size:clamp(1.5rem,4vw,2.2rem);text-transform:uppercase">Verified service transcript</h1>
      <div class="kpis"><div class="kpi"><span>Name</span><b style="font-size:1.3rem">${esc(t.name)}</b></div>${t.grad_year ? `<div class="kpi"><span>Class of</span><b style="font-size:1.3rem">${esc(t.grad_year)}</b></div>` : ""}<div class="kpi"><span>Verified hours</span><b style="font-size:1.3rem">${esc(t.total)}</b></div>${t.acts ? `<div class="kpi"><span>Acts of good and commitments</span><b style="font-size:1.3rem">${esc(t.acts)}</b></div>` : ""}</div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Activity</th><th>Verified by</th><th style="text-align:right">Hours</th></tr></thead><tbody>
        ${t.entries.map((e) => `<tr><td>${esc(dateNice(e.date))}${e.end_date ? ` to ${esc(dateNice(e.end_date))}` : e.kind === "ongoing" ? " to now" : ""}</td><td><b>${esc(e.activity)}</b>${e.org_name ? `<br>${esc(e.org_name)}` : ""}${e.kind && e.kind !== "hours" ? `<br><span class="muted">${esc(e.amount)}</span>` : ""}</td><td>${esc(e.verified_by)}</td><td style="text-align:right">${Number(e.hours) ? esc(e.hours) : ""}</td></tr>`).join("")}
        <tr class="tot"><td></td><td>Total verified service</td><td></td><td style="text-align:right">${esc(t.total)}</td></tr>
      </tbody></table></div>
      ${t.projects?.length ? `<h2 style="font-size:1.2rem">Skills-based projects</h2><div class="table-wrap"><table><thead><tr><th>Project</th><th>Skill</th><th>Delivered</th><th style="text-align:right">Hours</th></tr></thead><tbody>${t.projects.map((p) => `<tr><td><b>${esc(p.title)}</b>${p.org_name ? `<br>${esc(p.org_name)}` : ""}${p.completed_on ? `<br><span class="muted">Finished ${esc(dateNice(p.completed_on))}</span>` : ""}</td><td>${esc(p.skill)}</td><td>${esc(p.outcome || "")}</td><td style="text-align:right">${esc(p.hours)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="muted" style="font-size:.9rem">Each activity was confirmed by the listed supervisor by email or approved by a group leader. Check this transcript anytime at ${esc(location.origin + href("/verify/" + t.code))}.</p>
    </div>
  </div>`;
}

async function confirmView(tok) {
  chrome(Boolean(token && me));
  const r = await api(`/api/hub/confirm/${encodeURIComponent(tok)}`);
  const e = r.entry;
  const done = e.status === "verified" || e.status === "declined";
  app.innerHTML = `<div class="signin card">
    <h1>${done ? "Thanks, you're all set" : `Confirm ${esc(r.name.split(" ")[0])}'s volunteer ${e.kind === "hours" ? "hours" : "activity"}`}</h1>
    <p>${esc(r.name)} logged this on My Impact Hub and listed you as the person who can confirm it.</p>
    <div class="list"><div><span class="meta">Activity</span><b>${esc(e.activity)}</b></div>${e.org_name ? `<div><span class="meta">Organization</span><b>${esc(e.org_name)}</b></div>` : ""}<div><span class="meta">${e.kind === "ongoing" ? "Dates" : "Date"}</span><b>${esc(dateLine(e))}</b></div><div><span class="meta">Amount</span><b>${esc(e.amount)}</b></div></div>
    <div id="cf-area">${done ? `<div class="alert ${e.status === "verified" ? "success" : ""}">${e.status === "verified" ? "This is confirmed." : "You declined this."}</div>`
      : `<div class="row"><button class="btn" type="button" data-d="confirm">Yes, confirm this</button><button class="btn ghost" type="button" data-d="decline">This isn't right</button></div>`}</div>
    ${r.others?.length ? `<div class="stack" style="gap:10px"><h2 style="font-size:1.15rem">${r.others.length} more waiting for you</h2>
      <div class="list">${r.others.map((o) => `<div style="display:grid;gap:2px;justify-content:stretch"><div class="row between"><b>${esc(o.name)}</b><span>${esc(o.amount)}</span></div><span class="meta">${esc(o.activity)} · ${esc(dateLine(o))}</span></div>`).join("")}</div>
      <div id="cf-all"><button class="btn" type="button" data-all="1">Confirm all ${r.others.length + (done ? 0 : 1)}</button></div></div>` : ""}
    <p class="muted" style="font-size:.9rem">My Impact Hub by That's Just Good helps volunteers keep a trusted record of their service. No account needed to confirm.</p>
  </div>`;
  $$("[data-d]").forEach((b) => b.addEventListener("click", async () => {
    busy(b, true);
    try { const res = await api(`/api/hub/confirm/${encodeURIComponent(tok)}`, { method: "POST", body: { decision: b.dataset.d } }); $("#cf-area").innerHTML = `<div class="alert ${res.status === "verified" ? "success" : ""}">${res.status === "verified" ? "Thank you! It's confirmed." : "Thanks for letting us know. It won't count as confirmed."}</div>`; }
    catch (err) { busy(b, false); toast(err.message); }
  }));
  $("[data-all]")?.addEventListener("click", async (ev) => {
    busy(ev.target, true, "Confirming…");
    try { const res = await api(`/api/hub/confirm/${encodeURIComponent(tok)}`, { method: "POST", body: { decision: "confirm", all: true } }); $("#cf-all").innerHTML = `<div class="alert success">Thank you! You confirmed ${res.count} ${res.count === 1 ? "activity" : "activities"}.</div>`; $("#cf-area").innerHTML = ""; }
    catch (err) { busy(ev.target, false); toast(err.message); }
  });
}

/* ---------------- Good Points ---------------- */
const rewardsTabs = (cur) => `<div class="row between"><h1>Rewards</h1></div><nav class="subtabs" aria-label="Rewards">${[["/points", "Good Points"], ["/badges", "Badges"]].map(([p, l]) => `<a href="${href(p)}" ${p === cur ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
const thruText = (d) => (d ? `through ${dateNice(d)}` : "for life");
async function pointsView() {
  const r = await api("/api/hub/points");
  const c = r.challenge, y = r.year, L = r.lifetime;
  app.innerHTML = `<div class="stack-lg">
    ${rewardsTabs("/points")}
    <div class="status-hero">
      <div class="status-main">
        <span class="story-kicker">Your status</span>
        <b class="status-name">${esc(r.status.name)}</b>
        <span>${r.status.name === "Spark" ? `Everyone starts here. Earn ${esc((y.next?.needed ?? 0).toLocaleString())} more status points this year for Shine.` : `${esc(r.status.why)}, good ${esc(thruText(r.status.valid_through))} · ${Math.round(r.status.bonus * 100)}% bonus points`}</span>
      </div>
      <div class="status-ladder" aria-label="Status levels">${r.statuses.map((t) => `<div class="${t.name === r.status.name ? "on" : ""}"><b>${esc(t.name)}</b><span>${t.min ? esc(t.min.toLocaleString()) + " pts" : "Start"}</span></div>`).join("")}</div>
    </div>
    <div class="grid2">
      <div class="stack">
        <div class="card points-card">
          <div class="row between"><h2>${y.year} status points</h2><span class="pill">Starts over ${esc(dateNice(y.resets_on))}</span></div>
          <div class="row between" style="align-items:flex-end"><b class="points-big">${esc(y.points.toLocaleString())}</b><span>${y.next ? `${esc(y.next.needed.toLocaleString())} to ${esc(y.next.name)}` : "Top status reached"}</span></div>
          <div class="bar"><i style="width:${pct(y.next?.progress ?? 1, 1)}%"></i></div>
          <p class="meta" style="margin:0">Status you earn this year lasts through the end of next year.</p>
        </div>
        <div class="card points-card">
          <div class="row between"><h2>Lifetime points</h2>${L.level ? `<span class="pill sun">${esc(L.level)}</span>` : ""}</div>
          <div class="row between" style="align-items:flex-end"><b class="points-big">${esc(L.points.toLocaleString())}</b><span>${L.next ? `${esc(L.next.needed.toLocaleString())} to ${esc(L.next.name)}` : "Highest lifetime level"}</span></div>
          <div class="bar"><i style="width:${pct(L.next?.progress ?? 1, 1)}%"></i></div>
          <p class="meta" style="margin:0">Lifetime points never reset. ${r.lifetime_levels.map((l) => `${esc(l.name)} at ${esc(l.min.toLocaleString())}`).join(", ")} keeps that status for life.</p>
        </div>
        ${r.waiting_to_double ? `<div class="alert">You have <b>${esc(r.waiting_to_double)}</b> more points waiting. Self-reported activity earns half until someone confirms it. <a href="${href("/hours")}">See what's waiting</a></div>` : ""}
        <div class="card challenge-card"><span class="pill">This month's challenge</span><h2>${esc(c.title)}</h2><p class="muted" style="margin:0">${esc(c.how)}. Finish with confirmed activity for 100 bonus points.</p>
          <div class="bar"><i style="width:${pct(c.done, c.goal)}%"></i></div><span class="meta">${Math.min(c.done, c.goal)} of ${c.goal} logged, ${Math.min(c.confirmed, c.goal)} confirmed${c.complete ? " · Complete!" : ""}</span></div>
        <div class="card"><h2>Where this year's points came from</h2><div class="list">
          ${[["Activity", y.breakdown.activity], ["Status bonus", y.breakdown.status_bonus], ["Badges", y.breakdown.badges], ["Skills projects", y.breakdown.projects], ["Monthly streaks", y.breakdown.streaks], ["Challenges", y.breakdown.challenges]].map(([l, n]) => `<div><span>${l}</span><b>${esc(n.toLocaleString())}</b></div>`).join("")}
        </div>${r.streak_months >= 2 ? `<p class="meta">You're on a ${r.streak_months}-month streak.</p>` : ""}</div>
        <div class="card"><h2>Recent points</h2>${r.recent.length ? `<div class="list">${r.recent.map((x) => `<div><span>${esc(x.activity)}<br><span class="meta">${esc(dateNice(x.date))}${x.confirmed ? "" : " · half points until confirmed"}${x.bonus ? ` · includes +${esc(x.bonus)} status bonus` : ""}</span></span><b>+${esc(x.points)}</b></div>`).join("")}</div>` : `<p class="muted">Log your first activity this year to start earning.</p>`}</div>
      </div>
      <div class="stack">
        <div class="card"><h2>Status benefits</h2><div class="stack" style="gap:12px">${r.statuses.map((t) => `<div class="perk ${t.name === r.status.name ? "on" : ""}"><div class="row between"><b>${esc(t.name)}</b><span class="meta">${t.min ? esc(t.min.toLocaleString()) + " points a year" : "Everyone"}</span></div><ul>${t.perks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`).join("")}</div><p class="meta">Event perks start when status launches with our events calendar.</p></div>
        <div class="card"><h2>How to earn</h2><div class="list">${r.rules.map(([l, n]) => `<div><span>${esc(l)}</span><b>+${n}</b></div>`).join("")}</div><p class="meta">Self-reported activity earns half until it's confirmed. Points can't be bought, and Pro doesn't earn extra.</p></div>
        ${r.history.length > 1 ? `<div class="card"><h2>Past years</h2><div class="list">${r.history.map((h) => `<div><span>${h.year}</span><span>${esc(h.points.toLocaleString())} pts · <b>${esc(h.status)}</b></span></div>`).join("")}</div></div>` : ""}
        <div class="card unwrap-teaser" style="cursor:default"><span class="pill sun">Coming soon</span><h2>Partner rewards</h2><p>Discounts and perks from partners, unlocked by your status.</p></div>
      </div>
    </div>
  </div>`;
}

/* ---------------- Pro ---------------- */
const PRO_FEATURES = [["Verified transcripts with a check code", true], ["Service resume for college, scholarship and job applications", true], ["Premium Impact Unwrapped designs", true], ["Awards tracking and proof packets", false], ["Custom public profile page", false], ["Printed memory book option", false]];
async function proView() {
  const r = await api("/api/hub/pro");
  const paid = new URLSearchParams(location.search).get("paid");
  if (paid) homeCache = null;
  app.innerHTML = `<div class="stack-lg" style="max-width:900px">
    <div><h1>My Impact Hub Pro</h1><p class="muted">Everything in Free, plus the records that help with college, scholarships and jobs.</p></div>
    ${paid ? `<div class="alert success">Welcome to Pro! It can take a minute to show up.</div>` : ""}
    ${r.access.ok ? `<div class="card"><div class="row between"><b>You have Pro${r.access.own ? "" : ` through ${esc(r.access.via)}`}.</b>${r.has_billing ? `<button class="btn ghost small" type="button" id="portal">Manage billing</button>` : ""}</div><div class="row" style="gap:8px"><a class="btn small" href="${href("/transcripts")}">Transcripts</a><a class="btn ghost small" href="${href("/resume")}">Service resume</a><a class="btn ghost small" href="${href("/unwrapped")}">Unwrapped designs</a></div></div>`
      : `<div class="pro-plans">
          <div class="card"><span class="meta">Monthly</span><b class="points-big">$5</b><span>a month</span><button class="btn" type="button" data-buy="month">${r.teen ? "Ask my parent" : "Get Pro monthly"}</button></div>
          <div class="card featured"><span class="pill sun" style="justify-self:start">Save $12</span><b class="points-big">$48</b><span>a year</span><button class="btn" type="button" data-buy="year">${r.teen ? "Ask my parent" : "Get Pro yearly"}</button></div>
        </div>
        ${r.teen ? `<p class="muted">Because you're under 18, we'll email your parent a link to upgrade. You can't be charged without them.</p>` : `<p class="muted">Cancel any time. Free with any paid group or company plan, so ask your club or employer first.</p>`}
        <div id="buy-msg" aria-live="polite"></div>`}
    <div class="card"><h2>What's in Pro</h2><ul class="ticks">${PRO_FEATURES.map(([f, live]) => `<li>${esc(f)}${live ? "" : ` <span class="pill">Coming soon</span>`}</li>`).join("")}</ul>
      <p class="meta">Free always includes logging, confirmation and reminders, Good Points and badges, challenges, the memory book, Impact Unwrapped and parent view.</p></div>
  </div>`;
  $$("[data-buy]").forEach((b) => b.addEventListener("click", async () => {
    busy(b, true, "One moment…");
    try {
      const res = await api("/api/hub/pro/checkout", { method: "POST", body: { interval: b.dataset.buy } });
      if (res.asked_parent) { busy(b, false); $("#buy-msg").innerHTML = `<div class="alert success">We emailed your parent a link to upgrade.</div>`; return; }
      location.href = res.url;
    } catch (err) { busy(b, false); $("#buy-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  }));
  $("#portal")?.addEventListener("click", async (e) => { busy(e.target, true); try { location.href = (await api("/api/hub/pro/portal", { method: "POST" })).url; } catch (err) { busy(e.target, false); toast(err.message); } });
}

/* ---------------- Service resume (Pro) ---------------- */
async function resumeView() {
  let r;
  try { r = await api("/api/hub/resume"); }
  catch (e) { app.innerHTML = `<div class="card" style="max-width:640px"><h1>Service resume</h1><p class="muted">${esc(e.message)}</p><div><a class="btn" href="${href("/pro")}">See Pro</a></div></div>`; return; }
  const text = [`${r.name}${r.grad_year ? `, Class of ${r.grad_year}` : ""}`, `Verified community service: ${r.total} hours`, "", ...r.organizations.map((o) => `${o.org_name} (${dateNice(o.first)} to ${dateNice(o.last)}): ${o.hours} hours. ${o.activities.join("; ")}.`), ...(r.projects.length ? ["", "Skills-based projects", ...r.projects.map((p) => `${p.title}${p.org_name ? ", " + p.org_name : ""} (${p.skill}): ${p.outcome}`)] : [])].join("\n");
  app.innerHTML = `<div class="stack" style="max-width:860px">
    <div class="row between no-print"><div><h1>Service resume</h1><p class="muted">Confirmed activity only, grouped by organization. Paste it into college, scholarship or job applications.</p></div><div class="row" style="gap:8px"><button class="btn ghost small" type="button" id="copy">Copy as text</button><button class="btn small" type="button" onclick="print()">Print or save as PDF</button></div></div>
    <div class="transcript-doc">
      <div class="row between"><div><h2 style="margin:0">${esc(r.name)}</h2>${r.grad_year ? `<span class="muted">Class of ${esc(r.grad_year)}</span>` : ""}</div><div style="text-align:right"><b style="font-size:1.6rem">${esc(r.total)}</b><br><span class="muted">confirmed service hours</span></div></div>
      ${r.organizations.map((o) => `<div class="resume-item"><div class="row between"><b>${esc(o.org_name)}</b><span class="muted">${esc(dateNice(o.first))} to ${esc(dateNice(o.last))} · ${esc(o.hours)} hours</span></div>${o.causes.length ? `<span class="muted">${esc(o.causes.join(", "))}</span>` : ""}<ul>${o.activities.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>`).join("") || `<p class="muted">Nothing confirmed yet.</p>`}
      ${r.projects.length ? `<h3>Skills-based projects</h3>${r.projects.map((p) => `<div class="resume-item"><div class="row between"><b>${esc(p.title)}</b><span class="muted">${esc(p.skill)}</span></div>${p.org_name ? `<span class="muted">${esc(p.org_name)}</span>` : ""}<p style="margin:4px 0 0">${esc(p.outcome || "")}</p></div>`).join("")}` : ""}
      ${r.badges.length ? `<p class="muted" style="font-size:.9rem">Recognition on My Impact Hub: ${esc(r.badges.slice(0, 8).join(", "))}.</p>` : ""}
    </div>
  </div>`;
  $("#copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Couldn't copy. Try Print instead."); } });
}

/* ---------------- Public: parent view ---------------- */
async function parentView(tok) {
  chrome(Boolean(token && me));
  const r = await api(`/api/hub/parent/${encodeURIComponent(tok)}`);
  const first = esc(r.name.split(" ")[0]);
  const paid = new URLSearchParams(location.search).get("paid");
  app.innerHTML = `<div class="stack-lg" style="max-width:860px;margin:0 auto">
    <div><span class="pill sky">Parent view</span><h1 style="margin-top:8px">${esc(r.name)}'s volunteer record</h1><p class="muted">This private link lets you see everything ${first} logs on My Impact Hub. No account needed.</p></div>
    ${paid ? `<div class="alert success">Thank you! ${first} has Pro now.</div>` : ""}
    <div class="card"><h2>${r.status === "approved" ? "You approved this account" : r.status === "revoked" ? "You removed your approval" : `Approve ${first}'s account`}</h2>
      <p class="muted" style="margin:0">Teen accounts are private by default. Approving lets ${first} show as "${esc(r.name.split(" ")[0])} ${esc((r.name.split(" ").at(-1) || "")[0] || "")}." on their group's monthly leaderboard. Photos stay visible only to ${first}, you and their group leaders.</p>
      <div class="row" style="gap:8px">${r.status === "approved" ? `<button class="btn ghost small" type="button" data-pa="revoke">Remove approval</button>` : `<button class="btn" type="button" data-pa="approve">Approve</button>`}</div></div>
    <div class="kpis"><div class="kpi"><b>${esc(r.totals.verified)}</b><span>confirmed hours</span></div><div class="kpi"><b>${esc(r.totals.all)}</b><span>hours logged</span></div><div class="kpi"><b>${esc(r.totals.acts)}</b><span>acts of good and commitments</span></div><div class="kpi"><b>${esc(r.points_status)}</b><span>status, ${esc(r.points.toLocaleString())} lifetime points</span></div></div>
    ${r.groups.length ? `<p><b>Groups:</b> ${esc(r.groups.join(", "))}</p>` : ""}
    <div class="card"><h2>Activity</h2>${r.entries.length ? `<div class="list">${r.entries.map((e) => entryRow(e)).join("")}</div>` : `<p class="muted">Nothing logged yet.</p>`}</div>
    ${r.can_upgrade ? `<div class="card"><h2>Pro for ${first}</h2><p class="muted" style="margin:0">Verified transcripts with a check code and a service resume for college and scholarship applications. $5 a month or $48 a year. Cancel any time.</p><div class="row" style="gap:8px"><button class="btn" type="button" data-pro="year">$48 a year</button><button class="btn ghost" type="button" data-pro="month">$5 a month</button></div></div>` : r.pro ? `<p class="muted">${first} has Pro.</p>` : ""}
  </div>`;
  $$("[data-pa]").forEach((b) => b.addEventListener("click", async () => { busy(b, true); try { await api(`/api/hub/parent/${encodeURIComponent(tok)}`, { method: "POST", body: { action: b.dataset.pa } }); parentView(tok); } catch (err) { busy(b, false); toast(err.message); } }));
  $$("[data-pro]").forEach((b) => b.addEventListener("click", async () => { busy(b, true, "One moment…"); try { location.href = (await api(`/api/hub/parent/${encodeURIComponent(tok)}/pro`, { method: "POST", body: { interval: b.dataset.pro } })).url; } catch (err) { busy(b, false); toast(err.message); } }));
}

/* ---------------- Learn: Before the Line and training ---------------- */
const TONE = { made_it: ["Made it", "ok"], close: ["Barely made it", "warn"], hard: ["Went hungry", "hot"] };
const money = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
async function learnView() {
  const r = await api("/api/hub/learn");
  trainingCatalog = r.modules;
  const need = r.required.flatMap((x) => x.modules.filter((m) => !r.progress.modules[m]?.passed).map((m) => ({ id: m, group: x.group })));
  const groups = [...new Set(r.modules.map((m) => m.group))];
  app.innerHTML = `<div class="stack-lg">
    <h1>Learn</h1>
    ${need.length ? `<div class="alert"><b>Required by your group${new Set(need.map((n) => n.group)).size > 1 ? "s" : ""}:</b> ${need.map((n) => `<a href="${href("/learn/training/" + n.id)}">${esc(r.modules.find((m) => m.id === n.id)?.title || n.id)}</a>`).join(", ")}</div>` : ""}
    <section class="btl-hero">
      <div class="stack" style="gap:10px;max-width:62ch">
        <span class="story-kicker">Interactive experience · about 10 minutes each</span>
        <h2 class="btl-title">Before the Line</h2>
        <p>Everyone in a food line has a story about the month before they got there. Live one of them: a paycheck, bills that won't wait, and choices with no good answer. Then see why it happens and what you can do.</p>
      </div>
      <div class="btl-grid">${r.stories.map((s) => { const p = r.progress.stories[s.id]; return `<a class="btl-card" href="${href("/learn/story/" + s.id)}">
        <span class="btl-avatar" aria-hidden="true">${esc(s.name.replace(/^The /, "").slice(0, 1))}</span>
        <div class="stack" style="gap:2px"><b>${esc(s.name)}</b><span>${esc(s.title)}</span></div>
        <span class="pill ${p ? TONE[p.tone]?.[1] || "" : "sun"}">${p ? "Finished" : "Start"}</span>
      </a>`; }).join("")}</div>
    </section>
    <section class="stack">
      <div class="row between"><h2>Volunteer training</h2><span class="meta">${Object.values(r.progress.modules).filter((m) => m.passed).length} of ${r.modules.length} passed</span></div>
      <p class="muted" style="margin:0;max-width:62ch">Short lessons with a quiz. Pass with 80% or better to earn a certificate. They don't replace a certified CPR and first aid class, and we encourage everyone to take one.</p>
      ${groups.map((gname) => `<h3>${esc(gname)}</h3><div class="project-grid">${r.modules.filter((m) => m.group === gname).map((m) => { const p = r.progress.modules[m.id]; return `<a class="card rowlink project-card" href="${href("/learn/training/" + m.id)}">
        <div class="row between"><span class="meta">${m.minutes} min</span>${p?.passed ? `<span class="pill ok">Passed ${Math.round(p.score * 100)}%</span>` : need.some((n) => n.id === m.id) ? `<span class="pill hot">Required</span>` : ""}</div>
        <h2>${esc(m.title)}</h2><p class="muted" style="margin:0">${esc(m.summary)}</p></a>`; }).join("")}</div>`).join("")}
    </section>
    <section class="card"><h2>Learning badges</h2><div class="badge-grid">${r.badges.map((b) => `<div class="badge-card ${b.earned ? "" : "locked"}">${badgeEl(b)}<b>${esc(b.name)}</b><small>${esc(b.how)}</small></div>`).join("")}</div><p class="meta">Learning badges show on your profile. Status points come from real volunteering.</p></section>
  </div>`;
}

/* The story player */
async function storyView(id) {
  const E = await import("/assets/learn-engine.js");
  const { story } = await api(`/api/hub/learn/stories/${encodeURIComponent(id)}`);
  let st, w, pos, picks;
  const meters = () => `<div class="meters" aria-live="polite">
    <div><span>Week</span><b>${Math.min(w + 1, story.weeks.length)} of ${story.weeks.length}</b></div>
    <div><span>Money</span><b class="${st.money < 100 ? "low" : ""}">${money(st.money)}</b></div>
    <div><span>Food at home</span><b class="${st.food < 3 ? "low" : ""}">${st.food} ${st.food === 1 ? "day" : "days"}</b></div>
    <div><span>Stress</span><span class="stress" role="meter" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${st.stress}" aria-label="Stress ${st.stress} of 10"><i style="width:${st.stress * 10}%"></i></span></div>
  </div>`;
  const frame = (inner) => { app.innerHTML = `<div class="story-play"><div class="row between"><a class="meta" href="${href("/learn")}">‹ Learn</a><span class="meta">${esc(story.name)} · ${esc(story.title)}</span></div>${meters()}<div class="scene">${inner}</div></div>`; window.scrollTo(0, 0); };
  const chip = (label, v, unit = "") => (v ? `<span class="delta ${v > 0 ? "up" : "down"}">${label} ${v > 0 ? "+" : ""}${unit === "$" ? money(v) : v}${unit && unit !== "$" ? " " + unit : ""}</span>` : "");
  const intro = () => {
    st = E.start(story); w = 0; pos = 0; picks = [];
    app.innerHTML = `<div class="story-play">
      <a class="meta" href="${href("/learn")}">‹ Learn</a>
      <div class="scene intro"><span class="story-kicker">Before the Line · ${esc(story.cause)}</span><h1>${esc(story.name)}</h1><p class="lede">${esc(story.who)}</p>
        <div class="goal"><b>Your goal:</b> ${esc(story.goal)}</div>
        <ul class="how"><li><b>${story.weeks.length} weeks.</b> Each week, money comes in, bills go out, and you make choices.</li><li><b>Watch three things:</b> money, days of food at home, and stress.</li><li>If food runs out, you buy what the money left can cover. When both run out, the household goes hungry.</li></ul>
        <p class="meta">You start with ${money(st.money)} and ${st.food} days of food. Amounts are realistic examples for North Texas.</p>
        <div><button class="btn" type="button" id="go">Start ${esc(story.name.startsWith("The ") ? "the story" : story.name + "'s month")}</button></div></div></div>`;
    $("#go").addEventListener("click", weekStart);
  };
  const weekStart = () => {
    const before = st.log.length;
    E.payday(story, st, w);
    const items = st.log.slice(before);
    if (!items.length) return next();
    frame(`<span class="story-kicker">Week ${w + 1}</span><h2>This week</h2><div class="list">${items.map((i) => `<div><span>${esc(i.label)}</span><b>${i.money ? money(i.money) : ""}${i.food ? `+${i.food} days of food` : ""}</b></div>`).join("")}</div><div><button class="btn" type="button" id="nx">Continue</button></div>`);
    $("#nx").addEventListener("click", next);
  };
  const next = () => {
    const n = E.nextScene(story.weeks[w], st.flags, pos);
    if (!n) return weekDone();
    pos = n.index + 1;
    const sc = n.scene;
    frame(`<span class="story-kicker">Week ${w + 1}</span><p class="scene-text">${esc(sc.text)}</p><div class="choices">${sc.choices.map((c, i) => { const ok = E.canChoose(st, c); return `<button type="button" class="choice" data-c="${i}" ${ok ? "" : "disabled"}><span>${esc(c.label)}</span>${ok ? "" : `<small>Not enough money</small>`}</button>`; }).join("")}</div>`);
    $$("[data-c]").forEach((b) => b.addEventListener("click", () => {
      const c = sc.choices[Number(b.dataset.c)];
      const was = { money: st.money, food: st.food, stress: st.stress, debt: st.debt };
      E.choose(st, sc, c, w); picks.push(c.id);
      frame(`<span class="story-kicker">Week ${w + 1}</span><p class="scene-text muted">${esc(sc.text)}</p><div class="picked">${esc(c.label)}</div><p class="result">${esc(c.result)}</p>
        <div class="row" style="gap:6px">${chip("Money", st.money - was.money, "$")}${chip("Food", st.food - was.food, "days")}${chip("Stress", st.stress - was.stress)}${st.debt > was.debt ? `<span class="delta down">You owe ${money(st.debt - was.debt)}</span>` : ""}</div>
        <div><button class="btn" type="button" id="nx">Continue</button></div>`);
      $("#nx").addEventListener("click", next);
    }));
  };
  const weekDone = () => {
    E.weekEnd(story, st, w);
    const last = st.log.at(-1);
    frame(`<span class="story-kicker">End of week ${w + 1}</span><h2>${last.hungry ? "Not enough food this week" : "Everyone ate this week"}</h2>
      <div class="list">${last.bought ? `<div><span>Bought ${last.bought} more ${last.bought === 1 ? "day" : "days"} of food</span><b>${money(-last.spent)}</b></div>` : ""}<div><span>Days of meals used</span><b>${last.ate}</b></div>${last.hungry ? `<div><span>Days the household went hungry</span><b class="low">${last.hungry}</b></div>` : ""}</div>
      <div><button class="btn" type="button" id="nx">${w + 1 < story.weeks.length ? `Start week ${w + 2}` : "See how the month ended"}</button></div>`);
    $("#nx").addEventListener("click", () => { w++; pos = 0; if (w < story.weeks.length) weekStart(); else finish(); });
  };
  const finish = async () => {
    frame(`<p class="muted">Saving…</p>`);
    let r;
    try { r = await api(`/api/hub/learn/stories/${story.id}`, { method: "POST", body: { choices: picks } }); }
    catch (e) { frame(`<div class="alert error">${esc(e.message)}</div><div><button class="btn" type="button" id="again">Start again</button></div>`); $("#again").addEventListener("click", intro); return; }
    const o = r.outcome;
    homeCache = null;
    app.innerHTML = `<div class="story-play"><a class="meta" href="${href("/learn")}">‹ Learn</a>
      <div class="scene end ${o.tone}"><span class="pill ${TONE[o.tone][1]}">${TONE[o.tone][0]}</span><h1>${esc(o.headline)}</h1>${o.tone !== "made_it" ? `<p class="muted" style="margin:0">${[o.hungry_days ? `${o.hungry_days} ${o.hungry_days === 1 ? "day" : "days"} without enough food` : "", o.owed ? `${money(o.owed)} borrowed or billed for later` : "", o.stress >= 8 ? "stress near the breaking point" : ""].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}.</p>` : ""}
        <div class="kpis"><div class="kpi"><b>${o.hungry_days}</b><span>days without enough food</span></div><div class="kpi"><b>${money(o.money)}</b><span>left at the end</span></div>${o.owed ? `<div class="kpi"><b>${money(o.owed)}</b><span>owed next month</span></div>` : ""}<div class="kpi"><b>${o.stress} / 10</b><span>stress</span></div></div></div>
      <div class="card"><h2>Why this happens</h2><ul class="why">${r.why.map((f) => `<li>${esc(f.text)} <a href="${esc(f.source.url)}" target="_blank" rel="noopener">${esc(f.source.title)}</a></li>`).join("")}</ul></div>
      <form class="card" id="rf"><h2>Think about it</h2><label for="rf-t">${esc(r.reflect)}</label><textarea id="rf-t" rows="3" maxlength="2000" placeholder="Only you can see this."></textarea><div><button class="btn ghost small" type="submit">Save my thoughts</button></div></form>
      <div class="card"><h2>What you can do</h2><div class="list actions">${r.actions.map((a) => `<a class="rowlink" href="${a.path ? href(a.path) : esc(a.url)}" ${a.path ? "" : 'target="_blank" rel="noopener"'}><span>${esc(a.label)}</span><span aria-hidden="true">›</span></a>`).join("")}</div></div>
      <div class="row" style="gap:8px"><a class="btn ghost" href="${href("/learn")}">Try another story</a><button class="btn ghost" type="button" id="again">Play ${esc(story.name)} again</button></div></div>`;
    window.scrollTo(0, 0);
    $("#again").addEventListener("click", intro);
    $("#rf").addEventListener("submit", async (e) => { e.preventDefault(); try { await api(`/api/hub/learn/stories/${story.id}`, { method: "PATCH", body: { reflection: $("#rf-t").value } }); toast("Saved."); } catch (err) { toast(err.message); } });
  };
  intro();
}

/* Training: lessons, quiz, certificate */
async function trainingView(id) {
  const { module: m } = await api(`/api/hub/learn/modules/${encodeURIComponent(id)}`);
  let step = 0;
  const total = m.lessons.length + 1;
  const bar = () => `<div class="bar" aria-hidden="true"><i style="width:${Math.round((step / total) * 100)}%"></i></div>`;
  const head = () => `<a class="meta" href="${href("/learn")}">‹ Learn</a><div class="row between"><span class="story-kicker">${esc(m.group)} · ${m.minutes} min</span><span class="meta">${Math.min(step + 1, total)} of ${total}</span></div><h1>${esc(m.title)}</h1>${bar()}`;
  const lesson = () => {
    if (step >= m.lessons.length) return quiz();
    const l = m.lessons[step];
    app.innerHTML = `<div class="story-play">${head()}
      <div class="scene"><h2>${esc(l.heading)}</h2><ul class="lesson">${l.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <div class="row" style="gap:8px">${step ? `<button class="btn ghost" type="button" id="bk">Back</button>` : ""}<button class="btn" type="button" id="nx">${step + 1 < m.lessons.length ? "Next" : "Take the quiz"}</button></div></div>
      ${step === 0 && m.group === "Safety" ? `<p class="meta">These steps follow the official guidance listed at the end. They don't replace a certified CPR and first aid class.</p>` : ""}</div>`;
    window.scrollTo(0, 0);
    $("#nx").addEventListener("click", () => { step++; lesson(); });
    $("#bk")?.addEventListener("click", () => { step--; lesson(); });
  };
  const quiz = () => {
    app.innerHTML = `<div class="story-play">${head()}
      <form class="scene" id="qz"><h2>Quiz</h2><p class="muted" style="margin:0">Get ${Math.ceil(m.quiz.length * 0.8)} of ${m.quiz.length} right to pass.</p>
      ${m.quiz.map((q, i) => `<fieldset class="q" id="q${i}"><legend>${i + 1}. ${esc(q.q)}</legend>${q.options.map((o, k) => `<label class="opt"><input type="radio" name="q${i}" value="${k}" required><span>${esc(o)}</span></label>`).join("")}<p class="why-line" hidden></p></fieldset>`).join("")}
      <div class="row" style="gap:8px"><button class="btn ghost" type="button" id="bk">Back to lessons</button><button class="btn" type="submit">Check my answers</button></div><div id="qz-msg" aria-live="polite"></div></form></div>`;
    window.scrollTo(0, 0);
    $("#bk").addEventListener("click", () => { step = 0; lesson(); });
    $("#qz").addEventListener("submit", async (e) => {
      e.preventDefault();
      const answers = m.quiz.map((_, i) => e.target.querySelector(`input[name=q${i}]:checked`)?.value);
      if (answers.some((a) => a == null)) { $("#qz-msg").innerHTML = `<div class="alert error">Answer every question.</div>`; return; }
      const b = e.target.querySelector("button[type=submit]"); busy(b, true, "Checking…");
      try {
        const r = await api(`/api/hub/learn/modules/${m.id}`, { method: "POST", body: { answers: answers.map(Number) } });
        r.results.forEach((x, i) => {
          const fs = $(`#q${i}`); fs.classList.add(x.correct ? "right" : "wrong");
          const why = fs.querySelector(".why-line"); why.hidden = false; why.textContent = `${x.correct ? "Correct." : `The answer: ${m.quiz[i].options[x.answer]}.`} ${x.why}`;
          $$("input", fs).forEach((inp) => (inp.disabled = true));
        });
        homeCache = null;
        const pct = Math.round(r.score * 100);
        $("#qz-msg").innerHTML = r.passed
          ? `<div class="alert success"><b>You passed with ${pct}%.</b> <button class="btn small" type="button" id="cert">Get your certificate</button></div>`
          : `<div class="alert"><b>${pct}%.</b> You need 80% to pass. Review the answers above and try again. <button class="btn small" type="button" id="retry">Try again</button></div>`;
        b.remove();
        $("#cert")?.addEventListener("click", () => certificate(m, pct));
        $("#retry")?.addEventListener("click", quiz);
      } catch (err) { busy(b, false); $("#qz-msg").innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
    });
    const src = document.createElement("div");
    src.className = "card"; src.style.marginTop = "16px";
    src.innerHTML = m.sources.length ? `<h2>Sources</h2><ul class="why">${m.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join("")}</ul>` : "";
    if (m.sources.length) $(".story-play").append(src);
  };
  const certificate = (mod, pct) => {
    app.innerHTML = `<div class="stack" style="max-width:860px">
      <div class="row between no-print"><a class="meta" href="${href("/learn")}">‹ Learn</a><button class="btn small" type="button" onclick="print()">Print or save as PDF</button></div>
      <div class="certificate"><img class="logo" src="/images/brand/logo-horizontal.svg" alt="That's Just Good"><span class="story-kicker">Certificate of completion</span><h1>${esc(me?.name || "")}</h1><p>completed the volunteer training</p><h2>${esc(mod.title)}</h2><p class="muted">Passed with ${pct}% on ${esc(dateNice(today()))} · My Impact Hub by That's Just Good</p><p class="meta">This training doesn't replace a certified CPR and first aid class.</p></div>
    </div>`;
    window.scrollTo(0, 0);
  };
  lesson();
}

boot();
