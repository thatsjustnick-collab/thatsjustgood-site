// Before the Line: the engine that plays a story. Shared by the server (to check results)
// and the browser (to play), so both always agree.
//
// A story has weeks. Each week: income arrives, then scenes (choices), then the week's food is used.
// Meters: money (dollars), food (days of meals at home), stress (0 to 10).
// At the end of each week, if food runs short, the household buys what it can afford (food_cost per day).
// Running out of food and money adds hungry days. A choice can't be made if it costs more money than you have.
// A choice can add to what you owe (owe: dollars), like a medical bill you can't pay yet.

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Does this scene apply, given the flags set so far? Checked as you reach it, so a choice earlier in a week can open a later scene. */
export const applies = (scene, flags) => (!scene.if || flags.has(scene.if)) && (!scene.unless || !flags.has(scene.unless));

/** The next scene in a week at or after position i, or null. */
export function nextScene(week, flags, i) {
  for (let k = i; k < week.scenes.length; k++) if (applies(week.scenes[k], flags)) return { scene: week.scenes[k], index: k };
  return null;
}

/** Can this choice be made right now? */
export function canChoose(state, c) {
  return !c.money || c.money > 0 || state.money + c.money >= 0;
}

/** Start a story. */
export function start(story) {
  return { money: story.start.money, food: story.start.food, stress: story.start.stress, hungry: 0, debt: 0, week: 0, flags: new Set(), log: [] };
}

/** Apply a week's income. */
export function payday(story, state, w) {
  for (const i of story.weeks[w].income || []) {
    state.money += i.money || 0;
    state.food += i.food || 0;
    state.log.push({ type: "income", week: w, label: i.label, money: i.money || 0, food: i.food || 0 });
  }
}

/** Apply one choice. */
export function choose(state, scene, c, w) {
  state.money += c.money || 0;
  state.food = Math.max(0, state.food + (c.food || 0));
  state.stress = clamp(state.stress + (c.stress || 0), 0, 10);
  state.debt += c.owe || 0;
  if (c.set) state.flags.add(c.set);
  state.log.push({ type: "choice", week: w, scene: scene.id, choice: c.id, label: c.label });
}

/** End of a week: the household eats. */
export function weekEnd(story, state, w) {
  const need = story.food_per_week ?? 7;
  // Short on food? Buy what the money left can cover, at the cheapest prices.
  let bought = 0, spent = 0;
  const cost = story.food_cost ?? 8;
  if (state.food < need && state.money > 0) {
    bought = Math.min(need - state.food, Math.floor(state.money / cost));
    spent = bought * cost;
    state.money -= spent; state.food += bought;
  }
  state.food -= need;
  let hungry = 0;
  if (state.food < 0) { hungry = -state.food; state.food = 0; state.hungry += hungry; state.stress = clamp(state.stress + 1, 0, 10); }
  state.log.push({ type: "week", week: w, ate: need, bought, spent, hungry });
}

/** Play a whole story from a list of choice ids, the way the server checks a result. */
export function simulate(story, choiceIds) {
  const s = start(story);
  const ids = [...choiceIds];
  story.weeks.forEach((week, w) => {
    payday(story, s, w);
    for (let n = nextScene(week, s.flags, 0); n; n = nextScene(week, s.flags, n.index + 1)) {
      const scene = n.scene;
      const id = ids.shift();
      const c = scene.choices.find((x) => x.id === id);
      if (!c) throw new Error("That story got out of order. Start again.");
      if (!canChoose(s, c)) throw new Error("That choice wasn't possible with the money left.");
      choose(s, scene, c, w);
    }
    weekEnd(story, s, w);
  });
  if (ids.length) throw new Error("That story got out of order. Start again.");
  return summarize(story, s);
}

/** What happened, in words. */
export function summarize(story, s) {
  const tone = s.hungry >= 5 ? "hard" : s.hungry > 0 || s.debt > 0 || s.stress >= 8 ? "close" : "made_it";
  return { money: s.money, food: s.food, stress: s.stress, hungry_days: s.hungry, owed: s.debt, flags: [...s.flags], tone, headline: story.endings[tone] };
}
