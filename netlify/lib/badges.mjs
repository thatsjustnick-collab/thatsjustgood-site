// My Impact Hub badges, earned from verified activity only (never from dollar amounts).
// Also the shared lists of activity types, ideas for each cause and skills.

export const HUB_CAUSES = [
  ["hunger", "Hunger", "HUNGER", "Hunger Fighter"],
  ["education", "Education", "LEARN", "Education Champion"],
  ["environment", "Environment", "EARTH", "Earth Keeper"],
  ["animals", "Animals", "PAWS", "Animal Ally"],
  ["health", "Health", "HEALTH", "Health Helper"],
  ["seniors", "Seniors", "ELDERS", "Senior Friend"],
  ["kids", "Kids and youth", "KIDS", "Kid Champion"],
  ["housing", "Housing", "HOME", "Home Builder"],
  ["relief", "Disaster relief", "RELIEF", "First Responder"],
  ["arts", "Arts and culture", "ARTS", "Arts Ally"],
  ["other", "Something else", null, null],
];

// Three ways to log: time spent, a one-time act of good, or an ongoing commitment.
export const ENTRY_KINDS = {
  hours: "Time I spent",
  act: "Something I did",
  ongoing: "Ongoing commitment",
};

// Ideas shown after someone picks a cause: [kind, activity, unit for "How many?"]
export const HUB_IDEAS = {
  animals: [["ongoing", "Fostered a pet", "pets"], ["act", "Rescued an animal", "animals"], ["act", "Drove a rescue transport", "animals"], ["act", "Adopted from a shelter", "pets"], ["hours", "Walked dogs at a shelter", ""], ["act", "Trapped, neutered and returned a cat", "cats"]],
  hunger: [["hours", "Sorted food at a food bank", ""], ["act", "Delivered meals", "meals"], ["act", "Ran a food drive", "pounds"], ["ongoing", "Weekly meal delivery route", "meals"]],
  education: [["ongoing", "Tutored a student", "students"], ["ongoing", "Mentored a student", "students"], ["act", "Read to a class", "kids"], ["act", "Collected school supplies", "backpacks"]],
  environment: [["act", "Planted trees", "trees"], ["act", "Picked up litter", "bags"], ["ongoing", "Adopted a park or trail", ""], ["hours", "Cleaned up a creek or beach", ""]],
  health: [["act", "Gave blood", "times"], ["act", "Joined the bone marrow registry", ""], ["ongoing", "Visited patients at a hospital", "visits"], ["act", "Made care kits", "kits"]],
  seniors: [["ongoing", "Visited a senior neighbor", "visits"], ["act", "Ran errands for a senior", "errands"], ["act", "Wrote cards for a senior home", "cards"]],
  kids: [["ongoing", "Coached a youth team", "kids"], ["ongoing", "Mentored a young person", "kids"], ["hours", "Helped at a camp", ""], ["act", "Collected toys", "toys"]],
  housing: [["hours", "Built or repaired a home", ""], ["hours", "Served at a shelter", ""], ["act", "Put together welcome kits", "kits"]],
  relief: [["act", "Packed relief kits", "kits"], ["hours", "Helped clean up after a storm", ""], ["ongoing", "Trained as a disaster volunteer", ""]],
  arts: [["act", "Performed for a good cause", "shows"], ["ongoing", "Taught an art or music class", "students"], ["hours", "Helped at a museum or theater", ""]],
  other: [["act", "Helped a neighbor", "people"], ["hours", "Volunteered at an event", ""]],
};

// Skills for skills-based (pro bono) projects
export const HUB_SKILLS = [
  "Design", "Marketing and social media", "Writing and editing", "Photo and video", "Websites and tech", "Data and analytics",
  "Accounting and finance", "Legal", "HR and recruiting", "Strategy and planning", "Event planning", "Teaching and coaching",
  "Healthcare", "Construction and trades", "Translation", "Something else",
];

/** Days an ongoing commitment has run, up to `until` (YYYY-MM-DD) or today. */
export function commitmentDays(e, until) {
  if (e.kind !== "ongoing") return 0;
  const end = e.end_date || until || new Date().toISOString().slice(0, 10);
  return Math.max(1, Math.round((Date.parse(end) - Date.parse(e.date)) / 86400000) + 1);
}

/** Short words for what an entry adds up to: "2 hours", "3 pets", "6 weeks". */
export function entryAmount(e) {
  const parts = [];
  if (e.quantity) parts.push(`${e.quantity} ${e.unit || (e.quantity === 1 ? "time" : "times")}`);
  if (e.kind === "ongoing") {
    const d = commitmentDays(e);
    parts.push(d >= 14 ? `${Math.round(d / 7)} weeks` : `${d} ${d === 1 ? "day" : "days"}`);
  }
  if (Number(e.hours) > 0) parts.push(`${Number(e.hours)} ${Number(e.hours) === 1 ? "hour" : "hours"}`);
  return parts.join(", ") || "Act of good";
}

const MILESTONES = [
  [1, "1", "First Good", "spark"], [10, "10", "Getting Started", "spark"], [25, "25", "Quarter Century", "spark"],
  [50, "50", "Halfway Hero", "shine"], [100, "100", "Century", "shine"], [250, "250", "Changemaker", "glow"],
  [500, "500", "Force for Good", "glow"], [1000, "1K", "Legend", "legend"], [2500, "2.5K", "Lifetime of Good", "legend"], [4000, "4K", "Hall of Good", "legend"],
];

const pad = (n) => String(n).padStart(2, "0");
function nthWeekday(year, month, weekday, n) { // month 1-12, weekday 0=Sun
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
}
function specialDay(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (m === 1 && d === nthWeekday(y, 1, 1, 3)) return "mlk";
  if (m === 4 && d === 22) return "earth";
  if (m === 9 && d === 11) return "911";
  const gt = new Date(Date.UTC(y, 10, nthWeekday(y, 11, 4, 4) + 5)); // Tuesday after Thanksgiving
  if (m === gt.getUTCMonth() + 1 && d === gt.getUTCDate()) return "giving";
  if (m === 12) return "december";
  return null;
}
const DAYS = { mlk: ["MLK", "MLK Day of Service", "Serve on MLK Day"], earth: ["4/22", "Earth Day", "Serve on Earth Day"], "911": ["9/11", "9/11 Day of Service", "Serve on September 11"], giving: ["GIVE", "GivingTuesday", "Serve on GivingTuesday"], december: ["DEC", "Holiday Helper", "Serve during December"] };

export const isVerified = (e) => e.status === "verified" || e.approval === "approved";

/** Every badge with earned true/false and progress, for one person's entries. */
export function personalBadges(entries, projects = []) {
  const v = entries.filter(isVerified);
  const total = v.reduce((s, e) => s + Number(e.hours), 0);
  const out = [];
  for (const [n, label, name, tier] of MILESTONES) out.push({ code: `hours-${n}`, group: "Milestones", label, name, tier, how: n === 1 ? "Your first verified hour" : `${n.toLocaleString("en-US")} verified hours`, earned: total >= n, progress: Math.min(1, total / n) });

  const byCause = {}, actsByCause = {};
  for (const e of v) if (e.cause) {
    byCause[e.cause] = (byCause[e.cause] || 0) + Number(e.hours);
    if (e.kind === "act" || e.kind === "ongoing") actsByCause[e.cause] = (actsByCause[e.cause] || 0) + 1;
  }
  const causeDone = {};
  for (const [code, label, short, name] of HUB_CAUSES) {
    if (!short) continue;
    const h = byCause[code] || 0, a = actsByCause[code] || 0;
    const progress = Math.min(1, Math.max(h / 10, a / 3));
    causeDone[code] = progress >= 1;
    out.push({ code: `cause-${code}`, group: "Causes", label: short, name, tier: "cause", how: `10 hours or 3 acts helping with ${label.toLowerCase()}`, earned: progress >= 1, progress, stars: h >= 100 ? 3 : h >= 50 ? 2 : progress >= 1 ? 1 : 0 });
  }
  const causes10 = Object.values(causeDone).filter(Boolean).length;
  out.push({ code: "causes-3", group: "Causes", label: "3X", name: "3 Causes Strong", tier: "spark", how: "Earn 3 different cause badges", earned: causes10 >= 3, progress: Math.min(1, causes10 / 3) });
  out.push({ code: "causes-5", group: "Causes", label: "5X", name: "Cause Explorer", tier: "shine", how: "Earn 5 different cause badges", earned: causes10 >= 5, progress: Math.min(1, causes10 / 5) });

  // Acts of good and ongoing commitments
  const acts = v.filter((e) => e.kind === "act" || e.kind === "ongoing");
  const longest = Math.max(0, ...v.filter((e) => e.kind === "ongoing").map((e) => commitmentDays(e)));
  const fosters = v.filter((e) => e.kind === "ongoing" && e.cause === "animals").reduce((n, e) => n + (Number(e.quantity) || 1), 0);
  const rescues = v.filter((e) => e.kind === "act" && e.cause === "animals").reduce((n, e) => n + (Number(e.quantity) || 1), 0);
  const actBadges = [
    ["act-1", "ACT", "Act of Good", "spark", "Your first confirmed act of good", acts.length, 1],
    ["act-10", "10X", "Good Habit", "shine", "10 confirmed acts of good", acts.length, 10],
    ["commit-30", "30D", "Committed", "shine", "An ongoing commitment of 30 days or more", longest, 30],
    ["commit-365", "1YR", "All In", "glow", "An ongoing commitment that lasts a year", longest, 365],
    ["foster-1", "FOSTER", "Foster Hero", "cause", "Foster an animal", fosters, 1],
    ["foster-5", "5 PAWS", "Foster Family", "glow", "Foster 5 animals", fosters, 5],
    ["rescue-1", "RESCUE", "Rescue Ranger", "cause", "Rescue or transport an animal", rescues, 1],
  ];
  for (const [c, label, name, tier, how, have, need] of actBadges) out.push({ code: c, group: "Acts of good", label, name, tier, how, earned: have >= need, progress: Math.min(1, have / need) });

  // Consistency: longest run of months in a row with verified service
  const months = [...new Set(v.map((e) => e.date.slice(0, 7)))].sort();
  let best = 0, run = 0, prev = null;
  for (const m of months) {
    const [y, mo] = m.split("-").map(Number);
    const p = prev ? prev.split("-").map(Number) : null;
    run = p && (y * 12 + mo) - (p[0] * 12 + p[1]) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = m;
  }
  for (const [n, label, name] of [[3, "3MO", "Show Up"], [6, "6MO", "Steady"], [12, "12MO", "Every Month"]]) out.push({ code: `streak-${n}`, group: "Consistency", label, name, tier: "streak", how: `Serve ${n} months in a row`, earned: best >= n, progress: Math.min(1, best / n) });
  const weekends = v.filter((e) => [0, 6].includes(new Date(e.date + "T12:00:00Z").getUTCDay())).length;
  out.push({ code: "weekend-10", group: "Consistency", label: "SAT", name: "Weekend Warrior", tier: "streak", how: "10 weekend shifts", earned: weekends >= 10, progress: Math.min(1, weekends / 10) });

  // Skills-based projects
  const proHours = v.filter((e) => e.project_id).reduce((n, e) => n + Number(e.hours), 0);
  const doneProjects = (projects || []).filter((p) => p.status === "completed").length;
  for (const [c, label, name, tier, how, have, need] of [
    ["skills-10", "PRO", "Skills for Good", "spark", "10 confirmed hours on skills projects", proHours, 10],
    ["skills-50", "PRO 50", "Pro Bono Pro", "glow", "50 confirmed hours on skills projects", proHours, 50],
    ["project-1", "DONE", "Project Complete", "shine", "Finish a skills project", doneProjects, 1],
    ["project-3", "3 DONE", "Go-To Expert", "glow", "Finish 3 skills projects", doneProjects, 3],
  ]) out.push({ code: c, group: "Skills projects", label, name, tier, how, earned: have >= need, progress: Math.min(1, have / need) });

  const days = new Set(v.map((e) => specialDay(e.date)).filter(Boolean));
  for (const [k, [label, name, how]] of Object.entries(DAYS)) out.push({ code: `day-${k}`, group: "Days of Service", label, name, tier: "day", how, earned: days.has(k), progress: days.has(k) ? 1 : 0 });
  return { total, badges: out, earnedCount: out.filter((b) => b.earned).length };
}

/** Group badges from approved hours. */
export function groupBadges(totalHours, members, activeIds) {
  const out = [500, 1000, 5000].map((n) => ({ code: `group-${n}`, label: n >= 1000 ? `${n / 1000}K` : String(n), name: `Chapter ${n >= 1000 ? n / 1000 + "K" : n}`, how: `Your group logs ${n.toLocaleString("en-US")} hours`, earned: totalHours >= n, progress: Math.min(1, totalHours / n) }));
  const full = members > 0 && activeIds >= members;
  out.push({ code: "group-full", label: "100%", name: "Full House", how: "Every member has approved hours", earned: full, progress: members ? Math.min(1, activeIds / members) : 0 });
  return out;
}

export const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
