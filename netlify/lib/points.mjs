// Good Points: the Hub's rewards program. Computed from activity, so it can't drift or be bought.
// Confirmed activity earns full points; self-reported activity earns half until someone confirms it.
import { isVerified, commitmentDays, personalBadges } from "./badges.mjs";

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

export const LEVELS = [
  { name: "Spark", min: 0 },
  { name: "Shine", min: 500 },
  { name: "Glow", min: 2000 },
  { name: "Legend", min: 5000 },
  { name: "Hall of Good", min: 10000 },
];

// One challenge per month. goal = activities logged that month; cause narrows it when set.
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

/** Points for one activity, plus whether they are full (confirmed) or half (self-reported). */
export function entryPoints(e) {
  if (!live(e)) return 0;
  let base = Number(e.hours) * 10;
  if (e.kind === "act") base += 25;
  if (e.kind === "ongoing") base += Math.min(52, Math.floor(commitmentDays(e) / 7)) * 10;
  const share = isVerified(e) ? 1 : SELF_REPORTED_SHARE;
  const photo = (Array.isArray(e.photo_urls) && e.photo_urls.length) || e.photo_url ? 5 : 0;
  return Math.round(base * share) + photo;
}

function challengeProgress(entries, month) {
  const c = challengeFor(month);
  const inMonth = entries.filter((e) => live(e) && e.date.startsWith(month) && fits(c, e));
  return { ...c, done: inMonth.length, confirmed: inMonth.filter(isVerified).length, complete: inMonth.filter(isVerified).length >= c.goal };
}

export function levelFor(total) {
  let i = 0;
  while (i + 1 < LEVELS.length && total >= LEVELS[i + 1].min) i++;
  const next = LEVELS[i + 1];
  return { name: LEVELS[i].name, index: i, next: next?.name || null, to_next: next ? next.min - total : 0, progress: next ? (total - LEVELS[i].min) / (next.min - LEVELS[i].min) : 1 };
}

/** The full points picture for one person. */
export function pointsFor(entries, projects = [], { month = new Date().toISOString().slice(0, 7) } = {}) {
  const items = entries.filter(live).map((e) => ({ id: e.id, date: e.date, activity: e.activity, points: entryPoints(e), confirmed: isVerified(e) }));
  const activity = items.reduce((n, x) => n + x.points, 0);
  const projectPts = projects.filter((p) => p.status === "completed").length * 100;
  const badgePts = personalBadges(entries, projects).earnedCount * 50;
  // Streak bonus from confirmed activity
  const months = [...new Set(entries.filter(isVerified).map((e) => e.date.slice(0, 7)))].sort();
  let streakPts = 0, run = 0, prev = null;
  for (const m of months) {
    const [y, mo] = m.split("-").map(Number);
    const expected = prev ? (prev[1] === 12 ? `${prev[0] + 1}-01` : `${prev[0]}-${String(prev[1] + 1).padStart(2, "0")}`) : null;
    run = expected === m ? run + 1 : 1;
    if (run >= 3) streakPts += 50;
    prev = [y, mo];
  }
  const allMonths = [...new Set(entries.filter(live).map((e) => e.date.slice(0, 7)))];
  const challengePts = allMonths.filter((m) => challengeProgress(entries, m).complete).length * 100;
  const total = activity + projectPts + badgePts + streakPts + challengePts;
  const thisMonth = items.filter((x) => x.date.startsWith(month)).reduce((n, x) => n + x.points, 0);
  const unconfirmed = entries.filter((e) => live(e) && !isVerified(e)).reduce((n, e) => n + (entryPoints({ ...e, status: "verified" }) - entryPoints(e)), 0);
  return {
    total, this_month: thisMonth, waiting_to_double: unconfirmed,
    level: levelFor(total),
    breakdown: { activity, projects: projectPts, badges: badgePts, streaks: streakPts, challenges: challengePts },
    streak_months: run && months.at(-1) >= previousMonth(month) ? run : 0,
    challenge: challengeProgress(entries, month),
    recent: items.sort((a, z) => (a.date < z.date ? 1 : -1)).slice(0, 8),
  };
}

function previousMonth(month) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Points for a month only (activity points), used for group leaderboards. */
export const monthPoints = (entries, month) => entries.filter((e) => live(e) && e.date.startsWith(month)).reduce((n, e) => n + entryPoints(e), 0);
