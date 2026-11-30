// "Get your group or company involved": the sales path inside My Impact Hub.
// A member tells us who they want to bring and what would help. We recommend a plan right away,
// email them that plan, alert our team, optionally introduce us to their leader, and follow up
// twice (day 3 and day 10) until the lead moves along in the dashboard pipeline.
import { table } from "./hubdata.mjs";
import { layout, detailRows, sendEmail, NOTIFY_EMAIL } from "./notify.mjs";
import { SITE, esc, isEmail } from "./util.mjs";

const clean = (v, n = 200) => String(v ?? "").trim().slice(0, n);
const err = (message, status = 400) => Object.assign(new Error(message), { status });

export const AUDIENCES = {
  school: "A school, club or chapter",
  company: "A company or team at work",
  nonprofit: "A nonprofit",
  faith: "A faith or community group",
  friends: "Family and friends",
};
export const SIZES = { xs: "Under 25 people", s: "25 to 50", m: "51 to 250", l: "251 to 1,000", xl: "Over 1,000" };
export const INTERESTS = {
  track: "Track our volunteer hours together",
  event: "Host a volunteer event for our group",
  program: "Run a year-round volunteer program",
};
export const ROLES = { leader: "I lead it or can make the decision", member: "I'm a member and want to suggest it" };
export const TIMELINES = { now: "This month", soon: "In the next 3 months", later: "Just exploring" };
export const PIPELINE = ["new", "contacted", "meeting", "proposal", "won", "lost"];

const page = (p) => `${SITE()}/${p}`;

/** The plan and next steps that fit what they told us. Prices match the Impact Hub and partner pages. */
export function recommend({ audience, size, interests = [] }) {
  const big = ["l", "xl"].includes(size);
  let plan;
  if (audience === "company") {
    plan = size === "xl" ? { key: "enterprise", name: "Enterprise", price: "Custom pricing", note: "Unlimited employees, offices and countries, with a dedicated success manager." }
      : size === "l" ? { key: "business_plus", name: "Business Plus", price: "$599 a month", note: "Up to 1,000 employees, multiple offices, and a year-end impact report." }
      : size === "m" ? { key: "business", name: "Business", price: "$299 a month", note: "Up to 250 employees, with departments, offices and volunteer time off tracking." }
      : { key: "team", name: "Team", price: "$99 a month", note: "Up to 50 employees, with team challenges and a monthly impact report." };
  } else if (size === "xs") {
    plan = { key: "starter", name: "Starter Group", price: "Free", note: "Up to 25 members and 1 leader. You can start it right now." };
  } else if (size === "xl") {
    plan = { key: "network", name: "Network", price: "$99 a month", note: "Up to 25 chapters with one rolled-up view, your branding and single sign-on." };
  } else if (big || interests.includes("program")) {
    plan = { key: "group_plus", name: "Group Plus", price: "$49 a month", note: "10 leaders and 10 subgroups, with applications, waivers and attendance." };
  } else {
    plan = { key: "group", name: "Group", price: "$19 a month, or $190 a year", note: "Unlimited members and 3 leaders, with goals, events, leaderboards and a monthly report." };
  }
  plan.members_free = "Members always join free, and members of paid plans get Pro included.";

  const extras = [];
  if (interests.includes("event")) {
    extras.push({ title: "A volunteer event just for your group", price: "From $1,250", text: "Pick any cause. We bring the supplies and run it, and everyone's hours land in the Hub.", href: page("plan"), cta: "Plan an event" });
    if (audience === "school") extras.push({ title: "A Nico Makes A Difference reading visit", price: "For younger grades", text: "A story, a conversation and a kindness activity for classrooms and youth programs.", href: page("kids"), cta: "See reading visits" });
    if (audience === "friends" || audience === "faith") extras.push({ title: "Free community events", price: "Free", text: "Come to a pop-up together. It's an easy first step.", href: page("community"), cta: "See free events" });
  }
  if (interests.includes("program") && audience === "company") {
    extras.push({ title: "Impact Partners: we run your program", price: "From $3,500 a month, billed yearly", text: "We plan and host your volunteer events and Days of Service all year and report the results.", href: page("partners"), cta: "See Impact Partners" });
  }
  return { plan, extras, can_start_free: plan.key === "starter" || audience !== "company" };
}

function pick(map, v, label) {
  if (!(v in map)) throw err(`Choose ${label}.`);
  return v;
}

const planHtml = (r) => `${detailRows([["Recommended plan", `<b>${esc(r.plan.name)}</b> · ${esc(r.plan.price)}<br>${esc(r.plan.note)}`], ...r.extras.map((x) => [x.title, `${esc(x.price)}. ${esc(x.text)} <a href="${x.href}">${esc(x.cta)}</a>`])])}<p>${esc(r.plan.members_free)}</p>`;

/** Save a "bring my group" request from a signed-in member, and start the follow-up. */
export async function bringGroup(profile, f, hubUrl) {
  const audience = pick(AUDIENCES, f.audience, "who you want to bring");
  const size = pick(SIZES, f.size, "about how many people");
  const role = pick(ROLES, f.role, "your role");
  const timeline = pick(TIMELINES, f.timeline, "when you'd like to start");
  const interests = [...new Set([].concat(f.interests || []))].filter((i) => i in INTERESTS);
  if (!interests.length) throw err("Choose at least one thing that would help.");
  const organization = clean(f.organization, 160);
  if (!organization) throw err("Add the name of your group or company.");
  const leaderEmail = clean(f.leader_email, 160).toLowerCase();
  const leaderName = clean(f.leader_name, 120);
  if (role === "member" && leaderEmail && !isEmail(leaderEmail)) throw err("Check your leader's email address.");
  if (leaderEmail && leaderEmail === profile.email.toLowerCase()) throw err("Add your leader's email, not your own.");

  const rec = recommend({ audience, size, interests });
  const details = {
    audience: AUDIENCES[audience], size: SIZES[size], interests: interests.map((i) => INTERESTS[i]).join("; "),
    role: ROLES[role], timeline: TIMELINES[timeline], phone: clean(f.phone, 40) || undefined,
    recommended: `${rec.plan.name} (${rec.plan.price})`, source: "My Impact Hub",
    message: clean(f.message, 1500) || undefined,
  };
  const L = await table("leads");
  // One open lead per member and organization: update it instead of making a duplicate.
  const mine = (await L.list({ eq: { email: profile.email.toLowerCase(), kind: "hub_group" } }))
    .find((l) => (l.organization || "").toLowerCase() === organization.toLowerCase() && !["won", "lost"].includes(l.status));
  const row = { kind: "hub_group", name: profile.name, email: profile.email.toLowerCase(), organization, details, profile_id: profile.id };
  const lead = mine ? await L.update(mine.id, { ...row, details: { ...mine.details, ...details } }) : await L.insert({ ...row, status: "new", followups_sent: 0 });

  const first = esc(profile.name.split(" ")[0]);
  await sendEmail({
    to: profile.email, toName: profile.name, subject: `Your plan for bringing ${organization} to My Impact Hub`,
    html: layout({
      preheader: `${rec.plan.name}: ${rec.plan.price}. Here's how to get ${organization} started.`,
      heading: `Here's your plan, ${first}`,
      body: `<p>Thanks for wanting to bring <b>${esc(organization)}</b> into the Hub. Based on what you told us, here's what fits:</p>${planHtml(rec)}
        <p>${role === "leader" ? "Someone from our team will reach out within one business day to answer questions and get you set up. Reply to this email any time." : "We'll reach out within one business day. If you added your leader, we've sent them a short note too."}</p>`,
      cta: rec.can_start_free ? "Start your group free" : "Open My Impact Hub", ctaUrl: `${hubUrl}/groups`,
    }),
  });
  await sendEmail({
    to: NOTIFY_EMAIL(), subject: `New group lead: ${organization} (${SIZES[size]})`,
    html: layout({
      heading: `${profile.name} wants to bring ${organization}`,
      body: `${detailRows([["Name", esc(profile.name)], ["Email", `<a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>`], ["Phone", esc(details.phone || "")], ...Object.entries({ Who: details.audience, Size: details.size, Wants: details.interests, Role: details.role, Timeline: details.timeline, Recommended: details.recommended, Message: details.message || "" }).map(([k, v]) => [k, esc(v)]), ["Leader", leaderEmail ? `${esc(leaderName || "")} ${esc(leaderEmail)}` : ""]])}`,
      cta: "Open the pipeline", ctaUrl: `${SITE()}/admin#leads?kind=hub_group`,
    }),
  });

  let leader = null;
  if (role === "member" && leaderEmail) {
    const existing = (await L.list({ eq: { email: leaderEmail, kind: "hub_group" } })).find((l) => !["won", "lost"].includes(l.status));
    leader = existing || await L.insert({
      kind: "hub_group", name: leaderName || null, email: leaderEmail, organization, status: "new", followups_sent: 0,
      details: { ...details, role: "Leader (introduced by a member)", referred_by: `${profile.name} (${profile.email})` },
    });
    if (!existing) {
      await sendEmail({
        to: leaderEmail, toName: leaderName || undefined, subject: `${profile.name} suggested My Impact Hub for ${organization}`,
        replyTo: { email: NOTIFY_EMAIL(), name: "That's Just Good" },
        html: layout({
          preheader: `A free way to track ${organization}'s volunteer hours and impact.`,
          heading: `${leaderName ? `Hi ${esc(leaderName.split(" ")[0])}, ` : ""}${esc(profile.name.split(" ")[0])} thinks ${esc(organization)} would love this`,
          body: `<p>${esc(profile.name)} uses My Impact Hub to track the good they do, and asked us to share it with you.</p>
            <p>My Impact Hub lets your members log volunteer hours and acts of good from their phone. The organizations they help confirm it with one tap, and you get goals, leaderboards and a monthly impact report without the paperwork.</p>
            ${planHtml(rec)}<p>Reply to this email with any questions, or start a free group in a couple of minutes.</p>`,
          cta: "Start a free group", ctaUrl: `${hubUrl}/groups`,
          footerNote: `You're getting this one-time note because ${esc(profile.name)} asked us to send it. We won't email you again unless you reply or sign up.`,
        }),
      });
    }
  }
  return { ok: true, lead_id: lead.id, recommendation: rec, leader_invited: Boolean(leader) };
}

/** Day 3 and day 10 follow-ups for Hub group leads still at "new" or "contacted". Introduced leaders are never chased. */
export async function runLeadFollowups(now = new Date(), hubUrl) {
  const L = await table("leads");
  const open = (await L.list({ eq: { kind: "hub_group" } })).filter((l) => ["new", "contacted"].includes(l.status) && !l.details?.referred_by);
  let sent = 0;
  for (const l of open) {
    const days = (now - new Date(l.created_at)) / 86400000, n = l.followups_sent || 0;
    if (!((n === 0 && days >= 3) || (n === 1 && days >= 10))) continue;
    const first = l.name ? esc(l.name.split(" ")[0]) : "there";
    const org = esc(l.organization || "your group");
    await sendEmail({
      to: l.email, toName: l.name || undefined,
      subject: n === 0 ? `Any questions about bringing ${l.organization || "your group"} to the Hub?` : `Want help getting ${l.organization || "your group"} started?`,
      html: layout({
        heading: n === 0 ? `Hi ${first}, checking in` : `One last check-in, ${first}`,
        body: n === 0
          ? `<p>Last week you looked at bringing <b>${org}</b> into My Impact Hub. We recommended <b>${esc(l.details?.recommended || "a group plan")}</b>.</p><p>Most groups are up and running in about 10 minutes: create the group, share one link or QR code, and members join from their phone. Want us to walk you through it? Just reply with a good time.</p>`
          : `<p>We don't want to fill your inbox, so this is our last note about <b>${org}</b>. If the timing isn't right, no problem. When you're ready, you can start free in the Hub any time, or reply and we'll set everything up for you.</p>`,
        cta: "Start your group", ctaUrl: `${hubUrl}/groups`,
      }),
    });
    await L.update(l.id, { followups_sent: n + 1, last_followup_at: now.toISOString() });
    sent++;
  }
  return { followups: sent };
}

/** When someone moves a paid plan forward, close their lead as won. Called when a group plan changes. */
export async function markLeadWon(email) {
  const L = await table("leads");
  for (const l of await L.list({ eq: { email: String(email || "").toLowerCase(), kind: "hub_group" } })) {
    if (!["won", "lost"].includes(l.status)) await L.update(l.id, { status: "won" });
  }
}
