// Cascade — what a person's own habits say about a new task (session 172).
//
// HIS ANSWER: learn from HABITS, not from past choices. Three habits, each read
// off fields the record already keeps and no screen shows:
//
//   pushed     `push_count`, how often tasks like this one get moved
//   late       a done task closed after the date it was first due
//   ignored    `reminder_fatigue`, alarms that rang out with nobody answering
//
// AND APPLIED TO BOTH, his answer: what the chat adds and what he types in the
// box. So the rule lives here, once, and both callers read it.
//
// WHAT IT CHANGES, AND ONLY THIS: a new task whose kind he habitually pushes or
// finishes late starts at High instead of Normal. Things that keep slipping
// are the things that need to sit higher, and High is the one lever on the
// order that is his to pull. A tap on Low/Normal/High always wins; an edit of
// a stored task is never touched. The ignored-alarm habit changes nothing on
// its own: it is told to the chat, which may suggest a longer lead.
//
// "TASKS LIKE THIS ONE" is the same verb (`call`, `pay`), or, for a verb the
// lexicon does not know, the same first word (`buy`, `visit`). Nothing finer:
// with six users and a few hundred tasks each, a finer key would never reach
// the minimum count and the rule would never fire.
//
// PURE. Imports nothing; `check_chat.mjs` reads it.

/**
 * The two lines past which a kind of task counts as slipping. Stated here
 * rather than in config because nothing else reads them and a config key is
 * a stored version for every change (`config.learning.min_samples` is read
 * from config, because it was put there first).
 */
export const SLIPPING = { push_avg: 1.5, late_rate: 0.5 };

const HIGH = 70;
const NORMAL = 30;

/** The bucket a task is counted in. Empty for a line with no words. */
export function habitKey(task) {
  const verb = String(task?.action_verb ?? "");
  if (verb && verb !== "other") return verb;
  const first = String(task?.normalised ?? task?.title ?? "").trim().toLowerCase().split(/\s+/)[0] ?? "";
  return first.replace(/[^a-z0-9]/g, "");
}

const dueOf = (t) => t?.first_due_at || t?.due_at || "";
const ms = (iso) => (iso ? Date.parse(iso) : NaN);

/**
 * Every kind of task he has, with its habits. Only dated tasks count: an idea
 * with no date cannot be pushed or late, and counting it would dilute both.
 */
export function habitsOf(all) {
  const out = new Map();
  for (const t of all ?? []) {
    if (!t || !dueOf(t)) continue;
    const key = habitKey(t);
    if (!key) continue;
    const h = out.get(key) ?? { key, n: 0, pushes: 0, done: 0, late: 0, alarmed: 0, ignored: 0 };
    h.n += 1;
    h.pushes += Number(t.push_count) || 0;
    if (t.task_state === "done" && t.closed_at) {
      h.done += 1;
      if (ms(t.closed_at) > ms(dueOf(t))) h.late += 1;
    }
    if (t.alarm_type === "on" || (Number(t.reminder_fatigue) || 0) > 0) {
      h.alarmed += 1;
      if ((Number(t.reminder_fatigue) || 0) > 0) h.ignored += 1;
    }
    out.set(key, h);
  }
  for (const h of out.values()) {
    h.avgPush = h.n ? h.pushes / h.n : 0;
    h.lateRate = h.done ? h.late / h.done : 0;
    h.ignoredRate = h.alarmed ? h.ignored / h.alarmed : 0;
  }
  return out;
}

const minOf = (config) => Number(config?.learning?.min_samples) || 5;
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * What the habits say about one new task, or null.
 *
 * @param task    what `resolve()` returned for the line, before any learning
 * @returns `{ significance, why }` or null when there is nothing to say
 */
export function learnedFor(task, habits, config) {
  const h = habits?.get?.(habitKey(task));
  if (!h || h.n < minOf(config)) return null;
  if ((Number(task?.significance) || NORMAL) >= HIGH) return null;
  const pushed = h.avgPush >= SLIPPING.push_avg;
  const late = h.done >= minOf(config) && h.lateRate >= SLIPPING.late_rate;
  if (!pushed && !late) return null;
  const why = pushed
    ? `you push "${h.key}" tasks ${round1(h.avgPush)} times on average`
    : `you finish ${Math.round(h.lateRate * 100)}% of "${h.key}" tasks late`;
  return { significance: HIGH, why: `High, because ${why}.` };
}

/**
 * The habits as plain sentences for the chat, strongest first. Only kinds with
 * enough tasks to mean something, and only the ones that say something.
 */
export function habitLines(habits, config, max = 12) {
  const min = minOf(config);
  const lines = [];
  for (const h of habits?.values?.() ?? []) {
    if (h.n < min) continue;
    const said = [];
    if (h.avgPush >= 1) said.push(`pushed ${round1(h.avgPush)} times on average`);
    if (h.done >= min && h.lateRate >= 0.3) said.push(`${Math.round(h.lateRate * 100)}% finished late`);
    if (h.alarmed >= min && h.ignoredRate >= 0.3) said.push(`${Math.round(h.ignoredRate * 100)}% of alarms unanswered`);
    if (!said.length) continue;
    lines.push({ weight: h.avgPush + h.lateRate + h.ignoredRate, text: `"${h.key}" tasks (${h.n}): ${said.join(", ")}` });
  }
  return lines.sort((a, b) => b.weight - a.weight).slice(0, max).map((l) => l.text);
}
