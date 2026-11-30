// My Impact Hub: accounts, groups, logged hours, supervisor confirmation, leader approval,
// badges, monthly reports and verified transcripts. Also website leads for the dashboard.
import { createHash } from "node:crypto";
import QRCode from "qrcode";
import { getStore, isConfigured } from "./store.mjs";
import { table } from "./hubdata.mjs";
import { personalBadges, groupBadges, isVerified, HUB_CAUSES, HUB_IDEAS, HUB_SKILLS, ENTRY_KINDS, entryAmount, commitmentDays } from "./badges.mjs";
import { layout, detailRows, sendEmail } from "./notify.mjs";
import { pointsFor, monthPoints, POINT_RULES, STATUS, LIFETIME, SELF_REPORTED_SHARE, challengeFor } from "./points.mjs";
import { createCheckoutSubscription, billingPortal, paymentsLive } from "./payments.mjs";
import { learnHome, storyFor, finishStory, saveReflection, moduleFor, gradeModule, groupTraining, learningBadges, MODULE_IDS } from "./learn.mjs";
import { json, fail, SITE, token, code, esc, isEmail } from "./util.mjs";

/* ---------------- Basics ---------------- */
export const HUB_URL = () => process.env.HUB_URL || (/localhost|127\.0\.0\.1/.test(SITE()) ? `${SITE()}/hub` : "https://hub.thatsjustgood.com");
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
const num = (v) => Math.round(Number(v) * 100) / 100;
const sum = (rows) => num(rows.reduce((s, e) => s + Number(e.hours), 0));
const today = () => new Date().toISOString().slice(0, 10);
const clean = (s, max = 200) => String(s ?? "").trim().slice(0, max);
const CAUSE_CODES = HUB_CAUSES.map((c) => c[0]);
const causeLabel = (c) => HUB_CAUSES.find((x) => x[0] === c)?.[1] || c;
/** Up to 3 photos per activity (older entries kept one photo in photo_url). */
export const photosOf = (e) => (Array.isArray(e.photo_urls) && e.photo_urls.length ? e.photo_urls : e.photo_url ? [e.photo_url] : []);
const MAX_PHOTOS = 3;

/* ---------------- Teens ---------------- */
/** Age in whole years from a YYYY-MM-DD birthdate. */
export function ageOf(birthdate, on = today()) {
  if (!birthdate) return null;
  const [y, m, d] = birthdate.split("-").map(Number), [ty, tm, td] = on.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}
/** Anyone under 18, or anyone who hasn't given a birthdate yet, gets the teen protections. */
export const isMinor = (p) => !p?.birthdate || ageOf(p.birthdate) < 18;
/** Teens show as first name and last initial to anyone outside their own account. */
export function publicName(p) {
  if (!p) return "A volunteer";
  if (!isMinor(p)) return p.name;
  const [first, ...rest] = p.name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest.at(-1)[0].toUpperCase()}.` : first;
}
/** Swap private photo paths for short-lived links anywhere in a response. */
export async function signAll(data) {
  const found = new Set();
  const walk = (v) => { if (typeof v === "string") { if (v.startsWith("private:")) found.add(v.slice(8)); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  walk(data);
  if (!found.size) return data;
  const urls = await (await getStore()).photos.signed([...found]);
  const swap = (v) => (typeof v === "string" ? (v.startsWith("private:") ? urls[v.slice(8)] || "" : v) : Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
  return swap(data);
}

export const GROUP_PLANS = {
  starter: { label: "Starter Group (free)", members: 25, leaders: 1, transcripts: false },
  group: { label: "Group, $19 a month", members: Infinity, leaders: 3, transcripts: true },
  group_plus: { label: "Group Plus, $49 a month", members: Infinity, leaders: 10, transcripts: true },
  network: { label: "Network, $99 a month", members: Infinity, leaders: 10, transcripts: true },
  team: { label: "Company Team, $99 a month", members: 50, leaders: 2, transcripts: true },
  business: { label: "Company Business, $299 a month", members: 250, leaders: 5, transcripts: true },
  business_plus: { label: "Company Business Plus, $599 a month", members: 1000, leaders: 10, transcripts: true },
  enterprise: { label: "Enterprise", members: Infinity, leaders: 50, transcripts: true },
};
const planOf = (g) => GROUP_PLANS[g.plan] || GROUP_PLANS.starter;

/* ---------------- Sign-in ---------------- */
const devId = (email) => {
  const h = createHash("sha256").update(email.toLowerCase()).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/** Who is calling: { user: { id, email }, profile } or throws 401. */
export async function requireMember(req, { needProfile = true } = {}) {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) throw err("Please sign in.", 401);
  let user;
  if (!isConfigured()) {
    const m = jwt.match(/^dev-member:(.+@.+)$/);
    if (!m) throw err("Please sign in.", 401);
    user = { id: devId(m[1]), email: m[1].toLowerCase() };
  } else {
    const store = await getStore();
    const { data, error } = await store.client.auth.getUser(jwt);
    if (error || !data?.user) throw err("Your sign-in expired. Please sign in again.", 401);
    user = { id: data.user.id, email: (data.user.email || "").toLowerCase() };
  }
  const profile = await (await table("hub_profiles")).get(user.id);
  if (needProfile && !profile) throw err("Finish setting up your profile first.", 409);
  return { user, profile };
}

export async function saveProfile(user, f) {
  const P = await table("hub_profiles");
  const name = clean(f.name, 120);
  if (!name) throw err("Add your name.");
  const existing = await P.get(user.id);
  const grad = f.grad_year ? Number(f.grad_year) : null;
  if (grad && (grad < 1950 || grad > 2045)) throw err("Check your graduation year.");
  const patch = { name, grad_year: grad };
  // Birthdate is set once (so a teen can't change it later) and decides the teen protections.
  const birthdate = existing?.birthdate || String(f.birthdate || "");
  if (!existing?.birthdate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) throw err("Add your birthday.");
    const age = ageOf(birthdate);
    if (age == null || age > 110 || birthdate > today()) throw err("Check your birthday.");
    if (age < 13) throw err("My Impact Hub is for ages 13 and up for now. A parent account for younger volunteers is coming soon.");
    patch.birthdate = birthdate; patch.age_ok = true;
  }
  const minor = ageOf(birthdate) < 18;
  if (minor) {
    const parentEmail = clean(f.parent_email ?? existing?.parent_email, 160).toLowerCase();
    if (!isEmail(parentEmail)) throw err("Add a parent or guardian's email. We'll send them a link to see your record.");
    if (parentEmail === user.email.toLowerCase()) throw err("Use your parent or guardian's email, not your own.");
    if (parentEmail !== existing?.parent_email) Object.assign(patch, { parent_email: parentEmail, parent_token: token(), parent_status: "pending" });
  }
  let profile;
  if (existing) profile = await P.update(user.id, patch);
  else {
    profile = await P.insert({ id: user.id, email: user.email, plan: "free", ...patch });
    // Work and school emails join their organization's group automatically
    const domain = user.email.split("@")[1];
    for (const g of await (await table("hub_groups")).list({ eq: { email_domain: domain } })) {
      try { await joinGroup(profile, g); } catch { /* group full: they can still join with a code later */ }
    }
  }
  if (patch.parent_token) await parentEmail(profile);
  return profile;
}

/* ---------------- Parents ---------------- */
function parentEmail(profile) {
  const first = profile.name.split(" ")[0];
  return sendEmail({
    to: profile.parent_email, subject: `${first} joined My Impact Hub`,
    html: layout({
      preheader: `See ${first}'s volunteer record and approve their account.`,
      heading: `${esc(first)} is tracking their volunteering`,
      body: `<p>${esc(profile.name)} made a My Impact Hub account and listed you as their parent or guardian. My Impact Hub by That's Just Good is a free place to log volunteer hours and get them confirmed for school, scholarships and college applications.</p>
      <p>Your link lets you see everything ${esc(first)} logs, any time. No account needed. Please take a look and approve their account.</p>
      <p>Teen accounts are private by default: no public profile, first name and last initial only on group leaderboards, and photos visible only to ${esc(first)}, you and their group leaders. We never sell data or show ads.</p>`,
      cta: "See their record", ctaUrl: `${HUB_URL()}/parent/${profile.parent_token}`,
      footerNote: "If you don't know this person, you can ignore this email.",
    }),
  });
}
export async function resendParent(profile) {
  if (!profile.parent_email) throw err("There's no parent email on your account.");
  await parentEmail(profile);
}
async function byParentToken(tok) {
  const p = await (await table("hub_profiles")).one({ parent_token: String(tok || "") });
  if (!p) throw err("This link isn't valid anymore. Ask your teen to send a new one from their account.", 404);
  return p;
}
export async function parentView(tok) {
  const p = await byParentToken(tok);
  const entries = (await (await table("hub_entries")).list({ eq: { profile_id: p.id }, order: "date", desc: true })).filter((e) => e.status !== "declined");
  const projects = await (await table("hub_projects")).list({ eq: { profile_id: p.id } });
  const groups = [];
  for (const m of await (await table("hub_members")).list({ eq: { profile_id: p.id, status: "active" } })) { const g = await (await table("hub_groups")).get(m.group_id); if (g) groups.push(g.name); }
  return {
    name: p.name, status: p.parent_status, pro: (await proAccess(p)).ok, can_upgrade: !(await proAccess(p)).ok,
    totals: totalsFor(entries), points: pointsFor(entries, projects).lifetime.points, points_status: pointsFor(entries, projects).status.name, groups,
    entries: entries.slice(0, 50).map(shape),
  };
}
export async function parentDecide(tok, action) {
  const p = await byParentToken(tok);
  if (!["approve", "revoke"].includes(action)) throw err("Choose approve or remove approval.");
  return (await table("hub_profiles")).update(p.id, { parent_status: action === "approve" ? "approved" : "revoked", parent_decided_at: new Date().toISOString() });
}

/* ---------------- Groups ---------------- */
async function membership(groupId, profileId) {
  return (await table("hub_members")).one({ group_id: groupId, profile_id: profileId });
}
async function activeMembers(groupId) {
  return (await table("hub_members")).list({ eq: { group_id: groupId, status: "active" } });
}
export async function requireGroup(groupId, profile, { leader = false } = {}) {
  const g = await (await table("hub_groups")).get(groupId);
  if (!g) throw err("We couldn't find that group.", 404);
  const m = await membership(g.id, profile.id);
  if (!m || m.status !== "active") throw err("You're not a member of this group.", 403);
  if (leader && m.role !== "leader") throw err("Only group leaders can do that.", 403);
  return { group: g, member: m };
}

export async function createGroup(profile, f) {
  const G = await table("hub_groups");
  const name = clean(f.name, 120);
  if (!name) throw err("Give your group a name.");
  const kind = ["club", "chapter", "school", "company", "nonprofit", "faith", "team", "other"].includes(f.kind) ? f.kind : "club";
  let g;
  for (let i = 0; i < 5 && !g; i++) {
    try { g = await G.insert({ name, kind, join_code: code(6), plan: "starter", goal_hours: f.goal_hours ? num(f.goal_hours) : null, goal_label: clean(f.goal_label, 80) || null, goal_ends: f.goal_ends || null, per_member_hours: f.per_member_hours ? num(f.per_member_hours) : null, created_by: profile.id }); }
    catch (e) { if (e.code !== "23505") throw e; }
  }
  await (await table("hub_members")).insert({ group_id: g.id, profile_id: profile.id, role: "leader", status: "active" });
  return g;
}

export async function joinGroup(profile, g) {
  const M = await table("hub_members");
  const existing = await membership(g.id, profile.id);
  if (existing?.status === "active") return existing;
  const count = (await activeMembers(g.id)).length;
  if (count >= planOf(g).members) throw err(`${g.name} is full on its current plan. Ask a group leader to upgrade.`);
  if (existing) return M.update(existing.id, { status: "active", role: "member" });
  return M.insert({ group_id: g.id, profile_id: profile.id, role: "member", status: "active" });
}

export async function updateGroup(group, f) {
  const patch = {};
  if ("name" in f) { const n = clean(f.name, 120); if (!n) throw err("Give your group a name."); patch.name = n; }
  for (const k of ["goal_hours", "per_member_hours"]) if (k in f) patch[k] = f[k] === "" || f[k] == null ? null : num(f[k]);
  if ("goal_label" in f) patch.goal_label = clean(f.goal_label, 80) || null;
  if ("goal_ends" in f) patch.goal_ends = f.goal_ends || null;
  if ("required_training" in f) patch.required_training = (Array.isArray(f.required_training) ? f.required_training : []).filter((x) => MODULE_IDS.includes(x));
  if ("kind" in f) patch.kind = f.kind;
  if ("email_domain" in f) {
    const d = clean(f.email_domain, 120).toLowerCase().replace(/^@/, "");
    if (d && ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "aol.com"].includes(d)) throw err("Use your school or company's own email domain, not a personal email service.");
    patch.email_domain = d || null;
  }
  return (await table("hub_groups")).update(group.id, patch);
}

export async function setMember(group, memberId, f, actingProfileId) {
  const M = await table("hub_members");
  const m = await M.get(memberId);
  if (!m || m.group_id !== group.id) throw err("Member not found.", 404);
  const patch = {};
  if (f.role) {
    if (!["leader", "member"].includes(f.role)) throw err("Choose a role.");
    if (f.role === "leader") {
      const leaders = (await activeMembers(group.id)).filter((x) => x.role === "leader").length;
      if (leaders >= planOf(group).leaders) throw err(`Your plan includes ${planOf(group).leaders} leader${planOf(group).leaders > 1 ? "s" : ""}. Upgrade to add more.`);
    }
    if (f.role === "member" && m.profile_id === actingProfileId) throw err("You can't remove your own leader role. Make someone else a leader first.");
    patch.role = f.role;
  }
  if (f.status === "removed") {
    if (m.profile_id === actingProfileId) throw err("Use Leave group to remove yourself.");
    patch.status = "removed";
  }
  return M.update(m.id, patch);
}

/* ---------------- Hours ---------------- */
export async function createEntry(profile, f) {
  const kind = ENTRY_KINDS[f.kind] ? f.kind : "hours";
  const activity = clean(f.activity, 140);
  if (!activity) throw err("Say what you did.");
  const date = String(f.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw err(kind === "ongoing" ? "Pick the date it started." : "Pick the date.");
  if (date > today()) throw err("You can't log something for a future date.");
  let endDate = null;
  if (kind === "ongoing" && f.end_date) {
    endDate = String(f.end_date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw err("Check the end date.");
    if (endDate < date) throw err("The end date can't be before the start date.");
    if (endDate > today()) throw err("Leave the end date blank if it's still going.");
  }
  const hours = f.hours === "" || f.hours == null ? 0 : num(f.hours);
  if (kind === "hours" && !(hours >= 0.25 && hours <= 24)) throw err("Hours must be between 0.25 and 24.");
  if (kind === "act" && !(hours >= 0 && hours <= 24)) throw err("Hours must be 24 or less for one day.");
  if (kind === "ongoing" && !(hours >= 0 && hours <= 2000)) throw err("Check the total hours.");
  let quantity = null;
  if (f.quantity !== "" && f.quantity != null) {
    quantity = Math.round(Number(f.quantity));
    if (!(quantity >= 1 && quantity <= 100000)) throw err("Check the number in How many.");
  }
  if (!f.honor) throw err("Check the box to confirm this is true and accurate.");
  let groupId = f.group_id || null;
  if (groupId) await requireGroup(groupId, profile);
  let projectId = f.project_id || null, project = null;
  if (projectId) {
    project = await (await table("hub_projects")).get(projectId);
    if (!project || project.profile_id !== profile.id) throw err("Project not found.", 404);
  }
  let org = null;
  if (f.org_id) org = await (await table("hub_orgs")).get(f.org_id);
  let supEmail = clean(f.supervisor_email, 160).toLowerCase();
  let supName = clean(f.supervisor_name, 120) || null;
  if (!supEmail && org?.contact_email && !f.no_contact) { supEmail = org.contact_email; supName = org.contact_name || `${org.name} volunteer contact`; }
  if (supEmail && !isEmail(supEmail)) throw err("Check the email address for the person who can confirm it.");
  if (supEmail && (supEmail === profile.email.toLowerCase() || supEmail === profile.parent_email)) throw err("The person who confirms it has to be someone at the organization, not you or your parent.");
  if (!supEmail && !f.no_contact) throw err("Add who can confirm it, or check \"No one to ask right now.\"");
  const cause = CAUSE_CODES.includes(f.cause) ? f.cause : project?.cause || null;
  const E = await table("hub_entries");
  const e = await E.insert({
    profile_id: profile.id, group_id: groupId, project_id: projectId, org_id: org?.id || null, kind, activity, org_name: org?.name || clean(f.org_name, 140) || project?.org_name || null, cause, date, end_date: endDate, hours,
    quantity, unit: quantity ? clean(f.unit, 40) || null : null, photo_urls: [],
    reflection: clean(f.reflection, 2000) || null, supervisor_name: supName, supervisor_email: supEmail || null, reminders_sent: 0,
    verify_token: supEmail ? token() : null, status: supEmail ? "awaiting_supervisor" : "unverified", honor: true, approval: null,
  });
  if (supEmail) await supervisorEmail(e, profile);
  return e;
}

/** Finish an ongoing commitment (the only change allowed after logging). */
export async function finishEntry(profile, id, endDate) {
  const E = await table("hub_entries");
  const e = await E.get(id);
  if (!e || e.profile_id !== profile.id) throw err("Entry not found.", 404);
  if (e.kind !== "ongoing") throw err("Only ongoing commitments have an end date.");
  const d = String(endDate || today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < e.date || d > today()) throw err("Pick an end date between the start date and today.");
  return E.update(id, { end_date: d });
}

export async function addPhoto(profile, id, { content_type, data_base64 } = {}) {
  const E = await table("hub_entries");
  const e = await E.get(id);
  if (!e || e.profile_id !== profile.id) throw err("Entry not found.", 404);
  const photos = photosOf(e);
  if (photos.length >= MAX_PHOTOS) throw err(`You can add up to ${MAX_PHOTOS} photos to each activity.`);
  if (!/^image\/(jpeg|png|webp)$/.test(content_type || "")) throw err("Upload a JPG, PNG or WebP photo.");
  const bytes = Buffer.from(String(data_base64 || ""), "base64");
  if (!bytes.length) throw err("That photo didn't come through. Try again.");
  if (bytes.length > 4.5 * 1024 * 1024) throw err("That photo is too large. Try one under 4 MB.");
  const url = await (await getStore()).photos.uploadPrivate(`${profile.id}/${e.id}-${Date.now()}.${content_type.split("/")[1].replace("jpeg", "jpg")}`, bytes, content_type);
  return E.update(e.id, { photo_urls: [...photos, url], photo_url: null });
}

export async function removePhoto(profile, id, index) {
  const E = await table("hub_entries");
  const e = await E.get(id);
  if (!e || e.profile_id !== profile.id) throw err("Entry not found.", 404);
  const photos = photosOf(e);
  const i = Number(index);
  if (!(i >= 0 && i < photos.length)) throw err("Photo not found.", 404);
  if (photos[i].startsWith("private:")) await (await getStore()).photos.removePrivate([photos[i].slice(8)]);
  return E.update(e.id, { photo_urls: photos.filter((_, n) => n !== i), photo_url: null });
}

const longDate = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
function supervisorEmail(e, profile, { reminder = 0, waiting = 1 } = {}) {
  const url = `${HUB_URL()}/confirm/${e.verify_token}`;
  const who = publicName(profile);
  const more = waiting > 1 ? `<p>You have ${waiting} volunteer activities waiting. The link shows all of them, and you can confirm them together.</p>` : "";
  return sendEmail({
    to: e.supervisor_email, toName: e.supervisor_name || undefined,
    subject: `${reminder ? "Reminder: " : ""}Can you confirm ${who}'s volunteer ${e.kind === "hours" ? "hours" : "activity"}?`,
    html: layout({
      preheader: `${who} logged ${entryAmount(e).toLowerCase()}. It takes one click to confirm.`,
      heading: `${reminder ? "A quick reminder: please" : "Please"} confirm ${esc(who.split(" ")[0])}'s ${e.kind === "hours" ? "hours" : "volunteer activity"}`,
      body: `<p>${esc(who)} logged volunteer ${e.kind === "hours" ? "hours" : "activity"} on My Impact Hub and listed you as the person who can confirm it.</p>${more}
      ${detailRows([["Activity", esc(e.activity)], ["Organization", esc(e.org_name)], [e.kind === "ongoing" ? "Started" : "Date", esc(longDate(e.date))], ...(e.end_date ? [["Ended", esc(longDate(e.end_date))]] : []), ["Amount", esc(entryAmount(e))]])}
      <p>No account needed. Just tap the button and choose confirm or decline.</p>`,
      cta: "Review and confirm", ctaUrl: url,
      footerNote: "If you don't know this person or this activity, you can decline or ignore this email.",
    }),
  });
}

export async function resendSupervisor(profile, id) {
  const e = await (await table("hub_entries")).get(id);
  if (!e || e.profile_id !== profile.id) throw err("Entry not found.", 404);
  if (e.status !== "awaiting_supervisor" && !(e.status === "unverified" && e.verify_token)) throw err("This isn't waiting on anyone to confirm it.");
  if (e.status === "unverified") await (await table("hub_entries")).update(e.id, { status: "awaiting_supervisor", expired_at: null, reminders_sent: 0, requested_at: new Date().toISOString() });
  await supervisorEmail(e, profile);
  return e;
}

export async function deleteEntry(profile, id) {
  const E = await table("hub_entries");
  const e = await E.get(id);
  if (!e || e.profile_id !== profile.id) throw err("Entry not found.", 404);
  if (e.approval === "approved") throw err("Approved hours can't be deleted. Ask your group leader if something's wrong.");
  await E.remove(id);
}

const confirmable = (e) => e.verify_token && (e.status === "awaiting_supervisor" || e.status === "unverified");
const forSupervisor = (e, p) => ({ id: e.id, name: publicName(p), kind: e.kind || "hours", activity: e.activity, org_name: e.org_name, date: e.date, end_date: e.end_date, hours: e.hours, quantity: e.quantity, unit: e.unit, amount: entryAmount(e), reflection: e.reflection, status: e.status });
async function othersFor(e) {
  const E = await table("hub_entries");
  const rows = (await E.list({ eq: { supervisor_email: e.supervisor_email }, order: "date", desc: true })).filter((x) => x.id !== e.id && confirmable(x));
  const people = await profilesById(rows.map((x) => x.profile_id));
  return rows.slice(0, 100).map((x) => forSupervisor(x, people[x.profile_id]));
}
export async function supervisorView(tok) {
  const e = await (await table("hub_entries")).one({ verify_token: tok });
  if (!e) throw err("This link isn't valid anymore.", 404);
  const p = await (await table("hub_profiles")).get(e.profile_id);
  return { entry: forSupervisor(e, p), name: publicName(p), others: e.supervisor_email ? await othersFor(e) : [] };
}

/** Save the organization to the directory once someone there confirms an activity. */
async function rememberOrg(e) {
  if (!e.org_name) return null;
  const O = await table("hub_orgs");
  const key = e.org_name.trim().toLowerCase().replace(/\s+/g, " ");
  let org = e.org_id ? await O.get(e.org_id) : await O.one({ name_key: key });
  if (!org) org = await O.insert({ name: e.org_name.trim(), name_key: key, contact_name: e.supervisor_name, contact_email: e.supervisor_email, verified_at: new Date().toISOString(), confirmations: 1 });
  else org = await O.update(org.id, { confirmations: (org.confirmations || 0) + 1, ...(org.contact_email ? {} : { contact_email: e.supervisor_email, contact_name: e.supervisor_name, verified_at: new Date().toISOString() }) });
  return org;
}

export async function supervisorDecide(tok, decision, { all = false } = {}) {
  const E = await table("hub_entries");
  const e = await E.one({ verify_token: tok });
  if (!e) throw err("This link isn't valid anymore.", 404);
  if (!["confirm", "decline"].includes(decision)) throw err("Choose confirm or decline.");
  const targets = [e, ...(all && e.supervisor_email ? (await E.list({ eq: { supervisor_email: e.supervisor_email } })).filter((x) => x.id !== e.id && confirmable(x)) : [])];
  let changed = 0;
  for (const x of targets) {
    if (x.status === "verified" || x.status === "declined") continue;
    const patch = decision === "confirm" ? { status: "verified", verified_at: new Date().toISOString(), expired_at: null } : { status: "declined" };
    if (decision === "confirm") { const org = await rememberOrg(x); if (org) patch.org_id = org.id; }
    await E.update(x.id, patch);
    changed++;
  }
  if (!changed) return { status: e.status, already: true, count: 0 };
  return { status: decision === "confirm" ? "verified" : "declined", count: changed };
}

/** Daily: remind contacts on day 3 and day 7, then mark it self-reported after 14 days with no reply. */
export async function runHubReminders(now = new Date()) {
  const E = await table("hub_entries"), P = await table("hub_profiles");
  const waiting = await E.list({ eq: { status: "awaiting_supervisor" } });
  const days = (e) => (now - new Date(e.requested_at || e.created_at)) / 86400000;
  let expired = 0, reminded = 0;
  const due = {};
  for (const e of waiting) {
    const d = days(e), sent = e.reminders_sent || 0;
    if (d >= 14) { await E.update(e.id, { status: "unverified", expired_at: now.toISOString() }); expired++; continue; }
    if ((d >= 3 && sent === 0) || (d >= 7 && sent === 1)) (due[e.supervisor_email] ||= []).push(e);
  }
  for (const list of Object.values(due)) {
    const newest = list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    const waitingCount = waiting.filter((x) => x.supervisor_email === newest.supervisor_email).length;
    await supervisorEmail(newest, await P.get(newest.profile_id), { reminder: 1, waiting: waitingCount });
    for (const e of list) await E.update(e.id, { reminders_sent: (e.reminders_sent || 0) + 1 });
    reminded++;
  }
  return { reminded, expired };
}

/** Organizations in the directory, for the log form. Contact emails are never shown to volunteers. */
export async function searchOrgs(q) {
  const term = clean(q, 80).toLowerCase();
  if (term.length < 2) return [];
  const all = await (await table("hub_orgs")).list({ order: "confirmations", desc: true, limit: 2000 });
  return all.filter((o) => o.name_key.includes(term)).sort((a, b) => (b.name_key.startsWith(term) - a.name_key.startsWith(term)) || (b.confirmations || 0) - (a.confirmations || 0)).slice(0, 8)
    .map((o) => ({ id: o.id, name: o.name, has_contact: Boolean(o.contact_email), confirmations: o.confirmations || 0 }));
}

/** Confirmed, backed by a photo, waiting on a reply, or self-reported. */
export function evidenceOf(e) {
  if (isVerified(e)) return "confirmed";
  if (e.status === "awaiting_supervisor") return "waiting";
  return photosOf(e).length ? "proof" : "self";
}
export function totalsFor(entries) {
  const live = entries.filter((e) => e.status !== "declined");
  const by = (k) => sum(live.filter((e) => evidenceOf(e) === k));
  return {
    verified: by("confirmed"), proof: by("proof"), pending: by("waiting"), self: by("self"),
    all: sum(live), entries: entries.length,
    acts: live.filter((e) => e.kind === "act" || e.kind === "ongoing").length,
  };
}

/** An entry as the app sees it: photos as a list and its amount in words. */
export const shape = (e) => ({ ...e, kind: e.kind || "hours", photos: photosOf(e), amount: entryAmount(e), evidence: evidenceOf(e) });

/* ---------------- Skills-based projects ---------------- */
const validUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
async function ownProject(profile, id) {
  const p = await (await table("hub_projects")).get(id);
  if (!p || p.profile_id !== profile.id) throw err("Project not found.", 404);
  return p;
}
function projectFields(f, existing = {}) {
  const title = clean(f.title ?? existing.title, 140);
  if (!title) throw err("Give your project a name.");
  const skill = clean(f.skill ?? existing.skill, 60);
  if (!HUB_SKILLS.includes(skill)) throw err("Choose the main skill you're using.");
  const start = String(f.start_date ?? existing.start_date ?? today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw err("Check the start date.");
  return {
    title, skill, start_date: start,
    org_name: clean(f.org_name ?? existing.org_name, 140) || null,
    cause: CAUSE_CODES.includes(f.cause ?? existing.cause) ? (f.cause ?? existing.cause) : null,
    description: clean(f.description ?? existing.description, 2000) || null,
  };
}
export async function createProject(profile, f) {
  let groupId = f.group_id || null;
  if (groupId) await requireGroup(groupId, profile);
  return (await table("hub_projects")).insert({ profile_id: profile.id, group_id: groupId, status: "active", ...projectFields(f) });
}
async function withTotals(p) {
  const entries = (await (await table("hub_entries")).list({ eq: { project_id: p.id }, order: "date", desc: true })).filter((e) => e.status !== "declined");
  return { ...p, verified_hours: sum(entries.filter(isVerified)), total_hours: sum(entries), sessions: entries.length, entries: entries.map(shape) };
}
export async function listProjects(profile) {
  const all = await (await table("hub_projects")).list({ eq: { profile_id: profile.id }, order: "start_date", desc: true });
  const out = [];
  for (const p of all) { const { entries, ...rest } = await withTotals(p); out.push(rest); }
  return out;
}
export async function projectView(profile, id) { return withTotals(await ownProject(profile, id)); }
export async function updateProject(profile, id, f) {
  const p = await ownProject(profile, id);
  const patch = projectFields(f, p);
  if (f.status === "completed") {
    const outcome = clean(f.outcome ?? p.outcome, 2000);
    if (!outcome) throw err("Say what you delivered so it shows on your record.");
    const link = f.outcome_url ? validUrl(String(f.outcome_url).trim()) : null;
    if (f.outcome_url && !link) throw err("Check the link. It should start with https://");
    Object.assign(patch, { status: "completed", outcome, outcome_url: link, completed_on: String(f.completed_on || today()).slice(0, 10) });
  } else if (f.status === "active") Object.assign(patch, { status: "active", completed_on: null });
  return (await table("hub_projects")).update(id, patch);
}
export async function deleteProject(profile, id) {
  await ownProject(profile, id);
  const E = await table("hub_entries");
  if ((await E.list({ eq: { project_id: id } })).length) throw err("This project has hours logged to it. Delete those first, or keep the project.");
  await (await table("hub_projects")).remove(id);
}

/* ---------------- Memory book and Impact Unwrapped ---------------- */
export async function memories(profile, year) {
  const entries = (await (await table("hub_entries")).list({ eq: { profile_id: profile.id }, order: "date", desc: true })).filter((e) => e.status !== "declined" && photosOf(e).length);
  const years = [...new Set(entries.map((e) => e.date.slice(0, 4)))];
  const y = years.includes(String(year)) ? String(year) : years[0] || String(new Date().getUTCFullYear());
  const months = {};
  for (const e of entries.filter((x) => x.date.startsWith(y))) (months[e.date.slice(0, 7)] ||= []).push({ id: e.id, activity: e.activity, org_name: e.org_name, date: e.date, cause: e.cause, amount: entryAmount(e), reflection: e.reflection, photos: photosOf(e) });
  return { year: y, years, months: Object.entries(months).map(([month, items]) => ({ month, items })) };
}

const PERSONAS = {
  hunger: "The Hunger Hero", education: "The Teacher at Heart", environment: "The Earth Keeper", animals: "The Pet Protector",
  health: "The Healer", seniors: "The Good Neighbor", kids: "The Champion for Kids", housing: "The Home Builder",
  relief: "The First Responder", arts: "The Creative Spirit", other: "The Everyday Hero",
};
export async function unwrapped(profile, year) {
  const y = Number(year) || new Date().getUTCFullYear();
  const now = new Date(), thisYear = now.getUTCFullYear();
  if (y > thisYear || y < 2000) throw err("Pick a year that has already started.");
  const start = `${y}-01-01`, end = `${y}-12-31`, until = y === thisYear ? today() : end;
  const all = (await (await table("hub_entries")).list({ eq: { profile_id: profile.id }, order: "date" })).filter((e) => e.status !== "declined");
  const projects = await (await table("hub_projects")).list({ eq: { profile_id: profile.id } });
  const dated = all.filter((e) => e.date.startsWith(String(y)));
  const ongoing = all.filter((e) => e.kind === "ongoing" && e.date <= end && (!e.end_date || e.end_date >= start));
  const commitmentDaysInYear = ongoing.reduce((n, e) => {
    const from = e.date > start ? e.date : start, to = e.end_date && e.end_date < until ? e.end_date : until;
    return n + Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
  }, 0);
  const causes = {}, months = {};
  for (const e of dated) {
    if (e.cause) causes[e.cause] = (causes[e.cause] || 0) + 1;
    const m = e.date.slice(0, 7); months[m] ||= { activities: 0, hours: 0 }; months[m].activities++; months[m].hours += Number(e.hours);
  }
  const causeList = Object.entries(causes).sort((a, b) => b[1] - a[1]);
  const top = causeList[0]?.[0] || null;
  const busiest = Object.entries(months).sort((a, b) => b[1].activities - a[1].activities || b[1].hours - a[1].hours)[0];
  const before = (d) => (e) => e.date < d;
  const doneBy = (d) => projects.filter((p) => p.status === "completed" && p.completed_on && p.completed_on < d);
  const had = new Set(personalBadges(all.filter(before(start)), doneBy(start)).badges.filter((b) => b.earned).map((b) => b.code));
  const newBadges = personalBadges(all.filter(before(`${y + 1}-01-01`)), doneBy(`${y + 1}-01-01`)).badges.filter((b) => b.earned && !had.has(b.code));
  const photos = [];
  for (const e of [...dated].reverse()) for (const url of photosOf(e)) if (photos.length < 12) photos.push({ url, activity: e.activity, date: e.date });
  const completed = projects.filter((p) => p.status === "completed" && String(p.completed_on || "").startsWith(String(y)));
  return {
    year: y, name: profile.name.split(" ")[0],
    preview: y === thisYear && now.getUTCMonth() < 11, opens_on: `${y}-12-01`,
    hours: sum(dated), verified_hours: sum(dated.filter(isVerified)),
    activities: dated.length, acts: dated.filter((e) => e.kind === "act").length,
    commitments: ongoing.length, commitment_days: commitmentDaysInYear,
    organizations: new Set(dated.map((e) => e.org_name).filter(Boolean)).size,
    months_active: Object.keys(months).length,
    busiest_month: busiest ? { month: busiest[0], activities: busiest[1].activities, hours: num(busiest[1].hours) } : null,
    top_cause: top ? { code: top, label: causeLabel(top), share: Math.round((causeList[0][1] / dated.filter((e) => e.cause).length) * 100) } : null,
    causes: causeList.map(([c, n]) => ({ label: causeLabel(c), activities: n })),
    persona: PERSONAS[top] || "The Everyday Hero",
    first: dated[0] ? { activity: dated[0].activity, date: dated[0].date } : null,
    projects_completed: completed.map((p) => ({ title: p.title, skill: p.skill, org_name: p.org_name })),
    skills: [...new Set([...completed, ...projects.filter((p) => dated.some((e) => e.project_id === p.id))].map((p) => p.skill))],
    badges: newBadges.map(({ code: c, label, name, tier }) => ({ code: c, label, name, tier })),
    points: (() => { const h = pointsFor(all, projects, { today: y === thisYear ? today() : `${y}-12-31` }); return { year: h.year.points, status: h.year.earned, lifetime: h.lifetime.points }; })(),
    photos,
  };
}

/* ---------------- Approvals ---------------- */
export async function review(group, leaderProfile, ids, action, note) {
  if (!["approve", "return"].includes(action)) throw err("Choose approve or send back.");
  const E = await table("hub_entries");
  const done = [];
  for (const id of ids || []) {
    const e = await E.get(id);
    if (!e || e.group_id !== group.id) continue;
    if (e.profile_id === leaderProfile.id && action === "approve") {
      const others = (await activeMembers(group.id)).filter((m) => m.role === "leader" && m.profile_id !== leaderProfile.id);
      if (others.length) continue; // another leader should approve your own hours
    }
    done.push(await E.update(id, action === "approve"
      ? { approval: "approved", approved_at: new Date().toISOString(), approved_by: leaderProfile.id, return_note: null }
      : { approval: "returned", return_note: clean(note, 500) || null }));
  }
  return done;
}

/* ---------------- Views ---------------- */
async function profilesById(ids) {
  const P = await table("hub_profiles");
  const out = {};
  for (const id of [...new Set(ids)]) out[id] = await P.get(id);
  return out;
}

export const PRO = { monthly: 500, yearly: 4800 };
/** Pro comes from your own plan, or free with any paid group or company plan. */
export async function proAccess(profile) {
  if (["pro", "verified"].includes(profile.plan) && (!profile.plan_until || profile.plan_until >= today())) return { ok: true, via: "Pro", own: true };
  const M = await table("hub_members"), G = await table("hub_groups");
  for (const m of await M.list({ eq: { profile_id: profile.id, status: "active" } })) {
    const g = await G.get(m.group_id);
    if (g && planOf(g).transcripts) return { ok: true, via: g.name, own: false };
  }
  return { ok: false };
}
export const transcriptAccess = proAccess;

/** Start Pro checkout. Teens can't buy it themselves; we email their parent a link instead. */
export async function proCheckout(profile, interval, { byParent = false } = {}) {
  if (!["month", "year"].includes(interval)) throw err("Choose monthly or yearly.");
  if ((await proAccess(profile)).ok) throw err("You already have Pro.");
  if (isMinor(profile) && !byParent) {
    if (!profile.parent_email) throw err("Add a parent's email first.");
    const first = profile.name.split(" ")[0];
    await sendEmail({
      to: profile.parent_email, subject: `${first} asked for My Impact Hub Pro`,
      html: layout({
        preheader: "Verified transcripts and college-ready records for $5 a month.",
        heading: `${esc(first)} would like My Impact Hub Pro`,
        body: `<p>Pro gives ${esc(first)} verified transcripts with a check code, awards tracking and a service resume for college and scholarship applications. It's $5 a month or $48 a year, and you can cancel any time.</p>`,
        cta: "See their record and upgrade", ctaUrl: `${HUB_URL()}/parent/${profile.parent_token}`,
      }),
    });
    return { asked_parent: true };
  }
  return createCheckoutSubscription({
    email: byParent ? profile.parent_email : profile.email,
    amountCents: interval === "year" ? PRO.yearly : PRO.monthly, interval,
    name: `My Impact Hub Pro for ${profile.name}`,
    metadata: { kind: "hub_pro", profile_id: profile.id, interval },
    successPath: `${HUB_URL()}${byParent ? `/parent/${profile.parent_token}` : "/pro"}`, cancelPath: `${HUB_URL()}${byParent ? `/parent/${profile.parent_token}` : "/pro"}`,
  });
}
export async function activatePro(meta, { customer, subscription } = {}) {
  if (!meta?.profile_id) return;
  const P = await table("hub_profiles");
  if (await P.get(meta.profile_id)) await P.update(meta.profile_id, { plan: "pro", plan_until: null, stripe_customer_id: customer || null, stripe_subscription_id: subscription || null });
}
export async function endPro(subscriptionId) {
  const P = await table("hub_profiles");
  const p = await P.one({ stripe_subscription_id: subscriptionId });
  if (p) await P.update(p.id, { plan: "free", stripe_subscription_id: null });
}

/** A service resume for applications: activity grouped by organization, confirmed only. */
export async function serviceResume(profile) {
  if (!(await proAccess(profile)).ok) throw err("The service resume comes with Pro.", 402);
  const entries = (await (await table("hub_entries")).list({ eq: { profile_id: profile.id }, order: "date" })).filter(isVerified);
  const projects = (await (await table("hub_projects")).list({ eq: { profile_id: profile.id, status: "completed" } }));
  const orgs = {};
  for (const e of entries) {
    const k = e.org_name || "Independent service";
    const o = (orgs[k] ||= { org_name: k, first: e.date, last: e.end_date || e.date, hours: 0, activities: [], causes: new Set() });
    o.hours = num(o.hours + Number(e.hours)); o.last = (e.end_date || e.date) > o.last ? e.end_date || e.date : o.last;
    if (!o.activities.includes(e.activity)) o.activities.push(e.activity);
    if (e.cause) o.causes.add(causeLabel(e.cause));
  }
  return {
    name: profile.name, grad_year: profile.grad_year, total: sum(entries), acts: entries.filter((e) => e.kind !== "hours" && e.kind).length,
    organizations: Object.values(orgs).map((o) => ({ ...o, causes: [...o.causes], activities: o.activities.slice(0, 6) })).sort((a, b) => b.hours - a.hours),
    projects: projects.map((p) => ({ title: p.title, skill: p.skill, org_name: p.org_name, outcome: p.outcome, completed_on: p.completed_on })),
    badges: personalBadges(entries, projects).badges.filter((b) => b.earned).map((b) => b.name),
  };
}

export async function home(profile) {
  const E = await table("hub_entries"), M = await table("hub_members"), G = await table("hub_groups");
  const entries = await E.list({ eq: { profile_id: profile.id }, order: "date", desc: true });
  const projects = await (await table("hub_projects")).list({ eq: { profile_id: profile.id }, order: "start_date", desc: true });
  const b0 = personalBadges(entries, projects);
  const learnBadges = learningBadges(await (await table("hub_learning")).list({ eq: { profile_id: profile.id } }));
  const b = { badges: [...b0.badges, ...learnBadges], earnedCount: b0.earnedCount + learnBadges.filter((x) => x.earned).length };
  const groups = [];
  for (const m of await M.list({ eq: { profile_id: profile.id, status: "active" } })) {
    const g = await G.get(m.group_id);
    if (!g) continue;
    const mine = entries.filter((e) => e.group_id === g.id && e.approval === "approved");
    const groupApproved = (await E.list({ eq: { group_id: g.id, approval: "approved" } }));
    const queue = m.role === "leader" ? (await E.list({ eq: { group_id: g.id, approval: null } })).filter((e) => e.status !== "declined").length : 0;
    groups.push({ id: g.id, name: g.name, kind: g.kind, role: m.role, required_training: g.required_training || [], goal_hours: g.goal_hours, goal_label: g.goal_label, group_hours: sum(groupApproved), my_hours: sum(mine), per_member_hours: g.per_member_hours, to_review: queue });
  }
  const recentActivities = [...new Map(entries.map((e) => [e.activity.toLowerCase(), { kind: e.kind || "hours", activity: e.activity, org_name: e.org_name, org_id: e.org_id, cause: e.cause, supervisor_name: e.supervisor_name, supervisor_email: e.supervisor_email, hours: e.hours, unit: e.unit, group_id: e.group_id, project_id: e.project_id }])).values()].slice(0, 6);
  return {
    profile,
    totals: totalsFor(entries),
    points: pointsFor(entries, projects),
    teen: isMinor(profile) ? { parent_email: profile.parent_email, parent_status: profile.parent_status || "pending", needs_birthdate: !profile.birthdate } : null,
    pro: await proAccess(profile),
    groups,
    badges: { earned: b.badges.filter((x) => x.earned).slice(-6).reverse(), next: b.badges.filter((x) => !x.earned && x.progress > 0).sort((a, z) => z.progress - a.progress).slice(0, 3), count: b.earnedCount },
    recent: entries.slice(0, 5).map(shape),
    ongoing: entries.filter((e) => e.kind === "ongoing" && !e.end_date && e.status !== "declined").map(shape),
    projects: projects.filter((p) => p.status === "active").map(({ id, title, skill, org_name, cause }) => ({ id, title, skill, org_name, cause })),
    recentActivities,
    transcripts: await proAccess(profile),
    causes: HUB_CAUSES.map(([c, label]) => ({ code: c, label })),
    ideas: HUB_IDEAS, skills: HUB_SKILLS, kinds: ENTRY_KINDS,
  };
}

/** This month's points from activity logged for the group. Teens appear only after a parent approves. */
async function groupLeaderboard(group, members, people, all) {
  const month = today().slice(0, 7);
  return members.map((m) => {
    const p = people[m.profile_id];
    const shown = p && (!isMinor(p) || p.parent_status === "approved");
    return { name: shown ? publicName(p) : "A teammate", points: monthPoints(all.filter((e) => e.profile_id === m.profile_id), month), me: false, id: m.profile_id };
  }).filter((r) => r.points > 0).sort((a, b) => b.points - a.points).slice(0, 10);
}

export async function groupView(group, member, profile) {
  const E = await table("hub_entries");
  const all = await E.list({ eq: { group_id: group.id }, order: "date", desc: true });
  const approved = all.filter((e) => e.approval === "approved");
  const members = await activeMembers(group.id);
  const people = await profilesById([...members.map((m) => m.profile_id), ...all.map((e) => e.profile_id)]);
  const hoursBy = {};
  for (const e of approved) hoursBy[e.profile_id] = (hoursBy[e.profile_id] || 0) + Number(e.hours);
  const roster = members.map((m) => ({
    member_id: m.id, profile_id: m.profile_id, name: people[m.profile_id]?.name || "Member", email: member.role === "leader" ? people[m.profile_id]?.email : undefined,
    role: m.role, hours: num(hoursBy[m.profile_id] || 0), joined: m.created_at,
    on_track: group.per_member_hours ? (hoursBy[m.profile_id] || 0) >= group.per_member_hours : null,
  })).sort((a, b) => b.hours - a.hours);
  const total = sum(approved);
  const acts = approved.filter((e) => e.kind === "act" || e.kind === "ongoing").length;
  const out = {
    total_acts: acts,
    group: { ...group, plan_label: planOf(group).label, join_url: `${HUB_URL()}/join/${group.join_code}`, member_limit: Number.isFinite(planOf(group).members) ? planOf(group).members : null },
    me: { role: member.role, member_id: member.id },
    total_hours: total,
    members: roster.length,
    leaderboard: await groupLeaderboard(group, members, people, all),
    badges: groupBadges(total, roster.length, roster.filter((r) => r.hours > 0).length),
    challenge: challengeFor(today().slice(0, 7)),
  };
  out.leaderboard = out.leaderboard.map(({ id, ...r }) => ({ ...r, me: id === profile.id }));
  if (member.role === "leader") {
    out.roster = roster;
    out.queue = all.filter((e) => e.approval == null && e.status !== "declined").map((e) => ({ ...shape(e), member_name: people[e.profile_id]?.name || "Member" }));
    out.returned = all.filter((e) => e.approval === "returned").slice(0, 20).map((e) => ({ ...shape(e), member_name: people[e.profile_id]?.name || "Member" }));
    out.training = await groupTraining(group.required_training || [], members, people);
  }
  out.required_training = group.required_training || [];
  return out;
}

export async function monthlyReport(group, month) {
  if (!/^\d{4}-\d{2}$/.test(month || "")) throw err("Pick a month.");
  const E = await table("hub_entries");
  const all = await E.list({ eq: { group_id: group.id, approval: "approved" } });
  const inMonth = all.filter((e) => e.date.startsWith(month));
  const people = await profilesById(inMonth.map((e) => e.profile_id));
  const by = {}, causes = {}, orgs = {};
  for (const e of inMonth) {
    by[e.profile_id] = (by[e.profile_id] || 0) + Number(e.hours);
    if (e.cause) causes[e.cause] = (causes[e.cause] || 0) + Number(e.hours);
    if (e.org_name) orgs[e.org_name] = (orgs[e.org_name] || 0) + Number(e.hours);
  }
  const members = await activeMembers(group.id);
  const newMembers = members.filter((m) => m.created_at.slice(0, 7) === month).length;
  const label = causeLabel;
  return {
    group: { name: group.name, goal_hours: group.goal_hours, goal_label: group.goal_label },
    month,
    hours: sum(inMonth), activities: inMonth.length, acts: inMonth.filter((e) => e.kind === "act" || e.kind === "ongoing").length, volunteers: Object.keys(by).length, new_members: newMembers,
    photos: inMonth.flatMap((e) => photosOf(e).map((url) => ({ url, activity: e.activity }))).slice(0, 6),
    total_to_date: sum(all),
    top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, h]) => ({ name: people[id]?.name || "Member", hours: num(h) })),
    causes: Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([c, h]) => ({ cause: label(c), hours: num(h) })),
    organizations: Object.entries(orgs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([o, h]) => ({ name: o, hours: num(h) })),
  };
}

export async function groupCsv(group) {
  const E = await table("hub_entries");
  const all = await E.list({ eq: { group_id: group.id }, order: "date" });
  const people = await profilesById(all.map((e) => e.profile_id));
  const rows = [["Date", "End date", "Member", "Email", "Type", "Activity", "Organization", "Cause", "Hours", "How many", "Amount", "Photos", "Supervisor", "Supervisor status", "Group approval"]];
  for (const e of all) rows.push([e.date, e.end_date, people[e.profile_id]?.name, people[e.profile_id]?.email, ENTRY_KINDS[e.kind || "hours"], e.activity, e.org_name, e.cause && causeLabel(e.cause), e.hours, e.quantity ? `${e.quantity} ${e.unit || ""}`.trim() : "", entryAmount(e), photosOf(e).length, e.supervisor_email, e.status, e.approval || "waiting"]);
  return rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

/* ---------------- Transcripts ---------------- */
export async function createTranscript(profile) {
  const access = await transcriptAccess(profile);
  if (!access.ok) throw err("Verified transcripts come with Pro, or free when your group or company is on a paid plan.", 402);
  const E = await table("hub_entries"), G = await table("hub_groups");
  const entries = (await E.list({ eq: { profile_id: profile.id }, order: "date" })).filter(isVerified);
  if (!entries.length) throw err("You don't have anything confirmed yet. Hours count once a supervisor confirms them or a group leader approves them.");
  const groupNames = {};
  for (const id of [...new Set(entries.map((e) => e.group_id).filter(Boolean))]) groupNames[id] = (await G.get(id))?.name;
  const snapshot = {
    name: profile.name, grad_year: profile.grad_year, issued: today(), total: sum(entries),
    acts: entries.filter((e) => e.kind === "act" || e.kind === "ongoing").length,
    projects: (await (await table("hub_projects")).list({ eq: { profile_id: profile.id, status: "completed" } })).map((p) => ({ title: p.title, skill: p.skill, org_name: p.org_name, completed_on: p.completed_on, outcome: p.outcome, hours: sum(entries.filter((e) => e.project_id === p.id)) })),
    entries: entries.map((e) => ({ date: e.date, end_date: e.end_date || null, kind: e.kind || "hours", amount: entryAmount(e), activity: e.activity, org_name: e.org_name, hours: Number(e.hours), verified_by: e.status === "verified" ? (e.supervisor_name || "Supervisor") + " (email confirmed)" : `Approved by ${groupNames[e.group_id] || "group"} leader`, reflection: e.reflection })),
  };
  const T = await table("hub_transcripts");
  return T.insert({ profile_id: profile.id, code: `TJG-${code(4)}-${code(4)}`, snapshot });
}

export async function verifyTranscript(c) {
  const t = await (await table("hub_transcripts")).one({ code: String(c || "").toUpperCase() });
  if (!t) throw err("We couldn't find a transcript with that code.", 404);
  return { code: t.code, created_at: t.created_at, ...t.snapshot };
}

/* ---------------- Leads (website forms) ---------------- */
const LEAD_KINDS = { "hub-waitlist": "hub_waitlist", "impact-partners": "partners", contact: "contact", hub_waitlist: "hub_waitlist", partners: "partners" };
export async function saveLead(f) {
  const kind = LEAD_KINDS[f.kind || f["form-name"]];
  const email = clean(f.email, 160).toLowerCase();
  if (!kind || !isEmail(email)) throw err("Add a valid email.");
  const { kind: _k, "form-name": _f, "bot-field": bot, name, email: _e, organization, company, ...rest } = f;
  if (bot) return { ok: true };
  const details = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, clean(v, 3000)]).filter(([, v]) => v));
  await (await table("leads")).insert({ kind, name: clean(name, 120) || null, email, organization: clean(organization || company, 160) || null, details, status: "new" });
  return { ok: true };
}

export function hubInvite(lead) {
  return sendEmail({
    to: lead.email, toName: lead.name || undefined, subject: "You're invited to My Impact Hub",
    html: layout({
      preheader: "Your spot on My Impact Hub is ready.",
      heading: `You're in${lead.name ? ", " + esc(lead.name.split(" ")[0]) : ""}!`,
      body: `<p>Thanks for joining the waitlist. My Impact Hub is ready for you: log volunteer hours, get them confirmed, and track your group's impact in one place.</p><p>Sign in with this email address to get started. It's free for individuals.</p>`,
      cta: "Open My Impact Hub", ctaUrl: HUB_URL(),
    }),
  });
}

/* ---------------- Admin ---------------- */
export async function adminHub() {
  const P = await table("hub_profiles"), G = await table("hub_groups"), M = await table("hub_members"), E = await table("hub_entries");
  const profiles = await P.list({ desc: true }), groups = await G.list({ desc: true }), entries = await E.list({});
  const members = await M.list({ eq: { status: "active" } });
  const month = new Date().toISOString().slice(0, 7);
  return {
    stats: { people: profiles.length, groups: groups.length, verified_hours: sum(entries.filter(isVerified)), hours_this_month: sum(entries.filter((e) => e.date.startsWith(month))), paid_groups: groups.filter((g) => g.plan !== "starter").length, pro_members: profiles.filter((p) => ["pro", "verified"].includes(p.plan)).length, teens: profiles.filter(isMinor).length, organizations: (await (await table("hub_orgs")).list({})).length },
    groups: groups.map((g) => ({ ...g, members: members.filter((m) => m.group_id === g.id).length, hours: sum(entries.filter((e) => e.group_id === g.id && e.approval === "approved")), plan_label: planOf(g).label })),
    people: profiles.slice(0, 200).map(({ parent_token, ...p }) => ({ ...p, plan: p.plan === "verified" ? "pro" : p.plan, teen: isMinor(p), hours: sum(entries.filter((e) => e.profile_id === p.id && isVerified(e))), groups: members.filter((m) => m.profile_id === p.id).length })),
    orgs: (await (await table("hub_orgs")).list({ order: "confirmations", desc: true, limit: 200 })).map(({ id, name, contact_name, contact_email, confirmations, verified_at }) => ({ id, name, contact_name, contact_email, confirmations, verified_at })),
    plans: Object.fromEntries(Object.entries(GROUP_PLANS).map(([k, v]) => [k, v.label])),
  };
}

/* ---------------- Routes ---------------- */
export function registerHubRoutes(on, admin) {
  const body = async (req) => { try { return await req.json(); } catch { return {}; } };
  const member = (method, pattern, handler, opts) => on(method, pattern, async (req, params) => handler(req, params, await requireMember(req, opts)));
  const sjson = async (data, status) => json(await signAll(data), status);

  // Public
  on("GET", "/api/hub/join/:code", async (req, { code: c }) => {
    const g = await (await table("hub_groups")).one({ join_code: String(c).toUpperCase() });
    if (!g) return fail("That join code didn't work. Check it with your group leader.", 404);
    return json({ group: { name: g.name, kind: g.kind, members: (await activeMembers(g.id)).length } });
  });
  on("GET", "/api/hub/qr/:file", async (req, { file }) => {
    const c = file.replace(/\.png$/, "").toUpperCase();
    const png = await QRCode.toBuffer(`${HUB_URL()}/join/${c}`, { width: 360, margin: 1, color: { dark: "#13294B", light: "#FFFFFF" } });
    return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  });
  on("GET", "/api/hub/confirm/:tok", async (req, { tok }) => json(await supervisorView(tok)));
  on("POST", "/api/hub/confirm/:tok", async (req, { tok }) => { const f = await body(req); return json(await supervisorDecide(tok, f.decision, { all: Boolean(f.all) })); });
  on("GET", "/api/hub/parent/:tok", async (req, { tok }) => sjson(await parentView(tok)));
  on("POST", "/api/hub/parent/:tok", async (req, { tok }) => { const f = await body(req); await parentDecide(tok, f.action); return sjson(await parentView(tok)); });
  on("POST", "/api/hub/parent/:tok/pro", async (req, { tok }) => json(await proCheckout(await byParentToken(tok), (await body(req)).interval, { byParent: true })));
  on("GET", "/api/hub/verify/:code", async (req, { code: c }) => json(await verifyTranscript(c)));
  on("POST", "/api/leads", async (req) => json(await saveLead(await body(req)), 201));

  // Members
  member("GET", "/api/hub/me", async (req, p, { user, profile }) => json({ email: user.email, profile }), { needProfile: false });
  member("POST", "/api/hub/me", async (req, p, { user }) => json({ profile: await saveProfile(user, await body(req)) }), { needProfile: false });
  member("GET", "/api/hub/home", async (req, p, { profile }) => sjson(await home(profile)));
  member("GET", "/api/hub/entries", async (req, p, { profile }) => sjson({ entries: (await (await table("hub_entries")).list({ eq: { profile_id: profile.id }, order: "date", desc: true })).map(shape) }));
  member("PATCH", "/api/hub/entries/:id", async (req, { id }, { profile }) => sjson({ entry: shape(await finishEntry(profile, id, (await body(req)).end_date)) }));
  member("DELETE", "/api/hub/entries/:id/photos/:n", async (req, { id, n }, { profile }) => sjson({ entry: shape(await removePhoto(profile, id, n)) }));
  member("GET", "/api/hub/projects", async (req, p, { profile }) => json({ projects: await listProjects(profile) }));
  member("POST", "/api/hub/projects", async (req, p, { profile }) => json({ project: await createProject(profile, await body(req)) }, 201));
  member("GET", "/api/hub/projects/:id", async (req, { id }, { profile }) => sjson({ project: await projectView(profile, id) }));
  member("PATCH", "/api/hub/projects/:id", async (req, { id }, { profile }) => json({ project: await updateProject(profile, id, await body(req)) }));
  member("DELETE", "/api/hub/projects/:id", async (req, { id }, { profile }) => { await deleteProject(profile, id); return json({ ok: true }); });
  member("GET", "/api/hub/memories", async (req, p, { profile }) => sjson(await memories(profile, new URL(req.url).searchParams.get("year"))));
  member("GET", "/api/hub/unwrapped/:year", async (req, { year }, { profile }) => sjson(await unwrapped(profile, year)));
  member("POST", "/api/hub/entries", async (req, p, { profile }) => sjson({ entry: shape(await createEntry(profile, await body(req))) }, 201));
  member("DELETE", "/api/hub/entries/:id", async (req, { id }, { profile }) => { await deleteEntry(profile, id); return json({ ok: true }); });
  member("POST", "/api/hub/entries/:id/resend", async (req, { id }, { profile }) => { await resendSupervisor(profile, id); return json({ ok: true }); });
  member("POST", "/api/hub/entries/:id/photo", async (req, { id }, { profile }) => sjson({ entry: shape(await addPhoto(profile, id, await body(req))) }));
  member("POST", "/api/hub/me/parent-resend", async (req, p, { profile }) => { await resendParent(profile); return json({ ok: true }); });
  member("GET", "/api/hub/orgs", async (req) => json({ orgs: await searchOrgs(new URL(req.url).searchParams.get("q")) }));
  member("GET", "/api/hub/points", async (req, p, { profile }) => {
    const entries = await (await table("hub_entries")).list({ eq: { profile_id: profile.id } });
    const projects = await (await table("hub_projects")).list({ eq: { profile_id: profile.id } });
    return json({ ...pointsFor(entries, projects), rules: POINT_RULES, statuses: STATUS, lifetime_levels: LIFETIME, self_share: SELF_REPORTED_SHARE });
  });
  member("GET", "/api/hub/pro", async (req, p, { profile }) => json({ access: await proAccess(profile), teen: isMinor(profile), live: paymentsLive(), prices: PRO, has_billing: Boolean(profile.stripe_customer_id) }));
  member("POST", "/api/hub/pro/checkout", async (req, p, { profile }) => json(await proCheckout(profile, (await body(req)).interval)));
  member("POST", "/api/hub/pro/portal", async (req, p, { profile }) => {
    if (!profile.stripe_customer_id) return fail("There's no billing account yet.");
    return json(await billingPortal(profile.stripe_customer_id, `${HUB_URL()}/pro`));
  });
  member("GET", "/api/hub/resume", async (req, p, { profile }) => json(await serviceResume(profile)));
  member("GET", "/api/hub/badges", async (req, p, { profile }) => {
    const b = personalBadges(await (await table("hub_entries")).list({ eq: { profile_id: profile.id } }), await (await table("hub_projects")).list({ eq: { profile_id: profile.id } }));
    const l = learningBadges(await (await table("hub_learning")).list({ eq: { profile_id: profile.id } }));
    return json({ ...b, badges: [...b.badges, ...l], earnedCount: b.earnedCount + l.filter((x) => x.earned).length });
  });
  // Learn: Before the Line and training
  member("GET", "/api/hub/learn", async (req, p, { profile }) => {
    const required = [];
    for (const m of await (await table("hub_members")).list({ eq: { profile_id: profile.id, status: "active" } })) {
      const g = await (await table("hub_groups")).get(m.group_id);
      if (g?.required_training?.length) required.push({ group: g.name, modules: g.required_training });
    }
    return json(await learnHome(profile, required));
  });
  member("GET", "/api/hub/learn/stories/:id", async (req, { id }) => json({ story: storyFor(id) }));
  member("POST", "/api/hub/learn/stories/:id", async (req, { id }, { profile }) => json(await finishStory(profile, id, await body(req))));
  member("PATCH", "/api/hub/learn/stories/:id", async (req, { id }, { profile }) => { await saveReflection(profile, id, (await body(req)).reflection); return json({ ok: true }); });
  member("GET", "/api/hub/learn/modules/:id", async (req, { id }) => json({ module: moduleFor(id) }));
  member("POST", "/api/hub/learn/modules/:id", async (req, { id }, { profile }) => json(await gradeModule(profile, id, (await body(req)).answers)));
  member("POST", "/api/hub/groups", async (req, p, { profile }) => json({ group: await createGroup(profile, await body(req)) }, 201));
  member("POST", "/api/hub/join/:code", async (req, { code: c }, { profile }) => {
    const g = await (await table("hub_groups")).one({ join_code: String(c).toUpperCase() });
    if (!g) return fail("That join code didn't work. Check it with your group leader.", 404);
    await joinGroup(profile, g);
    return json({ group_id: g.id });
  });
  member("GET", "/api/hub/groups/:id", async (req, { id }, { profile }) => { const { group, member: m } = await requireGroup(id, profile); return sjson(await groupView(group, m, profile)); });
  member("PATCH", "/api/hub/groups/:id", async (req, { id }, { profile }) => { const { group } = await requireGroup(id, profile, { leader: true }); return json({ group: await updateGroup(group, await body(req)) }); });
  member("POST", "/api/hub/groups/:id/review", async (req, { id }, { profile }) => {
    const { group } = await requireGroup(id, profile, { leader: true });
    const f = await body(req);
    return json({ updated: (await review(group, profile, f.ids, f.action, f.note)).length });
  });
  member("PATCH", "/api/hub/groups/:id/members/:mid", async (req, { id, mid }, { profile }) => {
    const { group } = await requireGroup(id, profile, { leader: true });
    return json({ member: await setMember(group, mid, await body(req), profile.id) });
  });
  member("POST", "/api/hub/groups/:id/leave", async (req, { id }, { profile }) => {
    const { group, member: m } = await requireGroup(id, profile);
    if (m.role === "leader" && (await activeMembers(group.id)).filter((x) => x.role === "leader").length === 1 && (await activeMembers(group.id)).length > 1) return fail("Make someone else a leader before you leave.");
    await (await table("hub_members")).update(m.id, { status: "removed" });
    return json({ ok: true });
  });
  member("GET", "/api/hub/groups/:id/report", async (req, { id }, { profile }) => {
    const { group } = await requireGroup(id, profile, { leader: true });
    return sjson(await monthlyReport(group, new URL(req.url).searchParams.get("month")));
  });
  member("GET", "/api/hub/groups/:id/export", async (req, { id }, { profile }) => {
    const { group } = await requireGroup(id, profile, { leader: true });
    return new Response(await groupCsv(group), { headers: { "content-type": "text/csv", "content-disposition": `attachment; filename="${group.name.replace(/[^a-z0-9]+/gi, "-")}-hours.csv"` } });
  });
  member("GET", "/api/hub/transcripts", async (req, p, { profile }) => json({ access: await transcriptAccess(profile), transcripts: (await (await table("hub_transcripts")).list({ eq: { profile_id: profile.id }, desc: true })).map((t) => ({ code: t.code, created_at: t.created_at, total: t.snapshot.total, url: `${HUB_URL()}/verify/${t.code}` })) }));
  member("POST", "/api/hub/transcripts", async (req, p, { profile }) => { const t = await createTranscript(profile); return json({ code: t.code, url: `${HUB_URL()}/verify/${t.code}` }, 201); });

  // Dashboard (That's Just Good team)
  admin("GET", "/api/admin/hub", "view", async () => json(await adminHub()));
  admin("PATCH", "/api/admin/hub/groups/:id", "manage", async (req, { id }) => {
    const f = await body(req);
    if (f.plan && !GROUP_PLANS[f.plan]) return fail("Choose a plan.");
    return json({ group: await (await table("hub_groups")).update(id, { plan: f.plan }) });
  });
  admin("PATCH", "/api/admin/hub/people/:id", "manage", async (req, { id }) => {
    const f = await body(req);
    if (!["free", "pro"].includes(f.plan)) return fail("Choose a plan.");
    return json({ profile: await (await table("hub_profiles")).update(id, { plan: f.plan, plan_until: f.plan_until || null }) });
  });
  admin("GET", "/api/admin/leads", "view", async () => json({ leads: await (await table("leads")).list({ desc: true }) }));
  admin("PATCH", "/api/admin/leads/:id", "manage", async (req, { id }) => {
    const f = await body(req);
    const patch = {};
    if (f.status) { if (!["new", "contacted", "invited", "won", "lost"].includes(f.status)) return fail("Choose a status."); patch.status = f.status; }
    if ("notes" in f) patch.notes = clean(f.notes, 4000);
    return json({ lead: await (await table("leads")).update(id, patch) });
  });
  admin("POST", "/api/admin/leads/:id/invite", "manage", async (req, { id }) => {
    const L = await table("leads");
    const lead = await L.get(id);
    if (!lead) return fail("Lead not found.", 404);
    await hubInvite(lead);
    return json({ lead: await L.update(id, { status: "invited" }) });
  });
}
