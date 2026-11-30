// The Learn section of My Impact Hub: Before the Line (interactive stories) and volunteer training.
import { table } from "./hubdata.mjs";
import { STORIES, storyById } from "./learn-stories.mjs";
import { MODULES, moduleById, PASS } from "./learn-modules.mjs";
import { simulate } from "./learn-engine.mjs";

const err = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? "").trim().slice(0, max);

async function rows(profileId) {
  return (await table("hub_learning")).list({ eq: { profile_id: profileId } });
}

/** Learning badges. They show on your profile but don't add status points. */
export function learningBadges(list) {
  const stories = new Set(list.filter((r) => r.item_type === "story").map((r) => r.item_id));
  const passed = new Set(list.filter((r) => r.item_type === "module" && r.passed).map((r) => r.item_id));
  const core = MODULES.filter((m) => m.core).map((m) => m.id);
  const b = (code, label, name, tier, how, have, need) => ({ code, group: "Learning", label, name, tier, how, earned: have >= need, progress: Math.min(1, have / need), points: false });
  return [
    b("btl-1", "LINE", "Before the Line", "spark", "Finish one Before the Line story", stories.size, 1),
    b("btl-all", "6 LIVES", "Walked Every Path", "glow", `Finish all ${STORIES.length} Before the Line stories`, stories.size, STORIES.length),
    b("train-1", "LEARN", "Learner", "spark", "Pass your first training", passed.size, 1),
    b("train-safety", "SAFE", "Safety Ready", "shine", "Pass all three safety trainings", core.filter((c) => passed.has(c)).length, core.length),
    b("train-all", "READY", "Fully Trained", "glow", `Pass all ${MODULES.length} trainings`, passed.size, MODULES.length),
  ];
}

export async function learnHome(profile, requiredByGroups = []) {
  const list = await rows(profile.id);
  const progress = { stories: {}, modules: {} };
  for (const r of list) {
    if (r.item_type === "story") progress.stories[r.item_id] = { tone: r.outcome?.tone, completed_at: r.completed_at };
    else progress.modules[r.item_id] = { score: r.score, passed: r.passed, completed_at: r.completed_at };
  }
  return {
    stories: STORIES.map(({ id, name, title, cause, who, goal }) => ({ id, name, title, cause, who, goal })),
    modules: MODULES.map(({ id, title, minutes, group, summary, core }) => ({ id, title, minutes, group, summary, core })),
    progress, required: requiredByGroups, badges: learningBadges(list),
  };
}

export function storyFor(id) {
  const s = storyById(id);
  if (!s) throw err("Story not found.", 404);
  return s;
}

async function save(profile, type, id, patch) {
  const T = await table("hub_learning");
  const existing = (await T.list({ eq: { profile_id: profile.id, item_type: type, item_id: id } }))[0];
  const row = { ...patch, completed_at: new Date().toISOString() };
  return existing ? T.update(existing.id, row) : T.insert({ profile_id: profile.id, item_type: type, item_id: id, ...row });
}

export async function finishStory(profile, id, f) {
  const story = storyFor(id);
  const choices = Array.isArray(f.choices) ? f.choices.map(String).slice(0, 60) : [];
  let outcome;
  try { outcome = simulate(story, choices); } catch (e) { throw err(e.message); }
  await save(profile, "story", id, { outcome, reflection: clean(f.reflection, 2000) || null, score: null, passed: true });
  return { outcome, why: story.why, actions: story.actions, reflect: story.reflect, name: story.name };
}

export async function saveReflection(profile, id, text) {
  storyFor(id);
  const T = await table("hub_learning");
  const r = (await T.list({ eq: { profile_id: profile.id, item_type: "story", item_id: id } }))[0];
  if (!r) throw err("Finish the story first.");
  return T.update(r.id, { reflection: clean(text, 2000) || null });
}

export function moduleFor(id) {
  const m = moduleById(id);
  if (!m) throw err("Training not found.", 404);
  // Answers stay on the server until you submit
  return { ...m, quiz: m.quiz.map(({ q, options }) => ({ q, options })) };
}

export async function gradeModule(profile, id, answers) {
  const m = moduleById(id);
  if (!m) throw err("Training not found.", 404);
  if (!Array.isArray(answers) || answers.length !== m.quiz.length) throw err("Answer every question.");
  const results = m.quiz.map((q, i) => ({ correct: Number(answers[i]) === q.answer, answer: q.answer, why: q.why }));
  const score = results.filter((r) => r.correct).length / m.quiz.length;
  const passed = score >= PASS;
  const prev = (await rows(profile.id)).find((r) => r.item_type === "module" && r.item_id === id);
  // Keep your best result
  if (!prev || score >= (prev.score || 0)) await save(profile, "module", id, { score, passed: passed || Boolean(prev?.passed) });
  return { score, passed, results, needed: PASS };
}

/** For group leaders: which members finished the trainings the group requires. */
export async function groupTraining(required, members, people) {
  if (!required?.length) return null;
  const T = await table("hub_learning");
  const out = [];
  for (const m of members) {
    const done = (await T.list({ eq: { profile_id: m.profile_id, item_type: "module" } })).filter((r) => r.passed).map((r) => r.item_id);
    out.push({ name: people[m.profile_id]?.name || "Member", done: required.filter((r) => done.includes(r)).length });
  }
  return { required: required.map((id) => ({ id, title: moduleById(id)?.title || id })), members: out, complete: out.filter((r) => r.done === required.length).length };
}

export const MODULE_IDS = MODULES.map((m) => m.id);
