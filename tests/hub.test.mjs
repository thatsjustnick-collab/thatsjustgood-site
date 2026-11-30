// My Impact Hub flows against the in-memory stand-ins. Run: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.URL = "http://localhost:8888";
delete process.env.SUPABASE_URL; delete process.env.BREVO_API_KEY;

const { default: api } = await import("../netlify/functions/api.mjs");
const { resetMemoryStore } = await import("../netlify/lib/store.mjs");
const { getOutbox, clearOutbox } = await import("../netlify/lib/notify.mjs");
const { personalBadges } = await import("../netlify/lib/badges.mjs");

const call = async (method, path, data, who) => {
  const res = await api(new Request("http://localhost:8888" + path, {
    method,
    headers: { "content-type": "application/json", ...(who ? { authorization: who === "admin" ? "Bearer dev-admin" : `Bearer dev-member:${who}` } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  }));
  const type = res.headers.get("content-type") || "";
  return { status: res.status, data: type.includes("json") ? await res.json() : await res.text() };
};
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

beforeEach(() => { resetMemoryStore(); clearOutbox(); });

test("sign-in and profile setup", async () => {
  assert.equal((await call("GET", "/api/hub/home")).status, 401);
  assert.equal((await call("GET", "/api/hub/home", null, "maya@example.com")).status, 409);
  assert.equal((await call("POST", "/api/hub/me", { name: "Maya Rivera" }, "maya@example.com")).status, 400, "13+ confirmation required");
  const r = await call("POST", "/api/hub/me", { name: "Maya Rivera", birthdate: "1990-05-01", grad_year: 2028 }, "maya@example.com");
  assert.equal(r.status, 200);
  const h = await call("GET", "/api/hub/home", null, "maya@example.com");
  assert.equal(h.status, 200);
  assert.equal(h.data.totals.verified, 0);
});

test("group, supervisor confirmation, leader approval, report and transcript", async () => {
  await call("POST", "/api/hub/me", { name: "Ms. Carter", birthdate: "1990-05-01" }, "carter@lincoln.org");
  await call("POST", "/api/hub/me", { name: "Maya Rivera", birthdate: "1990-05-01" }, "maya@example.com");
  const g = (await call("POST", "/api/hub/groups", { name: "Lincoln High NHS", kind: "chapter", goal_hours: 1500, per_member_hours: 20 }, "carter@lincoln.org")).data.group;
  assert.ok(g.join_code);
  assert.equal((await call("GET", `/api/hub/join/${g.join_code}`)).data.group.name, "Lincoln High NHS");
  assert.equal((await call("POST", `/api/hub/join/${g.join_code}`, {}, "maya@example.com")).status, 200);

  // Log with a supervisor: email goes out, then the supervisor confirms with one click
  const bad = await call("POST", "/api/hub/entries", { activity: "Food bank", date: day(2), hours: 3 }, "maya@example.com");
  assert.equal(bad.status, 400, "honor code required");
  const e = (await call("POST", "/api/hub/entries", { activity: "Food bank sorting", org_name: "Community Food Bank", cause: "hunger", date: day(2), hours: 3, group_id: g.id, supervisor_name: "Dana", supervisor_email: "dana@foodbank.org", honor: true }, "maya@example.com")).data.entry;
  assert.equal(e.status, "awaiting_supervisor");
  const mail = getOutbox().find((m) => m.to === "dana@foodbank.org");
  assert.ok(mail && /confirm/i.test(mail.subject));
  assert.equal((await call("GET", `/api/hub/confirm/${e.verify_token}`)).data.name, "Maya Rivera");
  assert.equal((await call("POST", `/api/hub/confirm/${e.verify_token}`, { decision: "confirm" })).data.status, "verified");

  // A future date is rejected
  assert.equal((await call("POST", "/api/hub/entries", { activity: "x", date: day(-3), hours: 1, honor: true, no_contact: true }, "maya@example.com")).status, 400);

  // Leader sees the queue and approves; members can't
  assert.equal((await call("POST", `/api/hub/groups/${g.id}/review`, { ids: [e.id], action: "approve" }, "maya@example.com")).status, 403);
  const gv = (await call("GET", `/api/hub/groups/${g.id}`, null, "carter@lincoln.org")).data;
  assert.equal(gv.queue.length, 1);
  assert.equal((await call("POST", `/api/hub/groups/${g.id}/review`, { ids: [e.id], action: "approve" }, "carter@lincoln.org")).data.updated, 1);
  const after = (await call("GET", `/api/hub/groups/${g.id}`, null, "maya@example.com")).data;
  assert.equal(after.total_hours, 3);
  assert.equal(after.roster, undefined, "members don't see the roster");

  const rep = (await call("GET", `/api/hub/groups/${g.id}/report?month=${day(2).slice(0, 7)}`, null, "carter@lincoln.org")).data;
  assert.equal(rep.hours, 3);
  assert.equal(rep.top[0].name, "Maya Rivera");
  const csv = await call("GET", `/api/hub/groups/${g.id}/export`, null, "carter@lincoln.org");
  assert.match(csv.data, /Food bank sorting/);

  // Transcripts need a paid plan: starter group doesn't qualify
  assert.equal((await call("POST", "/api/hub/transcripts", {}, "maya@example.com")).status, 402);
  const people = (await call("GET", "/api/admin/hub", null, "admin")).data.people;
  const maya = people.find((p) => p.email === "maya@example.com");
  assert.equal((await call("PATCH", `/api/admin/hub/people/${maya.id}`, { plan: "pro" }, "admin")).status, 200);
  const t = (await call("POST", "/api/hub/transcripts", {}, "maya@example.com")).data;
  assert.match(t.code, /^TJG-/);
  const v = (await call("GET", `/api/hub/verify/${t.code}`)).data;
  assert.equal(v.total, 3);
  assert.equal(v.name, "Maya Rivera");
});

test("starter groups cap at 25 members and leaders can't exceed plan", async () => {
  await call("POST", "/api/hub/me", { name: "Lead", birthdate: "1990-05-01" }, "lead@x.org");
  const g = (await call("POST", "/api/hub/groups", { name: "Club" }, "lead@x.org")).data.group;
  for (let i = 0; i < 24; i++) {
    await call("POST", "/api/hub/me", { name: "M" + i, birthdate: "1990-05-01" }, `m${i}@x.org`);
    assert.equal((await call("POST", `/api/hub/join/${g.join_code}`, {}, `m${i}@x.org`)).status, 200);
  }
  await call("POST", "/api/hub/me", { name: "Extra", birthdate: "1990-05-01" }, "extra@x.org");
  assert.equal((await call("POST", `/api/hub/join/${g.join_code}`, {}, "extra@x.org")).status, 400);
  const roster = (await call("GET", `/api/hub/groups/${g.id}`, null, "lead@x.org")).data.roster;
  const someone = roster.find((r) => r.role === "member");
  assert.equal((await call("PATCH", `/api/hub/groups/${g.id}/members/${someone.member_id}`, { role: "leader" }, "lead@x.org")).status, 400);
});

test("work email domains join their group automatically", async () => {
  await call("POST", "/api/hub/me", { name: "HR Lead", birthdate: "1990-05-01" }, "hr@acme.com");
  const g = (await call("POST", "/api/hub/groups", { name: "Acme Gives", kind: "company" }, "hr@acme.com")).data.group;
  assert.equal((await call("PATCH", `/api/hub/groups/${g.id}`, { email_domain: "gmail.com" }, "hr@acme.com")).status, 400);
  await call("PATCH", `/api/hub/groups/${g.id}`, { email_domain: "acme.com" }, "hr@acme.com");
  await call("POST", "/api/hub/me", { name: "Sam", birthdate: "1990-05-01" }, "sam@acme.com");
  const home = (await call("GET", "/api/hub/home", null, "sam@acme.com")).data;
  assert.equal(home.groups[0]?.name, "Acme Gives");
});

test("badges count verified hours only", () => {
  const e = (date, hours, cause, status = "verified") => ({ date, hours, cause, status, approval: null });
  const b = personalBadges([e("2026-01-19", 6, "hunger"), e("2026-02-07", 5, "hunger"), e("2026-03-07", 2, "education"), e("2026-04-04", 50, "education", "unverified")]);
  const got = (c) => b.badges.find((x) => x.code === c).earned;
  assert.equal(b.total, 13);
  assert.ok(got("hours-10"));
  assert.ok(!got("hours-25"));
  assert.ok(got("cause-hunger"));
  assert.ok(!got("cause-education"), "unverified hours don't count");
  assert.ok(got("streak-3"));
  assert.ok(got("day-mlk"), "Jan 19, 2026 is MLK Day");
});

test("website leads are saved for the dashboard and can be invited", async () => {
  assert.equal((await call("POST", "/api/leads", { "form-name": "hub-waitlist", name: "Jordan", email: "jordan@example.com", joining_as: "Group or chapter leader" })).status, 201);
  assert.equal((await call("POST", "/api/leads", { "form-name": "impact-partners", name: "Riley", email: "riley@northwind.com", company: "Northwind", employees: "251 to 500" })).status, 201);
  const leads = (await call("GET", "/api/admin/leads", null, "admin")).data.leads;
  assert.equal(leads.length, 2);
  const wl = leads.find((l) => l.kind === "hub_waitlist");
  assert.equal((await call("POST", `/api/admin/leads/${wl.id}/invite`, {}, "admin")).data.lead.status, "invited");
  assert.ok(getOutbox().some((m) => m.to === "jordan@example.com"));
  assert.equal(leads.find((l) => l.kind === "partners").organization, "Northwind");
});

test("acts of good, ongoing commitments like fostering, photos, memory book and Unwrapped", async () => {
  await call("POST", "/api/hub/me", { name: "Ava King", birthdate: "1990-05-01" }, "ava@example.com");
  const h = (await call("GET", "/api/hub/home", null, "ava@example.com")).data;
  assert.ok(h.ideas.animals.some(([k, a]) => k === "ongoing" && /foster/i.test(a)), "foster idea for animals");
  assert.ok(h.skills.includes("Design"));

  // A foster: ongoing, no hours needed, counts pets; end date can't be before the start
  assert.equal((await call("POST", "/api/hub/entries", { kind: "ongoing", activity: "Fostered a pup", cause: "animals", date: day(40), end_date: day(50), honor: true, no_contact: true }, "ava@example.com")).status, 400);
  const foster = (await call("POST", "/api/hub/entries", { kind: "ongoing", activity: "Fostered a litter of puppies", cause: "animals", org_name: "Paws Rescue", date: day(45), quantity: 3, unit: "pups", supervisor_email: "lee@paws.org", honor: true }, "ava@example.com")).data.entry;
  assert.equal(foster.kind, "ongoing");
  assert.equal(foster.hours, 0);
  assert.match(foster.amount, /3 pups, 7 weeks/);
  assert.match(getOutbox().find((m) => m.to === "lee@paws.org").subject, /activity/);
  await call("POST", `/api/hub/confirm/${foster.verify_token}`, { decision: "confirm" });
  // Mark it finished
  const done = (await call("PATCH", `/api/hub/entries/${foster.id}`, { end_date: day(1) }, "ava@example.com")).data.entry;
  assert.equal(done.end_date, day(1));

  // A one-time act: a rescue, hours optional; time entries still need hours
  const rescue = (await call("POST", "/api/hub/entries", { kind: "act", activity: "Rescued a pup from the highway", cause: "animals", date: day(3), honor: true, no_contact: true }, "ava@example.com")).data.entry;
  assert.equal(rescue.amount, "Act of good");
  assert.equal((await call("POST", "/api/hub/entries", { kind: "hours", activity: "Shelter shift", date: day(3), honor: true, no_contact: true }, "ava@example.com")).status, 400);

  // Up to 3 photos per activity, then removable
  const px = { content_type: "image/jpeg", data_base64: Buffer.from("fakejpeg").toString("base64") };
  for (let i = 0; i < 3; i++) assert.equal((await call("POST", `/api/hub/entries/${rescue.id}/photo`, px, "ava@example.com")).status, 200);
  const fourth = await call("POST", `/api/hub/entries/${rescue.id}/photo`, px, "ava@example.com");
  assert.equal(fourth.status, 400);
  assert.match(fourth.data.error, /up to 3/);
  const less = (await call("DELETE", `/api/hub/entries/${rescue.id}/photos/0`, null, "ava@example.com")).data.entry;
  assert.equal(less.photos.length, 2);

  // Badges: foster and act badges come from confirmed activity only
  const b = (await call("GET", "/api/hub/badges", null, "ava@example.com")).data.badges;
  assert.ok(b.find((x) => x.code === "foster-1").earned);
  assert.ok(b.find((x) => x.code === "commit-30").earned);
  assert.ok(!b.find((x) => x.code === "rescue-1").earned, "unconfirmed rescue doesn't count yet");

  // Memory book groups photos by month
  const mem = (await call("GET", "/api/hub/memories", null, "ava@example.com")).data;
  assert.equal(mem.months.flatMap((m) => m.items).length, 1);
  assert.equal(mem.months[0].items[0].photos.length, 2);

  // Unwrapped for this year
  const u = (await call("GET", `/api/hub/unwrapped/${new Date().getUTCFullYear()}`, null, "ava@example.com")).data;
  assert.equal(u.acts, 1);
  assert.equal(u.commitments, 1);
  assert.ok(u.commitment_days >= 30);
  assert.equal(u.top_cause.label, "Animals");
  assert.equal(u.persona, "The Pet Protector");
  assert.equal(u.photos.length, 2);
  assert.ok(u.badges.some((x) => x.code === "foster-1"));
  assert.equal((await call("GET", `/api/hub/unwrapped/${new Date().getUTCFullYear() + 1}`, null, "ava@example.com")).status, 400);
});

test("skills-based projects", async () => {
  await call("POST", "/api/hub/me", { name: "Jordan Ellis", birthdate: "1990-05-01" }, "jordan@example.com");
  await call("POST", "/api/hub/me", { name: "Sam Tran", birthdate: "1990-05-01" }, "sam@example.com");
  assert.equal((await call("POST", "/api/hub/projects", { title: "Logo", skill: "Juggling" }, "jordan@example.com")).status, 400);
  const p = (await call("POST", "/api/hub/projects", { title: "New logo for Paws Rescue", skill: "Design", org_name: "Paws Rescue", cause: "animals" }, "jordan@example.com")).data.project;
  assert.equal(p.status, "active");
  // Someone else can't see it or log to it
  assert.equal((await call("GET", `/api/hub/projects/${p.id}`, null, "sam@example.com")).status, 404);
  assert.equal((await call("POST", "/api/hub/entries", { activity: "Sketches", date: day(5), hours: 2, project_id: p.id, honor: true, no_contact: true }, "sam@example.com")).status, 404);
  // Log sessions; org and cause come from the project
  const s1 = (await call("POST", "/api/hub/entries", { activity: "Logo sketches", date: day(5), hours: 4, project_id: p.id, supervisor_email: "kim@paws.org", honor: true }, "jordan@example.com")).data.entry;
  assert.equal(s1.cause, "animals");
  assert.equal(s1.org_name, "Paws Rescue");
  await call("POST", `/api/hub/confirm/${s1.verify_token}`, { decision: "confirm" });
  await call("POST", "/api/hub/entries", { activity: "Final files", date: day(2), hours: 6, project_id: p.id, honor: true, no_contact: true }, "jordan@example.com");
  const v = (await call("GET", `/api/hub/projects/${p.id}`, null, "jordan@example.com")).data.project;
  assert.equal(v.total_hours, 10);
  assert.equal(v.verified_hours, 4);
  assert.equal(v.sessions, 2);
  // Can't delete with hours logged; completing needs what was delivered
  assert.equal((await call("DELETE", `/api/hub/projects/${p.id}`, null, "jordan@example.com")).status, 400);
  assert.equal((await call("PATCH", `/api/hub/projects/${p.id}`, { status: "completed" }, "jordan@example.com")).status, 400);
  assert.equal((await call("PATCH", `/api/hub/projects/${p.id}`, { status: "completed", outcome: "Logo", outcome_url: "javascript:alert(1)" }, "jordan@example.com")).status, 400);
  const c = (await call("PATCH", `/api/hub/projects/${p.id}`, { status: "completed", outcome: "A new logo and adoption flyer template", outcome_url: "https://example.com/paws" }, "jordan@example.com")).data.project;
  assert.equal(c.status, "completed");
  const b = (await call("GET", "/api/hub/badges", null, "jordan@example.com")).data.badges;
  assert.ok(b.find((x) => x.code === "project-1").earned);
  // Completed projects land on the transcript
  const prof = (await call("GET", "/api/admin/hub", null, "admin")).data.people.find((x) => x.email === "jordan@example.com");
  await call("PATCH", `/api/admin/hub/people/${prof.id}`, { plan: "pro" }, "admin");
  const t = (await call("POST", "/api/hub/transcripts", {}, "jordan@example.com")).data;
  const tv = (await call("GET", `/api/hub/verify/${t.code}`)).data;
  assert.equal(tv.projects.length, 1);
  assert.equal(tv.projects[0].skill, "Design");
  assert.equal(tv.projects[0].hours, 4, "only confirmed hours count on the transcript");
});

const yearsAgo = (n) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); d.setUTCDate(d.getUTCDate() - 2); return d.toISOString().slice(0, 10); };

test("teens: birthday required, under 13 blocked, parent link and approval, first name only to others", async () => {
  assert.equal((await call("POST", "/api/hub/me", { name: "Kid Kim" }, "kid@example.com")).status, 400);
  const young = await call("POST", "/api/hub/me", { name: "Kid Kim", birthdate: yearsAgo(12) }, "kid@example.com");
  assert.equal(young.status, 400);
  assert.match(young.data.error, /13 and up/);
  assert.equal((await call("POST", "/api/hub/me", { name: "Tia Lopez", birthdate: yearsAgo(15) }, "tia@example.com")).status, 400, "teens need a parent email");
  assert.equal((await call("POST", "/api/hub/me", { name: "Tia Lopez", birthdate: yearsAgo(15), parent_email: "tia@example.com" }, "tia@example.com")).status, 400);
  const tia = (await call("POST", "/api/hub/me", { name: "Tia Lopez", birthdate: yearsAgo(15), parent_email: "mom@example.com" }, "tia@example.com")).data.profile;
  assert.equal(tia.parent_status, "pending");
  const mail = getOutbox().find((m) => m.to === "mom@example.com");
  assert.ok(mail, "parent gets an email");
  const tok = mail.html.match(/\/parent\/([A-Za-z0-9_-]+)/)[1];
  // Birthday can't be changed later
  await call("POST", "/api/hub/me", { name: "Tia Lopez", birthdate: yearsAgo(30), parent_email: "mom@example.com" }, "tia@example.com");
  assert.equal((await call("GET", "/api/hub/me", null, "tia@example.com")).data.profile.birthdate, yearsAgo(15));
  // Supervisor sees first name and last initial only
  const e = (await call("POST", "/api/hub/entries", { activity: "Shelter shift", date: day(2), hours: 2, supervisor_email: "boss@shelter.org", honor: true }, "tia@example.com")).data.entry;
  const sv = (await call("GET", `/api/hub/confirm/${e.verify_token}`)).data;
  assert.equal(sv.name, "Tia L.");
  assert.ok(!getOutbox().find((m) => m.to === "boss@shelter.org").subject.includes("Lopez"));
  assert.equal((await call("POST", "/api/hub/entries", { activity: "x", date: day(2), hours: 1, supervisor_email: "mom@example.com", honor: true }, "tia@example.com")).status, 400, "a parent can't confirm");
  // Parent view and approval
  const pv = (await call("GET", `/api/hub/parent/${tok}`)).data;
  assert.equal(pv.name, "Tia Lopez");
  assert.equal(pv.entries.length, 1);
  assert.equal((await call("POST", `/api/hub/parent/${tok}`, { action: "approve" })).data.status, "approved");
  assert.equal((await call("GET", "/api/hub/parent/nope")).status, 404);
  // Teens can't buy Pro themselves: it asks the parent
  const pro = (await call("POST", "/api/hub/pro/checkout", { interval: "month" }, "tia@example.com")).data;
  assert.equal(pro.asked_parent, true);
  const parentCheckout = (await call("POST", `/api/hub/parent/${tok}/pro`, { interval: "year" })).data;
  assert.match(parentCheckout.url, /checkout-complete/);
});

test("verification: contact or skip, reminders, self-reported after 14 days, org directory, confirm all, proof levels", async () => {
  await call("POST", "/api/hub/me", { name: "Owen Park", birthdate: "1988-03-03" }, "owen@example.com");
  await call("POST", "/api/hub/me", { name: "Rae Diaz", birthdate: "1992-07-07" }, "rae@example.com");
  const none = await call("POST", "/api/hub/entries", { activity: "Food sort", date: day(3), hours: 2, honor: true }, "owen@example.com");
  assert.equal(none.status, 400);
  assert.match(none.data.error, /No one to ask/);
  const self = (await call("POST", "/api/hub/entries", { activity: "Litter pickup", date: day(3), hours: 1, no_contact: true, honor: true }, "owen@example.com")).data.entry;
  assert.equal(self.evidence, "self");
  await call("POST", `/api/hub/entries/${self.id}/photo`, { content_type: "image/jpeg", data_base64: Buffer.from("x").toString("base64") }, "owen@example.com");
  const withPhoto = (await call("GET", "/api/hub/entries", null, "owen@example.com")).data.entries.find((x) => x.id === self.id);
  assert.equal(withPhoto.evidence, "proof");
  assert.match(withPhoto.photos[0], /^\/dev-photos\//, "private photos come back as links");
  // Two requests to the same contact, then reminders and expiry
  const a = (await call("POST", "/api/hub/entries", { activity: "Meal prep", org_name: "Hope Kitchen", date: day(20), hours: 3, supervisor_email: "chef@hope.org", supervisor_name: "Chef Lin", honor: true }, "owen@example.com")).data.entry;
  const b = (await call("POST", "/api/hub/entries", { activity: "Meal prep", org_name: "Hope Kitchen", date: day(18), hours: 2, supervisor_email: "chef@hope.org", honor: true }, "rae@example.com")).data.entry;
  const { runHubReminders } = await import("../netlify/lib/hub.mjs");
  const before = getOutbox().filter((m) => m.to === "chef@hope.org").length;
  const in4 = new Date(Date.now() + 4 * 86400000);
  assert.equal((await runHubReminders(in4)).reminded, 1, "one email per contact, not per entry");
  assert.equal(getOutbox().filter((m) => m.to === "chef@hope.org").length, before + 1);
  assert.match(getOutbox().filter((m) => m.to === "chef@hope.org").at(-1).subject, /^Reminder/);
  assert.equal((await runHubReminders(in4)).reminded, 0, "no double reminders");
  assert.equal((await runHubReminders(new Date(Date.now() + 15 * 86400000))).expired, 2);
  const expired = (await call("GET", "/api/hub/entries", null, "owen@example.com")).data.entries.find((x) => x.id === a.id);
  assert.equal(expired.status, "unverified");
  assert.equal(expired.evidence, "self");
  // A late reply still works, and one tap confirms everything waiting for that contact
  const view = (await call("GET", `/api/hub/confirm/${a.verify_token}`)).data;
  assert.equal(view.others.length, 1);
  assert.equal(view.others[0].name, "Rae Diaz");
  assert.equal((await call("POST", `/api/hub/confirm/${a.verify_token}`, { decision: "confirm", all: true })).data.count, 2);
  // The organization is now in the directory; volunteers never see its email
  const orgs = (await call("GET", "/api/hub/orgs?q=hope", null, "rae@example.com")).data.orgs;
  assert.equal(orgs.length, 1);
  assert.equal(orgs[0].has_contact, true);
  assert.equal(orgs[0].contact_email, undefined);
  // Picking it sends the request to their contact automatically
  const c = (await call("POST", "/api/hub/entries", { activity: "Meal prep", org_id: orgs[0].id, date: day(1), hours: 2, honor: true }, "rae@example.com")).data.entry;
  assert.equal(c.status, "awaiting_supervisor");
  assert.equal(c.org_name, "Hope Kitchen");
  assert.ok(getOutbox().some((m) => m.to === "chef@hope.org" && m.html.includes(c.verify_token)));
  const home = (await call("GET", "/api/hub/home", null, "owen@example.com")).data;
  assert.equal(home.totals.verified, 3);
  assert.equal(home.totals.proof, 1);
});

test("Pro plan and Good Points", async () => {
  await call("POST", "/api/hub/me", { name: "Lee Grant", birthdate: "1985-01-01" }, "lee@example.com");
  assert.equal((await call("GET", "/api/hub/resume", null, "lee@example.com")).status, 402);
  const co = (await call("POST", "/api/hub/pro/checkout", { interval: "month" }, "lee@example.com")).data;
  assert.match(co.url, /kind=hub_pro/);
  // Simulated Stripe checkout turns on Pro
  const { activatePro } = await import("../netlify/lib/hub.mjs");
  await activatePro({ profile_id: new URL(co.url).searchParams.get("profile_id") });
  assert.equal((await call("GET", "/api/hub/pro", null, "lee@example.com")).data.access.ok, true);
  // Points: self-reported earns half, confirmed earns full
  const s1 = (await call("POST", "/api/hub/entries", { activity: "Park cleanup", org_name: "City Parks", date: day(2), hours: 2, supervisor_email: "park@city.gov", honor: true }, "lee@example.com")).data.entry;
  let pts = (await call("GET", "/api/hub/points", null, "lee@example.com")).data;
  assert.equal(pts.year.breakdown.activity, 10);
  assert.equal(pts.waiting_to_double, 10);
  await call("POST", `/api/hub/confirm/${s1.verify_token}`, { decision: "confirm" });
  pts = (await call("GET", "/api/hub/points", null, "lee@example.com")).data;
  assert.equal(pts.year.breakdown.activity, 20);
  assert.ok(pts.year.breakdown.badges >= 50, "badge bonus");
  assert.equal(pts.status.name, "Spark");
  assert.equal(pts.lifetime.points, pts.year.points);
  assert.ok(pts.challenge.title);
  const r = (await call("GET", "/api/hub/resume", null, "lee@example.com")).data;
  assert.equal(r.organizations[0].org_name, "City Parks");
});

test("Good Points work like an airline: yearly status resets, carries into next year, lifetime never resets", async () => {
  const { pointsFor } = await import("../netlify/lib/points.mjs");
  const e = (date, hours, extra = {}) => ({ id: date + hours, date, hours, kind: "hours", status: "verified", activity: "Shift", ...extra });
  // 2025: 60 confirmed hours = 600 points of activity, enough for Shine (500)
  const y2025 = Array.from({ length: 6 }, (_, i) => e(`2025-0${i + 1}-10`, 10));
  let p = pointsFor(y2025, [], { today: "2025-12-15" });
  assert.equal(p.year.earned, "Shine");
  assert.equal(p.status.name, "Shine");
  assert.equal(p.status.valid_through, "2026-12-31", "status earned this year lasts through next year");
  // Jan 2026: the yearly count starts over, but Shine carries for the year, with its 10% bonus
  const jan = [...y2025, e("2026-01-05", 2)];
  p = pointsFor(jan, [], { today: "2026-01-20" });
  assert.equal(p.year.points < 100, true, "yearly points reset");
  assert.equal(p.year.breakdown.status_bonus, 2, "10% bonus on 20 points");
  assert.equal(p.status.name, "Shine");
  assert.equal(p.status.valid_through, "2026-12-31");
  assert.ok(p.lifetime.points > 600, "lifetime keeps everything");
  // Jan 2028 with nothing in 2027: status falls back to Spark, lifetime stays
  p = pointsFor(jan, [], { today: "2028-01-10" });
  assert.equal(p.status.name, "Spark");
  assert.ok(p.lifetime.points > 600);
  assert.deepEqual(p.history.map((h) => h.year), [2028, 2027, 2026, 2025]);
  // Lifetime Shine (10,000) locks in Shine forever
  const big = Array.from({ length: 50 }, (_, i) => e(`2020-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`, 24));
  p = pointsFor(big, [], { today: "2030-06-01" });
  assert.equal(p.lifetime.level, "Lifetime Shine");
  assert.equal(p.status.name, "Shine");
  assert.equal(p.status.valid_through, null, "lifetime status never expires");
  // Self-reported earns half
  p = pointsFor([e("2026-03-01", 2, { status: "unverified" })], [], { today: "2026-03-02" });
  assert.equal(p.year.breakdown.activity, 10);
});

test("bring your group or company: plan, lead, leader note, follow-ups, pipeline, won", async () => {
  const { runLeadFollowups, recommend } = await import("../netlify/lib/sales.mjs");
  const { table } = await import("../netlify/lib/hubdata.mjs");
  await call("POST", "/api/hub/me", { name: "Maya Rivera", birthdate: "1990-05-01" }, "maya@example.com");
  assert.ok((await call("GET", "/api/hub/bring")).data.audiences.company);
  assert.equal((await call("POST", "/api/hub/bring", { audience: "school" }, "maya@example.com")).status, 400, "needs the rest");

  // Plans follow size and type
  assert.equal(recommend({ audience: "school", size: "xs", interests: ["track"] }).plan.key, "starter");
  assert.equal(recommend({ audience: "school", size: "s", interests: ["track"] }).plan.key, "group");
  assert.equal(recommend({ audience: "company", size: "m", interests: ["program"] }).plan.key, "business");
  assert.ok(recommend({ audience: "company", size: "m", interests: ["program"] }).extras.some((x) => /Impact Partners/.test(x.title)));
  assert.equal(recommend({ audience: "company", size: "xl", interests: ["track"] }).can_start_free, false);

  // A member suggests it and adds their leader
  const r = await call("POST", "/api/hub/bring", { audience: "school", size: "s", interests: ["track", "event"], role: "member", timeline: "soon", organization: "Lincoln High NHS", leader_name: "Ms. Ortiz", leader_email: "ortiz@lincoln.edu" }, "maya@example.com");
  assert.equal(r.status, 200);
  assert.equal(r.data.recommendation.plan.key, "group");
  assert.equal(r.data.leader_invited, true);
  const box = getOutbox();
  assert.ok(box.some((m) => m.to === "maya@example.com" && /Lincoln High NHS/.test(m.subject)), "member gets their plan");
  assert.ok(box.some((m) => m.to === "dogood@thatsjustgood.com" && /New group lead/.test(m.subject)), "team is alerted");
  assert.ok(box.some((m) => m.to === "ortiz@lincoln.edu" && /Maya Rivera suggested/.test(m.subject)), "leader gets one note");

  // Asking again updates instead of duplicating, and the leader isn't emailed twice
  clearOutbox();
  await call("POST", "/api/hub/bring", { audience: "school", size: "m", interests: ["track"], role: "member", timeline: "now", organization: "lincoln high nhs", leader_email: "ortiz@lincoln.edu" }, "maya@example.com");
  let leads = (await call("GET", "/api/admin/leads", null, "admin")).data.leads.filter((l) => l.kind === "hub_group");
  assert.equal(leads.length, 2, "one for Maya, one for her leader");
  assert.ok(!getOutbox().some((m) => m.to === "ortiz@lincoln.edu"));

  // Follow-ups: day 3 and day 10 for Maya only, never for the introduced leader
  const L = await table("leads");
  const maya = leads.find((l) => l.email === "maya@example.com");
  const created = new Date(maya.created_at);
  clearOutbox();
  assert.equal((await runLeadFollowups(new Date(+created + 1 * 86400000), "http://x")).followups, 0);
  assert.equal((await runLeadFollowups(new Date(+created + 3.1 * 86400000), "http://x")).followups, 1);
  assert.equal((await runLeadFollowups(new Date(+created + 5 * 86400000), "http://x")).followups, 0);
  assert.equal((await runLeadFollowups(new Date(+created + 10.1 * 86400000), "http://x")).followups, 1);
  assert.equal((await runLeadFollowups(new Date(+created + 30 * 86400000), "http://x")).followups, 0, "two at most");
  assert.ok(getOutbox().every((m) => m.to === "maya@example.com"));
  assert.equal((await L.get(maya.id)).followups_sent, 2);

  // Pipeline stages, and a paid plan marks the creator's lead won
  assert.equal((await call("PATCH", `/api/admin/leads/${maya.id}`, { status: "meeting" }, "admin")).data.lead.status, "meeting");
  assert.equal((await call("PATCH", `/api/admin/leads/${maya.id}`, { status: "proposal" }, "admin")).data.lead.status, "proposal");
  const g = (await call("POST", "/api/hub/groups", { name: "Lincoln High NHS", kind: "chapter" }, "maya@example.com")).data.group;
  await call("PATCH", `/api/admin/hub/groups/${g.id}`, { plan: "group" }, "admin");
  assert.equal((await L.get(maya.id)).status, "won");
});

test("launch switch: config says whether the Hub is open", async () => {
  const c = (await call("GET", "/api/config")).data;
  assert.equal(c.hubOpen, true, "always open in local testing");
  assert.match(c.hubUrl, /\/hub$/);
});
