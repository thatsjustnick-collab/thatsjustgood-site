// Good Points: the Hub's rewards program, built like an airline program.
// - Status points start over every January 1. Your status (Spark, Shine, Glow, Legend) comes from them,
//   and status you earn in a year lasts through the end of the next year.
// - Lifetime points never reset. Lifetime levels lock in a minimum status for life.
// Everything is computed from activity, so it can't drift or be bought.
// Confirmed activity earns full points; self-reported activity earns half until someone confirms it.
import { isVerified, personalBadges } from "./badges.mjs";

export const POINT_RULES = [
  ["Each confirmed hour", 10],
  ["Each confirmed act of good", 25],
  ["Each week of an ongoing commitment, like fostering", 10],
  ["Adding a photo to an activity", 5],
  ["Finishing a skills project", 100],
  ["Every badge you earn", 50],
  ["Every month in a row you serve, starting with month 3", 50],
  ["Finishing the monthly challenge", 100],
];
export const SELF_REPORTED_SHARE = 0.5;

// Yearly status. bonus = extra points on activity while you hold that status.
export const STATUS = [
  { name: "Spark", min: 0, bonus: 0, perks: ["Earn points, badges and challenges"] },
  { name: "Shine", min: 500, bonus: 0.1, perks: ["10% bonus points on activity", "Early sign-up for That's Just Good events"] },
  { name: "Glow", min: 2000, bonus: 0.25, perks: ["25% bonus points on activity", "Early sign-up for events", "VIP spots at community events"] },
  { name: "Legend", min: 5000, bonus: 0.5, perks: ["50% bonus points on activity", "Everything in Glow", "An invitation to the yearly Legends celebration"] },
];
// Lifetime levels never expire and guarantee at least this status every year.
export const LIFETIME = [
  { name: "Lifetime Shine", min: 10000, floor: "Shine" },
  { name: "Lifetime Glow", min: 25000, floor: "Glow" },
  { name: "Lifetime Legend", min: 50000, floor: "Legend" },
];
export const LEVELS = STATUS; // older name, kept for callers

// One challenge per month. goal = activities logged that month; cause or kind narrows it when set.
export const CHALLENGES = {
  "01": { title: "MLK Day of Service", how: "Log 3 activities in January", goal: 3 },
  "02": { title: "Kindness Month", how: "Log 3 acts of good in February", goal: 3, kind: "act" },
  "03": { title: "Feed the Need", how: "Log 2 activities fighting hunger in March", goal: 2, cause: "hunger" },
  "04": { title: "Earth Month", how: "Log 2 activities for the environment in April", goal: 2, cause: "environment" },
  "05": { title: "Paws for a Cause", how: "Log 2 activities helping animals in May", goal: 2, cause: "animals" },
  "06": { title: "Summer Kickoff", how: "Log 4 activities in June", goal: 4 },
  "07": { title: "Kids First", how: "Log 2 activities helping kids in July", goal: 2, cause: "kids" },
  "08": { title: "Back to School", how: "Log 2 activities for education in August", goal: 2, cause: "education" },
  "09": { title: "Day of Service Month", how: "Log 3 activities in September", goal: 3 },
  "10": { title: "Good Neighbors", how: "Log 2 activities helping seniors or housing in October", goal: 2, cause: ["seniors", "housing"] },
  "11": { title: "Gratitude Month", how: "Log 3 activities in November", goal: 3 },
  "12": { title: "Holiday Helper", how: "Log 4 activities in December", goal: 4 },
};
export const challengeFor = (month) => ({ month, ...CHALLENGES[month.slice(5, 7)] });

const live = (e) => e.status !== "declined";
const fits = (c, e) => (!c.kind || e.kind === c.kind) && (!c.cause || [].concat(c.cause).includes(e.cause));
const todayStr = () => new Date().toISOString().slice(0, 10);
const rank = (name) => STATUS.findIndex((s) => s.name === name);
const tierFor = (pts) => STATUS.reduce((t, s) => (pts >= s.min ? s : t), STATUS[0]);
const higher = (a, b) => (rank(a.name) >= rank(b.name) ? a : b);
const hasPhoto = (e) => (Array.isArray(e.photo_urls) && e.photo_urls.length) || e.photo_url;

/** Weeks of an ongoing commitment that fall inside one year (or all of it when year is null). */
function weeksIn(e, year, until = todayStr()) {
  const end = e.end_date || until;
  const from = year && e.date < `${year}-01-01` ? `${year}-01-01` : e.date;
  const to = year && end > `${year}-12-31` ? `${year}-12-31` : end;
  if (to < from) return 0;
  return Math.floor((Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1) / 7);
}

/** Points for one activity in a year, before any status bonus. */
export function entryPoints(e, year = null) {
  if (!live(e)) return 0;
  const inYear = !year || e.date.startsWith(String(year));
  let base = inYear ? Number(e.hours) * 10 + (e.kind === "act" ? 25 : 0) : 0;
  if (e.kind === "ongoing") base += Math.min(52, weeksIn(e, year)) * 10;
  const share = isVerified(e) ? 1 : SELF_REPORTED_SHARE;
  return Math.round(base * share) + (inYear && hasPhoto(e) ? 5 : 0);
}

function challengeProgress(entries, month) {
  const c = challengeFor(month);
  const inMonth = entries.filter((e) => live(e) && e.date.startsWith(month) && fits(c, e));
  return { ...c, done: inMonth.length, confirmed: inMonth.filter(isVerified).length, complete: inMonth.filter(isVerified).length >= c.goal };
}

/** Streak bonus months: each confirmed month that is the 3rd or later in a row. */
function streakMonths(entries) {
  const months = [...new Set(entries.filter(isVerified).map((e) => e.date.slice(0, 7)))].sort();
  const out = [];
  let run = 0, prev = null;
  for (const m of months) {
    run = prev && nextMonth(prev) === m ? run + 1 : 1;
    if (run >= 3) out.push(m);
    prev = m;
  }
  return { months: out, run: prev && (prev === todayStr().slice(0, 7) || nextMonth(prev) === todayStr().slice(0, 7)) ? run : 0 };
}
function nextMonth(m) { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; }

/** Points and status for one calendar year. carry = status held coming into the year. */
function yearResult(entries, projects, year, carry) {
  const y = String(year), start = `${y}-01-01`, nextStart = `${year + 1}-01-01`;
  const relevant = entries.filter((e) => live(e) && (e.date.startsWith(y) || (e.kind === "ongoing" && e.date < start && (!e.end_date || e.end_date >= start))));
  let running = 0, bonus = 0, activity = 0;
  const items = [];
  for (const e of [...relevant].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const held = higher(carry, tierFor(running));
    const base = entryPoints(e, year);
    const extra = Math.round((base - (e.date.startsWith(y) && hasPhoto(e) ? 5 : 0)) * held.bonus);
    activity += base; bonus += extra; running += base + extra;
    if (e.date.startsWith(y)) items.push({ id: e.id, date: e.date, activity: e.activity, points: base + extra, bonus: extra, confirmed: isVerified(e) });
  }
  const before = (d) => entries.filter((e) => e.date < d);
  const doneBy = (d) => projects.filter((p) => p.status === "completed" && p.completed_on && p.completed_on < d);
  const had = personalBadges(before(start), doneBy(start)).earnedCount;
  const badgePts = Math.max(0, personalBadges(before(nextStart), doneBy(nextStart)).earnedCount - had) * 50;
  const projectPts = projects.filter((p) => p.status === "completed" && String(p.completed_on || "").startsWith(y)).length * 100;
  const streakPts = streakMonths(entries).months.filter((m) => m.startsWith(y)).length * 50;
  const months = [...new Set(entries.filter((e) => live(e) && e.date.startsWith(y)).map((e) => e.date.slice(0, 7)))];
  const challengePts = months.filter((m) => challengeProgress(entries, m).complete).length * 100;
  const points = activity + bonus + badgePts + projectPts + streakPts + challengePts;
  return { year, points, earned: tierFor(points), items, breakdown: { activity, status_bonus: bonus, badges: badgePts, projects: projectPts, streaks: streakPts, challenges: challengePts } };
}

/** The full picture for one person: this year's status, lifetime total, year-by-year history. */
export function pointsFor(entries, projects = [], { today = todayStr() } = {}) {
  const thisYear = Number(today.slice(0, 4));
  const years = entries.filter(live).map((e) => Number(e.date.slice(0, 4)));
  const first = years.length ? Math.min(...years, thisYear) : thisYear;
  const history = [];
  let lifetime = 0, carry = STATUS[0];
  for (let y = first; y <= thisYear; y++) {
    const life = LIFETIME.filter((l) => lifetime >= l.min).at(-1);
    const floor = life ? STATUS[rank(life.floor)] : STATUS[0];
    const r = yearResult(entries, projects, y, higher(carry, floor));
    lifetime += r.points;
    history.push(r);
    carry = r.earned; // status earned in a year holds through the next year
  }
  const cur = history.at(-1);
  const prev = history.at(-2);
  const lifeTier = LIFETIME.filter((l) => lifetime >= l.min).at(-1) || null;
  const candidates = [
    { tier: cur.earned, valid: `${thisYear + 1}-12-31`, why: `Earned in ${thisYear}` },
    ...(prev ? [{ tier: prev.earned, valid: `${thisYear}-12-31`, why: `Earned in ${thisYear - 1}` }] : []),
    ...(lifeTier ? [{ tier: STATUS[rank(lifeTier.floor)], valid: null, why: lifeTier.name }] : []),
  ];
  const best = candidates.reduce((a, b) => (rank(b.tier.name) > rank(a.tier.name) ? b : a));
  const nextStatus = STATUS[rank(cur.earned.name) + 1];
  const nextLife = LIFETIME.find((l) => lifetime < l.min);
  const unconfirmed = entries.filter((e) => live(e) && !isVerified(e) && e.date.startsWith(String(thisYear))).reduce((n, e) => n + (entryPoints({ ...e, status: "verified" }, thisYear) - entryPoints(e, thisYear)), 0);
  const streak = streakMonths(entries);
  return {
    status: { name: best.tier.name, bonus: best.tier.bonus, perks: best.tier.perks, valid_through: best.valid, why: best.why },
    year: {
      year: thisYear, points: cur.points, earned: cur.earned.name, breakdown: cur.breakdown,
      next: nextStatus ? { name: nextStatus.name, needed: nextStatus.min - cur.points, progress: (cur.points - cur.earned.min) / (nextStatus.min - cur.earned.min) } : null,
      resets_on: `${thisYear + 1}-01-01`,
    },
    lifetime: {
      points: lifetime, level: lifeTier?.name || null,
      next: nextLife ? { name: nextLife.name, needed: nextLife.min - lifetime, progress: lifetime / nextLife.min } : null,
    },
    history: history.map((h) => ({ year: h.year, points: h.points, status: h.earned.name })).reverse(),
    waiting_to_double: unconfirmed,
    streak_months: streak.run,
    challenge: challengeProgress(entries, today.slice(0, 7)),
    recent: [...cur.items].sort((a, z) => (a.date < z.date ? 1 : -1)).slice(0, 8),
    // Older fields some screens still read
    total: lifetime, this_month: cur.items.filter((x) => x.date.startsWith(today.slice(0, 7))).reduce((n, x) => n + x.points, 0),
  };
}

/** Points for a month (activity only, no status bonus), used for group leaderboards. */
export const monthPoints = (entries, month) => entries.filter((e) => live(e) && e.date.startsWith(month)).reduce((n, e) => n + entryPoints({ ...e, kind: e.kind === "ongoing" ? "hours" : e.kind }, Number(month.slice(0, 4))), 0);
