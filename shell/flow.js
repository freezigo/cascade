// Cascade — workflows: every rule the app follows, and nothing that talks to
// a network.
//
// PURE, like `offer.js` beside it. `flow.bridge.js` talks to Supabase and
// decides nothing; `check_flow.mjs` reads this file. The database half of the
// rules — which step opens when, what a loop does, the branch not taken — is
// `cascade_flow_settle` in `migrate_workflow.sql`, and it is stated THERE ONCE
// rather than here a second time. A phone does not work out readiness: it would
// need every person's step to do it, and it cannot read them. What this file
// owns is everything a phone CAN be right or wrong about on its own:
//
//   - whether a workflow someone built makes sense before it is saved
//   - which waits close a loop (the database is told; it never works it out)
//   - turning a template into a run, and a run back into a template
//   - turning a step that has reached this person into a task of his own
//   - what a row says about a workflow
//
// THE DESIGN, settled 2 Dec 2026, is at the top of `migrate_workflow.sql`.

const v = new URL(import.meta.url).search;
const { resolve } = await import(`./resolve.js${v}`);
const { shift } = await import(`./store.row.js${v}`);

// ------------------------------------------------------------------ columns
//
// BUILT FROM LISTS, NEVER FROM A SPREAD, for the reason `offer.js` gives:
// a field that only lives on the phone, sent to PostgREST, stops a queue.
// `check_flow.mjs` reads `migrate_workflow.sql` and holds these lists to the
// tables in BOTH directions.

export const FLOW_COLUMNS = [
  "id", "owner", "title", "steps",
  "created_at", "created_at_offset", "updated_at", "updated_at_offset",
];

export const RUN_COLUMNS = [
  "id", "owner", "owner_email", "title", "flow_id", "task_id",
  "state", "seq", "tz",
  "started_at", "started_at_offset", "closed_at", "closed_at_offset",
  "created_at", "created_at_offset", "updated_at", "updated_at_offset",
];

export const STEP_COLUMNS = [
  "id", "run_id", "key", "pos", "title", "doer_email",
  "need", "waits", "question", "answers", "loop_answer", "loop_limit",
  "cancel_rest", "due_base", "due_min", "delay_min",
  "box_x", "box_y", "repeat_unit", "repeat_day", "repeat_until", "repeat_until_step",
  "state", "round", "answer", "loop_count", "exhausted",
  "fin_seq", "overdue_seq", "overdue_round",
  "opened_at", "opened_at_offset", "starts_at", "starts_at_offset",
  "due_at", "due_at_offset", "done_at", "done_at_offset", "done_by",
  "run_title", "owner_email",
  "updated_at", "updated_at_offset",
];

/**
 * WHAT A STEP IS, AS ITS OWNER WRITES IT. The only step columns a phone ever
 * sends; the rest belong to the engine, and `cascade_step_guard` refuses any
 * write that touches them. `run_title` and `owner_email` are copied in by the
 * guard from the run, so they are not sent either.
 */
export const STEP_DEFINITION = [
  "key", "title", "doer_email",
  "need", "waits", "question", "answers", "loop_answer", "loop_limit",
  "cancel_rest", "due_base", "due_min", "delay_min",
  "box_x", "box_y", "repeat_unit", "repeat_day", "repeat_until", "repeat_until_step",
];

/**
 * WHAT THE OWNER MAY STILL CHANGE ON A STEP THAT HAS STARTED (session 167, his
 * answers). Its name, its doer, where its box sits, and when a repeat ends. The
 * rest is what the engine has already acted on.
 */
export const STARTED_EDITABLE = ["title", "doer_email", "box_x", "box_y", "repeat_until", "repeat_until_step"];

/** The run columns a phone writes when it makes a run. */
export const RUN_WRITTEN = [
  "id", "owner", "owner_email", "title", "flow_id", "task_id", "tz",
  "created_at", "updated_at",
];

/** The instants on each table, each stored beside its offset. */
export const INSTANTS = {
  flow: ["created_at", "updated_at"],
  run: ["started_at", "closed_at", "created_at", "updated_at"],
  step: ["opened_at", "starts_at", "due_at", "done_at", "updated_at"],
};

/** A record into a row: only the named fields, with each instant split. */
export function rowOf(record, fields, instants) {
  const row = {};
  for (const k of fields) if (k in (record ?? {})) row[k] = record[k];
  for (const f of instants ?? []) {
    if (!fields.includes(f)) continue;
    row[f] = record?.[f] || null;
    row[`${f}_offset`] = record?.[f] ? String(record[f]).slice(-6) : null;
  }
  return row;
}

/** A row back into a record: each instant re-expressed at its own offset. */
export function recordOf(row, instants) {
  const out = { ...row };
  for (const f of instants ?? []) {
    const at = row?.[f], off = row?.[`${f}_offset`];
    delete out[`${f}_offset`];
    out[f] = at && off ? shift(at, off) : at ? String(at) : "";
  }
  return out;
}

// --------------------------------------------------------------- vocabulary

export const RUN_STATES = ["waiting", "running", "done", "closed"];
export const STEP_STATES = ["waiting", "open", "done", "skipped", "cancelled"];
export const WAIT_ON = ["done", "overdue", "exhausted"];
export const DUE_BASES = ["none", "start", "open"];
export const REPEAT_UNITS = ["", "day", "week", "month"];

/** An address as every policy compares it. */
export const normalise = (text) => String(text ?? "").trim().toLowerCase();

const looksLikeEmail = (text) => /^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(normalise(text));

/** A fresh step with nothing in it but its key. */
export function blankStep(key) {
  return {
    key,
    title: "",
    doer_email: "",
    need: 0,
    waits: [],
    question: "",
    answers: [],
    loop_answer: "",
    loop_limit: 0,
    cancel_rest: false,
    due_base: "none",
    due_min: 0,
    delay_min: 0,
    box_x: 0,
    box_y: 0,
    repeat_unit: "",
    repeat_day: 0,
    repeat_until: null,
    repeat_until_step: "",
  };
}

/** The next unused key: `s1`, `s2`, … Keys never come back once used in a list. */
export function nextKey(steps) {
  let n = 0;
  for (const s of steps ?? []) {
    const m = /^s(\d+)$/.exec(String(s?.key ?? ""));
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `s${n + 1}`;
}

/** Only the definition, with every field present and of the right kind. */
export function definitionOf(step) {
  const s = { ...blankStep(String(step?.key ?? "")), ...(step ?? {}) };
  const out = {};
  for (const f of STEP_DEFINITION) out[f] = s[f];
  out.title = String(out.title ?? "").trim();
  out.doer_email = normalise(out.doer_email);
  out.need = Math.max(0, Math.trunc(Number(out.need) || 0));
  out.question = String(out.question ?? "").trim();
  out.answers = (Array.isArray(out.answers) ? out.answers : [])
    .map((a) => String(a ?? "").trim()).filter(Boolean);
  if (!out.question) out.answers = [];
  out.loop_answer = out.question ? String(out.loop_answer ?? "").trim() : "";
  out.loop_limit = out.loop_answer ? Math.max(0, Math.trunc(Number(out.loop_limit) || 0)) : 0;
  out.cancel_rest = Boolean(out.cancel_rest);
  out.due_base = DUE_BASES.includes(out.due_base) ? out.due_base : "none";
  out.due_min = out.due_base === "none" ? 0 : Math.max(0, Math.trunc(Number(out.due_min) || 0));
  out.delay_min = Math.max(0, Math.trunc(Number(out.delay_min) || 0));
  out.waits = (Array.isArray(out.waits) ? out.waits : []).map((w) => {
    const on = WAIT_ON.includes(w?.on) ? w.on : "done";
    const wait = { step: String(w?.step ?? ""), on };
    if (on === "done" && w?.answer) wait.answer = String(w.answer).trim();
    // THE ARROW'S CURVE, his answer: drawn by hand on the computer. Layout
    // only; the engine never reads it.
    const b = Array.isArray(w?.bend) ? w.bend.map((n) => Math.round(Number(n) || 0)) : null;
    if (b && b.length === 2 && (b[0] || b[1])) wait.bend = b;
    return wait;
  }).filter((w) => w.step);
  out.box_x = Math.round(Number(out.box_x) || 0);
  out.box_y = Math.round(Number(out.box_y) || 0);
  out.repeat_unit = REPEAT_UNITS.includes(out.repeat_unit) ? out.repeat_unit : "";
  out.repeat_day = out.repeat_unit && out.repeat_unit !== "day"
    ? Math.max(0, Math.min(31, Math.trunc(Number(out.repeat_day) || 0))) : 0;
  out.repeat_until = out.repeat_unit && /^\d{4}-\d{2}-\d{2}$/.test(String(out.repeat_until ?? ""))
    ? String(out.repeat_until) : null;
  out.repeat_until_step = out.repeat_unit ? String(out.repeat_until_step ?? "") : "";
  // A REPEAT TAKES ITS DATES FROM ITS SCHEDULE, so a due rule on it would be a
  // second date disagreeing with the first.
  if (out.repeat_unit) { out.due_base = "none"; out.due_min = 0; }
  return out;
}

/** Answers typed as one line: `Yes, No` → `["Yes", "No"]`. */
export function answersFrom(line) {
  const seen = new Set();
  const out = [];
  for (const part of String(line ?? "").split(",")) {
    const a = part.trim();
    if (a && !seen.has(a.toLowerCase())) { seen.add(a.toLowerCase()); out.push(a); }
  }
  return out;
}

// -------------------------------------------------------------------- loops

/** Each step's dependents: an edge X → Y for every wait Y has on X. */
function dependents(steps) {
  const out = new Map(steps.map((s) => [s.key, []]));
  for (const y of steps) {
    for (const w of y.waits ?? []) if (out.has(w.step)) out.get(w.step).push(y.key);
  }
  return out;
}

function reaches(graph, from, to) {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    for (const next of graph.get(at) ?? []) {
      if (next === to) return true;
      if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  return false;
}

/**
 * WHICH WAITS CLOSE A LOOP, so the database can tell a loop coming round from
 * an OR arriving late.
 *
 * Y waits on X, and X can be reached from Y by following "is waited on by":
 * that wait is part of a circle, and it is the only kind of wait that may set a
 * step off a second time. Every other wait is spent once the step has run.
 * Stated here and handed in as `cycle: true`, because the database does not
 * walk graphs and should not have to learn to.
 */
export function markCycles(steps) {
  const defs = steps.map(definitionOf);
  const graph = dependents(defs);
  return defs.map((y) => ({
    ...y,
    waits: y.waits.map((w) => (reaches(graph, y.key, w.step) ? { ...w, cycle: true } : w)),
  }));
}

/** Groups of steps that wait on each other in a circle (Tarjan's walk). */
function circles(steps) {
  const graph = dependents(steps);
  let index = 0;
  const idx = new Map(), low = new Map(), on = new Set(), stack = [];
  const out = [];
  const visit = (k) => {
    idx.set(k, index); low.set(k, index); index++;
    stack.push(k); on.add(k);
    for (const n of graph.get(k) ?? []) {
      if (!idx.has(n)) { visit(n); low.set(k, Math.min(low.get(k), low.get(n))); }
      else if (on.has(n)) low.set(k, Math.min(low.get(k), idx.get(n)));
    }
    if (low.get(k) === idx.get(k)) {
      const group = [];
      let n;
      do { n = stack.pop(); on.delete(n); group.push(n); } while (n !== k);
      if (group.length > 1) out.push(group);
    }
  };
  for (const s of steps) if (!idx.has(s.key)) visit(s.key);
  return out;
}

// --------------------------------------------------------------- validation

/**
 * EVERYTHING WRONG WITH A WORKFLOW, as sentences a person can act on, before it
 * is saved. Empty means it is fine.
 *
 * Refused here rather than discovered in a run, because a run that cannot
 * finish sits on somebody's list for ever and the person who could fix it is
 * the one building it now.
 */
export function problemsIn(stepsIn) {
  const steps = (stepsIn ?? []).map(definitionOf);
  const out = [];
  if (!steps.length) return ["A workflow needs at least one step."];

  const byKey = new Map();
  const name = (s, i) => (s.title ? `"${s.title}"` : `Step ${i + 1}`);
  steps.forEach((s, i) => {
    if (byKey.has(s.key)) out.push(`${name(s, i)} has the same key as another step.`);
    byKey.set(s.key, { s, i });
  });

  steps.forEach((s, i) => {
    const who = name(s, i);
    if (!s.title) out.push(`Step ${i + 1} needs a title.`);
    if (s.doer_email && !looksLikeEmail(s.doer_email)) {
      out.push(`${who}: "${s.doer_email}" does not look like an email address.`);
    }
    if (s.question && s.answers.length < 2) {
      out.push(`${who} asks a question, so it needs at least two answers.`);
    }
    if (s.loop_answer) {
      if (!s.answers.includes(s.loop_answer)) {
        out.push(`${who} goes back on "${s.loop_answer}", which is not one of its answers.`);
      }
      if (s.loop_limit < 1) out.push(`${who} goes back, so say how many times it may.`);
      // HIS ANSWER: when the limit is reached it goes to a step named in the
      // template. That step is the one waiting on "limit reached".
      const exit = steps.some((y) => y.waits.some((w) => w.step === s.key && w.on === "exhausted"));
      if (!exit) {
        out.push(`${who} can go back, so one step must start when its limit is reached.`);
      }
    }
    const seen = new Set();
    for (const w of s.waits) {
      const x = byKey.get(w.step)?.s;
      if (w.step === s.key) { out.push(`${who} cannot wait on itself.`); continue; }
      if (!x) { out.push(`${who} waits on a step that is not in this workflow.`); continue; }
      const xi = byKey.get(w.step).i;
      const sig = `${w.step}|${w.on}|${w.answer ?? ""}`;
      if (seen.has(sig)) out.push(`${who} waits on ${name(x, xi)} twice in the same way.`);
      seen.add(sig);
      if (w.answer && !x.answers.includes(w.answer)) {
        out.push(`${who} waits for "${w.answer}" from ${name(x, xi)}, which does not offer that answer.`);
      }
      if (w.on === "exhausted" && !x.loop_answer) {
        out.push(`${who} waits for ${name(x, xi)} to reach its limit, but that step never goes back.`);
      }
      if (w.on === "overdue" && x.due_base === "none") {
        out.push(`${who} starts when ${name(x, xi)} is overdue, so ${name(x, xi)} needs a due date.`);
      }
    }
    if (s.need > s.waits.length) {
      out.push(`${who} needs ${s.need} of ${s.waits.length} steps, which can never happen.`);
    }
    if (s.repeat_unit) {
      if (s.question) out.push(`${who} repeats, so it cannot ask a question.`);
      if (s.repeat_unit === "week" && !(s.repeat_day >= 1 && s.repeat_day <= 7)) {
        out.push(`${who} repeats every week, so pick the day.`);
      }
      if (s.repeat_unit === "month" && !(s.repeat_day >= 1 && s.repeat_day <= 31)) {
        out.push(`${who} repeats every month, so pick the date.`);
      }
      const until = s.repeat_until_step;
      if (until) {
        const u = byKey.get(until);
        if (until === s.key) out.push(`${who} cannot stop when it is itself done.`);
        else if (!u) out.push(`${who} stops when a step is done that is not in this workflow.`);
        else if (reaches(dependents(steps), s.key, until)) {
          out.push(`${who} stops when ${name(u.s, u.i)} is done, but ${name(u.s, u.i)} only starts after ${who} ends.`);
        }
      }
    }
    for (const w of s.waits) {
      const x = byKey.get(w.step)?.s;
      if (x?.repeat_unit && w.on === "overdue") {
        out.push(`${who} starts when ${name(x, byKey.get(w.step).i)} is late, but a repeating step is never late as a whole.`);
      }
    }
  });

  // A CIRCLE IS ALLOWED ONLY WHERE A QUESTION CAN BREAK IT, and only on the
  // answer that is counted (17 Aug, kept): somewhere in the circle a step must
  // wait on another step's going-back answer. Anything else goes round for ever.
  for (const group of circles(steps)) {
    const inside = new Set(group);
    const broken = steps.some((y) => inside.has(y.key) && y.waits.some((w) => {
      if (!inside.has(w.step)) return false;
      const x = byKey.get(w.step)?.s;
      return x && x.loop_answer && w.answer === x.loop_answer;
    }));
    if (!broken) {
      const names = group.map((k) => name(byKey.get(k).s, byKey.get(k).i)).join(", ");
      out.push(`${names} wait on each other in a circle. A circle needs a question that goes back a set number of times.`);
    }
  }

  // SOMETHING MUST BE ABLE TO START. A workflow where every step waits on
  // another can never begin.
  if (!steps.some((s) => s.waits.length === 0)) {
    out.push("Every step waits on another, so nothing can start. Leave at least one step with nothing before it.");
  }
  return out;
}

// --------------------------------------------------------- template ↔ run

/** A template ready to be written. */
export function makeFlow({ id, owner, title, steps, now }) {
  return {
    id,
    owner,
    title: String(title ?? "").trim(),
    steps: (steps ?? []).map(definitionOf),
    created_at: now,
    updated_at: now,
  };
}

/** The offset part of a local instant: `+05:30`. */
export const offsetOf = (iso) => String(iso ?? "").slice(-6);

/**
 * A RUN AND ITS STEPS, COPIED FROM A LIST OF STEPS, his answer: a run copies
 * its template and never stays linked. `ids` makes one fresh id per step.
 */
export function makeRun({ id, owner, ownerEmail, title, flowId, taskId, steps, now, ids }) {
  const run = {
    id,
    owner,
    owner_email: normalise(ownerEmail),
    title: String(title ?? "").trim(),
    flow_id: flowId ?? null,
    task_id: taskId,
    tz: offsetOf(now),
    state: "waiting",
    seq: 0,
    started_at: "",
    closed_at: "",
    created_at: now,
    updated_at: now,
  };
  const rows = markCycles(steps).map((s, i) => ({
    ...s,
    id: ids(),
    run_id: id,
    pos: i + 1,
    updated_at: now,
  }));
  return { run, steps: rows };
}

/** His answer: the run owner may save a run as a template of his own. */
export function flowFromRun(run, steps, { id, owner, now, title }) {
  const ordered = [...(steps ?? [])].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
  return makeFlow({ id, owner, title: title ?? run?.title, steps: ordered, now });
}

/**
 * WHAT AN EDIT OF A RUNNING RUN SENDS, step by step.
 *
 * A step that has started or finished keeps what it is apart from its title and
 * its doer: changing the waits of a step that has already run would rewrite
 * history the engine has already acted on. A waiting step may change entirely.
 * New steps are added; waiting steps that were taken out are removed.
 */
export function editPlan(before, after, { runId, now, ids }) {
  const was = new Map((before ?? []).map((s) => [s.key, s]));
  const marked = markCycles(after);
  const add = [], change = [], remove = [];
  marked.forEach((s, i) => {
    const old = was.get(s.key);
    if (!old) { add.push({ ...s, id: ids(), run_id: runId, pos: i + 1, updated_at: now }); return; }
    const moved = old.state !== "waiting";
    const next = moved ? { ...definitionOf(old), ...pick(s, STARTED_EDITABLE) } : s;
    // A started step keeps the arrows into it, which the engine has already
    // acted on, but takes the curves drawn on them now.
    next.waits = moved ? bendsFrom(old.waits, s.waits) : s.waits;
    if (sameDefinition(old, next) && (old.pos ?? 0) === i + 1) return;
    change.push({ ...next, id: old.id, run_id: runId, pos: i + 1, updated_at: now });
  });
  const kept = new Set(marked.map((s) => s.key));
  for (const old of before ?? []) {
    if (!kept.has(old.key)) remove.push(old);
  }
  // HIS ANSWER: A STEP IN PROGRESS MAY BE TAKEN OUT, and goes at once; its
  // doer is told. It is cancelled rather than deleted, because it happened.
  // A finished step is history and stays.
  const cancel = remove.filter((s) => s.state === "open");
  const refused = remove.filter((s) => !["waiting", "skipped", "open"].includes(s.state));
  return {
    add, change, cancel, refused,
    remove: remove.filter((s) => s.state === "waiting" || s.state === "skipped"),
  };
}

/** The arrows a started step had, each with the curve the new drawing gives it. */
function bendsFrom(oldWaits, newWaits) {
  const sig = (w) => `${w.step}|${w.on}|${w.answer ?? ""}`;
  const curve = new Map((newWaits ?? []).map((w) => [sig(w), w.bend]));
  return (oldWaits ?? []).map((w) => {
    const out = { ...w };
    delete out.bend;
    const b = curve.get(sig(w));
    if (b) out.bend = b;
    return out;
  });
}

function sameDefinition(a, b) {
  const x = definitionOf(a), y = definitionOf(b);
  return STEP_DEFINITION.every((f) => JSON.stringify(x[f]) === JSON.stringify(y[f]))
    && JSON.stringify(a.waits ?? []) === JSON.stringify(b.waits ?? []);
}

function pick(record, fields) {
  const out = {};
  for (const f of fields) out[f] = record?.[f];
  return out;
}

// ---------------------------------------------------------- steps and tasks

/** Who does this step: the named doer, or the run's owner when none is named. */
export function doerOf(step) {
  return normalise(step?.doer_email) || normalise(step?.owner_email);
}

/**
 * THE TASK ID FOR ONE ROUND OF ONE STEP, DERIVED rather than minted, for the
 * reason `acceptedId` gives in `offer.js`: two devices taking the same step at
 * once compute the same id, so newest-wins collapses them instead of keeping
 * two. The round is in the seed because a step inside a loop is a new piece of
 * work each time round.
 */
export function stepTaskId(stepId, round) {
  const seed = `step:${stepId}:${round}`;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 + seed.charCodeAt(i) * (i + 1), 2654435761) >>> 0;
  }
  const hex = (n) => n.toString(16).padStart(8, "0");
  const a = hex(h1), b = hex(h2);
  const c = hex((h1 ^ 0x9e3779b9) >>> 0), d = hex((h2 ^ 0x7f4a7c15) >>> 0);
  return `${a}-${b.slice(0, 4)}-7${b.slice(5, 8)}-8${c.slice(1, 4)}-${c.slice(4)}${d}`;
}

/** Whether a step has started for this person and is his to do now. */
export function isMineNow(step, me, now) {
  if (!step || step.state !== "open") return false;
  if (doerOf(step) !== normalise(me)) return false;
  // A TIMER (`delay_min`) holds it back until its start. Compared as instants.
  if (step.starts_at && Date.parse(step.starts_at) > Date.parse(now)) return false;
  return true;
}

/**
 * IS THIS SENDER SOMEBODY HE KNOWS (settled 2 Dec: automatic only from people
 * already known, a hand-off-style Take from anybody else).
 *
 * Known is: himself; anybody he has exchanged a hand-off with; anybody whose
 * name he has written on this phone or whose step he has taken before (taking
 * one writes the card); or anybody a task on this account already came from as
 * a workflow step, which carries the answer to a second phone.
 */
export function knownSender(email, { me, offers, contacts, tasks, steps }) {
  const them = normalise(email);
  if (!them) return false;
  if (them === normalise(me)) return true;
  if ((contacts ?? []).some((c) => normalise(c?.email) === them)) return true;
  if ((offers ?? []).some((o) => {
    const f = normalise(o?.from_email), t = normalise(o?.to_email);
    return (f === them && t === normalise(me)) || (t === them && f === normalise(me));
  })) return true;
  const fromThem = new Set((steps ?? []).filter((s) => normalise(s.owner_email) === them).map((s) => s.id));
  return (tasks ?? []).some((t) => t?.step_id && fromThem.has(t.step_id));
}

/** End of the local day `now` falls on, as a local instant. */
export function endOfDay(now) {
  return `${String(now).slice(0, 10)}T23:59:59${offsetOf(now)}`;
}

/**
 * THE TASK A STEP BECOMES ON ITS DOER'S LIST.
 *
 * Built the way `fromOffer` builds one, inventing the required fields rather
 * than trusting a row. The verb, the type and the duration come out of
 * `resolve()` reading the title, so a step reads exactly as the same words
 * typed would. The DATE does not: the step's date is a fact the run worked out,
 * so it is written as an exact time and never re-read from words. A step with
 * no date is due by the end of the day it arrives.
 */
export function fromStep(step, { now, config }) {
  const id = stepTaskId(step.id, step.round);
  const title = String(step.title ?? "").trim() || "(untitled step)";
  const said = resolve({
    typed_line: title,
    chip_spans: [], type_chip_tap: null, significance_tap: null,
    duration_tap: null, firmness_tap: null, notes_text: "",
    bound_task_id: null, row_action: null,
    now, new_id: id, config, existing_tasks: [],
  }).task;
  const dated = Boolean(step.due_at) && !step.repeat_unit;
  // A REPEATING STEP IS A REPEATING TASK, his answer ("a loop is a recurring
  // reminder"): first due on the next day its schedule names, then brought
  // back by the task's own recurrence every time a round is done.
  const due = dated ? shift(step.due_at, offsetOf(now))
    : step.repeat_unit ? endOfDay(firstRound(step, now)) : endOfDay(now);
  return {
    id,
    raw_text: title,
    chip_spans: [],
    config_version: config.version,
    title,
    // The title is kept exactly as its owner wrote it, so `normalised` follows
    // the title and not whatever `resolve()` took out of it.
    normalised: said.title === title ? said.normalised : title.toLowerCase().replace(/\s+/g, " "),
    verb_phrase: said.verb_phrase ?? "",
    action_verb: said.action_verb ?? "",
    commitment_type: said.commitment_type ?? "action",
    type_source: said.type_source ?? "verb",
    context: said.context ?? "anywhere",
    significance: Number(said.significance ?? 30),
    est_duration_min: Number(said.est_duration_min) > 0 ? Number(said.est_duration_min) : 15,
    duration_source: said.duration_source ?? "default",
    date_phrase: "",
    date_spans: [],
    date_hedge: "",
    date_marker: "",
    date_precision: dated ? "time" : "day",
    date_anchor: dated ? "point" : "end",
    date_firmness: "normal",
    has_time: dated,
    due_at: due,
    earliest_start: "",
    task_state: "ready",
    archived: false,
    pinned: false,
    notes: "",
    recurrence: step.repeat_unit ? { every: 1, unit: step.repeat_unit } : null,
    alarm_type: "none",
    alarm_lead_min: null,
    alarm_snoozed_until: "",
    alarm_unanswered_at: "",
    reminder_fatigue: 0,
    blocked: false,
    blocker_reason: "",
    blocker_ref: "",
    project_id: null,
    push_count: 0,
    first_due_at: "",
    spawned_from: null,
    calendar_uid: "",
    calendar_detached: false,
    offer_id: "",
    // WHICH STEP THIS IS. Finishing the task finishes the step, and this is
    // the only thread between them.
    step_id: String(step.id),
    created_at: now,
    updated_at: now,
    closed_at: "",
  };
}

/**
 * THE FIRST DAY A REPEAT COMES ROUND, as a local instant at midday, from
 * `now`: today for every day; the next named weekday (today included) for a
 * week; the next named date (today included) for a month, moved back to the
 * month's last day when the month is shorter.
 */
export function firstRound(step, now) {
  const off = offsetOf(now);
  const [y, m, d] = String(now).slice(0, 10).split("-").map(Number);
  const day = (yy, mm, dd) => `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}T12:00:00${off}`;
  if (step.repeat_unit === "week") {
    const wd = ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; // 1 Monday .. 7 Sunday
    const ahead = ((Number(step.repeat_day) || 1) - wd + 7) % 7;
    const t = new Date(Date.UTC(y, m - 1, d + ahead));
    return day(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  if (step.repeat_unit === "month") {
    const want = Number(step.repeat_day) || 1;
    const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    let yy = y, mm = m;
    if (Math.min(want, last(yy, mm)) < d) { mm += 1; if (mm > 12) { mm = 1; yy += 1; } }
    return day(yy, mm, Math.min(want, last(yy, mm)));
  }
  return day(y, m, d);
}

/** The open task on this account for one step, whichever round it is from. */
export function taskForStep(step, tasks) {
  return (tasks ?? []).find((t) => t?.id === stepTaskId(step.id, step.round)) ?? null;
}

/**
 * WHAT TO DO ON THIS PHONE AFTER A PULL. The whole of the doer's half, decided
 * here so the bridge only does what it is told.
 *
 *   take     a step has reached him and no task exists for it yet
 *   hold     it has reached him from somebody he does not know: shown, not added
 *   remove   his open task for a step that is no longer his (the run was given
 *            away and the step went with it, or its doer was changed)
 *   cancel   his open task for a step the run cancelled or skipped
 *   finish   his open task for a step another device of his already finished
 *
 * `complete` says the pull read everything; without it nothing is removed,
 * because a step missing from a failed pull is not a step that went away.
 */
export function plan({ steps, tasks, me, now, known, complete }) {
  const out = { take: [], hold: [], remove: [], cancel: [], finish: [], retitle: [] };
  const byId = new Map((steps ?? []).map((s) => [s.id, s]));
  const here = new Set((tasks ?? []).map((t) => t?.id));

  for (const s of steps ?? []) {
    if (!isMineNow(s, me, now)) continue;
    if (here.has(stepTaskId(s.id, s.round))) continue;
    if (known(s.owner_email)) out.take.push(s);
    else out.hold.push(s);
  }

  for (const t of tasks ?? []) {
    if (!t?.step_id || t.task_state !== "ready") continue;
    const s = byId.get(t.step_id);
    if (!s) { if (complete) out.remove.push(t); continue; }
    const thisRound = t.id === stepTaskId(s.id, s.round);
    if (s.state === "cancelled" || s.state === "skipped") { out.cancel.push(t); continue; }
    if (doerOf(s) !== normalise(me)) { out.remove.push(t); continue; }
    if (s.repeat_unit) {
      // EVERY ROUND OF A REPEAT IS A NEW TASK with the same step on it, so a
      // round that is not the first is not a stale one. When the repeat ends,
      // the round still open is no longer wanted: cancelled, not done, because
      // nobody did it.
      if (s.state === "done") { out.cancel.push(t); continue; }
    } else if (s.state === "done" || (!thisRound && s.state === "open")) { out.finish.push(t); continue; }
    // HIS ANSWER: THE OWNER MAY RENAME A STEP IN PROGRESS, and the doer's
    // task follows the name.
    if (s.state === "open" && s.title && t.title !== s.title) out.retitle.push({ task: t, title: s.title });
  }
  return out;
}

/**
 * WHAT HIS FINISHED TASKS OWE THE SERVER: a step to mark done, or a task to
 * open again because it was closed in a way a step cannot be.
 *
 *   report   a task he finished whose step is still open, this round
 *   reopen   a task he cancelled (the bin, or the lock screen's CANCEL) whose
 *            step is still open: his answer, a doer cannot decline
 *   ask      a task he finished from somewhere that could not ask the step's
 *            question (the lock screen): opened again, to be answered
 */
export function owed({ steps, tasks, answers }) {
  const out = { report: [], reopen: [], ask: [] };
  const byId = new Map((steps ?? []).map((s) => [s.id, s]));
  for (const t of tasks ?? []) {
    if (!t?.step_id) continue;
    if (t.task_state !== "done" && t.task_state !== "cancelled") continue;
    const s = byId.get(t.step_id);
    if (!s || s.state !== "open" || t.id !== stepTaskId(s.id, s.round)) continue;
    // A round of a repeat owes the server nothing: finishing or cancelling one
    // round does not end the repeat, which only its owner, its date or its
    // named step can do.
    if (s.repeat_unit) continue;
    if (t.task_state === "cancelled") { out.reopen.push(t); continue; }
    const answer = answers?.[t.id] ?? "";
    if (s.question && !(s.answers ?? []).includes(answer)) { out.ask.push(t); continue; }
    out.report.push({ task: t, step: s, answer: s.question ? answer : "" });
  }
  return out;
}

/** The run whose own task this is, if any. */
export function runOfTask(task, runs) {
  if (!task) return null;
  return (runs ?? []).find((r) => r.task_id === task.id) ?? null;
}

/** The step this task is, if it is one and the step can be seen. */
export function stepOfTask(task, steps) {
  if (!task?.step_id) return null;
  return (steps ?? []).find((s) => s.id === task.step_id) ?? null;
}

/** Steps of one run, in order. */
export function stepsOf(run, steps) {
  return (steps ?? []).filter((s) => s.run_id === run?.id)
    .sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
}

/**
 * WHAT THE OWNER'S ROW SAYS ABOUT HIS RUN. One line: who it is waiting on, and
 * whether that is late. His earlier answer: no Decline, so a stuck step must be
 * visible on the owner's row, because the owner is the only one who can fix it.
 */
export function runLabel(task, { runs, steps, me, labelFor, now }) {
  const run = runOfTask(task, runs);
  if (!run) return "";
  if (run.state === "waiting") return "Workflow · starts when it is accepted or started";
  if (run.state === "closed") return "Workflow closed";
  if (run.state === "done") return "";
  const open = stepsOf(run, steps).filter((s) => s.state === "open");
  if (!open.length) return "Workflow · moving";
  const name = (email) => (normalise(email) === normalise(me) ? "you" : (labelFor ? labelFor(email) : email));
  const parts = open.slice(0, 2).map((s) => `${name(doerOf(s))} (${s.title})`);
  const more = open.length > 2 ? ` +${open.length - 2}` : "";
  const late = open.filter((s) => s.due_at && Date.parse(s.due_at) < Date.parse(now));
  const tail = late.length ? ` · ${late.length === 1 ? "1 step" : `${late.length} steps`} overdue` : "";
  return `Waiting on ${parts.join(", ")}${more}${tail}`;
}

/**
 * WHAT A DOER'S ROW SAYS: the run's title, and nothing else about it. His
 * answer: a doer sees his own step and the run's title.
 */
export function stepLabel(task, steps) {
  const s = stepOfTask(task, steps);
  if (!s) return "";
  const q = s.question && s.state === "open" ? ` · asks: ${s.question}` : "";
  return `Step in ${s.run_title}${q}`;
}

/** Open steps of a run: the count a close would cancel. */
export function openCount(run, steps) {
  return stepsOf(run, steps).filter((s) => s.state === "open" || s.state === "waiting").length;
}

/** How a step reads on the run screen: its state in plain words. */
export function stepStateWord(step, now) {
  if (!step) return "";
  if (step.state === "open") {
    if (step.repeat_unit) return "repeating";
    if (step.starts_at && Date.parse(step.starts_at) > Date.parse(now)) return "starts later";
    if (step.due_at && Date.parse(step.due_at) < Date.parse(now)) return "overdue";
    return "in progress";
  }
  if (step.state === "done") return step.answer ? `done · ${step.answer}` : "done";
  return { waiting: "waiting", skipped: "skipped", cancelled: "cancelled" }[step.state] ?? step.state;
}

/** Minutes as a number and a unit, for the builder's two boxes. */
export function splitMinutes(min) {
  const m = Math.max(0, Math.trunc(Number(min) || 0));
  if (m && m % 1440 === 0) return { n: m / 1440, unit: "days" };
  if (m && m % 60 === 0) return { n: m / 60, unit: "hours" };
  return { n: m, unit: "minutes" };
}

export const UNIT_MIN = { minutes: 1, hours: 60, days: 1440 };

/** A wait read back as words, for the builder and the run screen. */
export function waitWords(wait, steps) {
  const x = (steps ?? []).find((s) => s.key === wait.step);
  const t = x?.title ? `"${x.title}"` : "a step";
  if (wait.on === "overdue") return `${t} is overdue`;
  if (wait.on === "exhausted") return `${t} reaches its limit`;
  if (wait.answer) return `${t} is answered ${wait.answer}`;
  return `${t} is done`;
}

// ------------------------------------------------------------------- canvas
//
// HIS ANSWERS, 5 Dec 2026: the builder is a canvas only; boxes are placed by
// hand; arrows curve where he drags them; only the computer edits the drawing.
// What follows is the part of that a check can hold: where a box goes when a
// workflow made before the canvas has no position, and what an arrow means.

export const BOX_W = 168;
export const BOX_H = 64;
const GAP_X = 72, GAP_Y = 36, EDGE = 40;

/**
 * POSITIONS FOR STEPS THAT HAVE NONE, laid out once, left to right by how
 * many steps come before each. Waits that close a loop are not counted, or a
 * loop would push its own start to the far right. Steps that already have a
 * position keep it.
 */
export function autoLayout(stepsIn) {
  const steps = markCycles(stepsIn ?? []);
  const placed = (s) => (Number(s.box_x) || 0) !== 0 || (Number(s.box_y) || 0) !== 0;
  if (steps.every(placed)) return stepsIn.map((s) => ({ ...s }));
  const col = new Map();
  const depth = (k, seen = new Set()) => {
    if (col.has(k)) return col.get(k);
    if (seen.has(k)) return 0;
    seen.add(k);
    const s = steps.find((x) => x.key === k);
    let d = 0;
    for (const w of s?.waits ?? []) {
      if (w.cycle) continue;
      if (steps.some((x) => x.key === w.step)) d = Math.max(d, depth(w.step, seen) + 1);
    }
    col.set(k, d);
    return d;
  };
  for (const s of steps) depth(s.key);
  const rows = new Map();
  return (stepsIn ?? []).map((s) => {
    if (placed(s)) return { ...s };
    const c = col.get(s.key) ?? 0;
    const r = rows.get(c) ?? 0;
    rows.set(c, r + 1);
    return { ...s, box_x: EDGE + c * (BOX_W + GAP_X), box_y: EDGE + r * (BOX_H + GAP_Y) };
  });
}

/** Every arrow on the canvas: one per wait, drawn from the step waited on. */
export function arrowsOf(steps) {
  const marked = markCycles(steps ?? []);
  const out = [];
  for (const y of marked) {
    y.waits.forEach((w, i) => out.push({
      from: w.step, to: y.key, index: i, on: w.on, answer: w.answer ?? "",
      bend: w.bend ?? null, cycle: Boolean(w.cycle),
    }));
  }
  return out;
}

/** What an arrow says, in the fewest words that are still true. */
export function arrowWords(arrow, steps) {
  if (arrow.on === "overdue") return "if late";
  if (arrow.on === "exhausted") return "limit reached";
  if (arrow.answer) {
    const x = (steps ?? []).find((s) => s.key === arrow.from);
    const back = arrow.cycle && x?.loop_answer === arrow.answer;
    return back ? `${arrow.answer} · back ≤${x.loop_limit}` : arrow.answer;
  }
  return "";
}

/** Would an arrow from `from` to `to` close a circle? Then it can only be a go-back. */
export function closesCircle(steps, from, to) {
  return from === to || reaches(dependents((steps ?? []).map(definitionOf)), to, from);
}

/**
 * HOW A REPEAT READS: "every month on the 7th, until 31 Mar or "Hire" is
 * done". With no end named, it runs until its owner stops it.
 */
export function repeatWords(step, steps) {
  if (!step?.repeat_unit) return "";
  const WD = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const nth = (n) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
  const every = step.repeat_unit === "day" ? "every day"
    : step.repeat_unit === "week" ? `every ${WD[step.repeat_day] || "week"}`
    : `every month on the ${nth(step.repeat_day || 1)}`;
  const ends = [];
  if (step.repeat_until) ends.push(step.repeat_until);
  const u = (steps ?? []).find((x) => x.key === step.repeat_until_step);
  if (u) ends.push(`"${u.title || "a step"}" is done`);
  return ends.length ? `${every}, until ${ends.join(" or ")}` : `${every}, until stopped`;
}
