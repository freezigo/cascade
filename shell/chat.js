// Cascade — the chat's rules (session 172). PURE: imports nothing, writes
// nothing. `chat.bridge.js` talks to the server and the store; this decides.
//
// THE BOT NEVER WRITES. It answers with words and with ACTIONS (tool calls),
// and every action passes through here before anything happens:
//
//   - is it about a task that exists, in a state where it makes sense
//   - does it need a Yes first                      (his answers, 17 Dec)
//   - what one sentence says what it will do
//
// HIS ANSWERS ON WHAT NEEDS A YES: a single task and a repeat task save
// straight away; a workflow, a hand-off, a cancel and an erase are told first
// and wait for Yes. Changing, finishing and bringing back go straight through,
// and every action that ran can be undone from the chat.

export const IMPORTANCE = { low: 10, normal: 30, high: 70 };
export const FIRMNESS = ["normal", "soft", "hard"];
export const REPEAT_UNITS = ["minute", "hour", "day", "week", "month", "year"];

/** The actions the server offers the model. Kept in step with the edge function's tool list. */
export const KINDS = [
  "add_task", "change_task", "mark_done", "bring_back",
  "cancel_tasks", "delete_for_good", "give_task", "make_workflow", "undo_last",
];

const isOpen = (t) => t && t.task_state !== "done" && t.task_state !== "cancelled";
const isClosed = (t) => t && (t.task_state === "done" || t.task_state === "cancelled");
const q = (t) => `"${t?.title ?? "?"}"`;

// ------------------------------------------------------------------ context

/** One task as the model sees it. Short, because it travels on every message. */
export function brief(t, runs) {
  const out = {
    id: t.id,
    title: t.title,
    state: t.task_state,
    due: t.due_at || null,
    type: t.commitment_type,
    importance: t.significance >= 70 ? "high" : t.significance <= 10 ? "low" : "normal",
  };
  if (t.pinned) out.pinned = true;
  if (t.recurrence) out.repeat = `every ${t.recurrence.every} ${t.recurrence.unit}`;
  if (t.alarm_type === "on") out.alarm = true;
  if (t.push_count) out.pushed = t.push_count;
  if (t.step_id) out.workflow_step = true;
  if ((runs ?? []).some((r) => r.task_id === t.id && (r.state === "running" || r.state === "waiting"))) out.has_workflow = true;
  if (t.closed_at) out.closed = t.closed_at;
  return out;
}

/**
 * Everything the model is told about this person on one message: the clock,
 * the open tasks, the recently closed ones (so "bring back" and "undo" can
 * name them), their habits, the people they have worked with and their
 * templates. Their own data only: this is built on their phone from their
 * own store.
 */
export function contextFor({ all, runs, now, me, habits, people, flows, maxOpen = 150, maxClosed = 30 }) {
  const open = (all ?? []).filter(isOpen)
    .sort((a, b) => String(a.due_at || "9").localeCompare(String(b.due_at || "9")))
    .slice(0, maxOpen);
  const closed = (all ?? []).filter(isClosed)
    .sort((a, b) => String(b.closed_at || "").localeCompare(String(a.closed_at || "")))
    .slice(0, maxClosed);
  return {
    now,
    me: me || "",
    open_tasks: open.map((t) => brief(t, runs)),
    recently_closed: closed.map((t) => brief(t, runs)),
    habits: habits ?? [],
    people: (people ?? []).slice(0, 40).map((p) => ({ email: p.email ?? p.to ?? "", name: p.name ?? "" })),
    templates: (flows ?? []).map((f) => ({ id: f.id, title: f.title, steps: (f.steps ?? []).length })),
  };
}

// -------------------------------------------------------------------- taps

/** The `resolve()` taps an add or a change asks for. Unknown values are dropped. */
export function tapsOf(input, config) {
  const imp = IMPORTANCE[String(input?.importance ?? "").toLowerCase()];
  const types = (config?.commitment_types ?? []).map((t) => (typeof t === "string" ? t : t.id));
  const type = types.includes(input?.type) ? input.type : null;
  const max = Number(config?.limits?.duration_max) || 262800;
  const n = Math.round(Number(input?.takes_min));
  const firm = FIRMNESS.includes(input?.firmness) ? input.firmness : null;
  return {
    type_chip_tap: type,
    significance_tap: imp ?? null,
    duration_tap: n >= 1 ? Math.min(n, max) : null,
    firmness_tap: firm,
    notes_text: String(input?.notes ?? "").slice(0, Number(config?.limits?.notes_chars) || 2000),
  };
}

/** `{every, unit}` or null. `repeat: "none"` (or `every: 0`) means stop. */
export function repeatOf(input) {
  const r = input?.repeat;
  if (!r || r === "none") return null;
  const every = Math.round(Number(r.every));
  return every >= 1 && REPEAT_UNITS.includes(r.unit) ? { every, unit: r.unit } : null;
}

/** The date fields a fresh reading gives, to lay over a stored task. */
export function dateFieldsOf(read) {
  const f = {};
  for (const k of ["due_at", "earliest_start", "has_time", "date_phrase", "date_marker",
    "date_precision", "date_anchor", "date_firmness", "date_hedge"]) f[k] = read?.[k] ?? null;
  f.has_time = Boolean(f.has_time);
  f.date_phrase = f.date_phrase ?? "";
  f.date_marker = f.date_marker ?? "";
  f.date_hedge = f.date_hedge ?? "";
  return f;
}

// ------------------------------------------------------------------ actions

/**
 * One tool call, checked. Returns `{ kind, input, tasks, needsYes, summary }`,
 * or `{ refused }` with a sentence the person and the model can both read.
 *
 * @param call  `{ name, input }` from the model
 * @param ctx   `{ all, runs }`
 */
export function actionOf(call, ctx) {
  const kind = call?.name;
  const input = call?.input ?? {};
  const all = ctx?.all ?? [];
  const runs = ctx?.runs ?? [];
  const find = (id) => all.find((t) => t.id === id);
  const runOf = (t) => runs.find((r) => r.task_id === t.id && (r.state === "running" || r.state === "waiting"));
  const no = (refused) => ({ kind, refused });

  if (!KINDS.includes(kind)) return no(`The app does not know "${kind}".`);

  if (kind === "add_task") {
    const line = String(input.line ?? "").trim();
    if (line.length < 2) return no("There is no task to add.");
    return { kind, input, tasks: [], needsYes: false, summary: `Add ${JSON.stringify(line)}` };
  }

  if (kind === "undo_last") return { kind, input, tasks: [], needsYes: false, summary: "Undo the last change" };

  if (kind === "make_workflow") {
    const steps = Array.isArray(input.steps) ? input.steps : [];
    if (!steps.length) return no("A workflow needs at least one step.");
    if (!String(input.title ?? "").trim()) return no("The workflow needs a name.");
    const start = input.start && (input.start.task_line || input.start.task_id);
    const what = input.save_as_template && start ? "Save as a template and start"
      : start ? "Start the workflow" : "Save as a template";
    return { kind, input, tasks: [], needsYes: true, summary: `${what} "${String(input.title).trim()}"` };
  }

  if (kind === "give_task") {
    const to = String(input.to_email ?? "").trim();
    if (!/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(to)) return no("The hand-off needs a real email address.");
    if (input.id) {
      const t = find(input.id);
      if (!isOpen(t)) return no("That task is not open, so it cannot be given away.");
      if (t.step_id) return no(`${q(t)} is a workflow step. Its owner says who does it.`);
      return { kind, input, tasks: [t], needsYes: true, summary: `Give ${q(t)} to ${input.name || to}` };
    }
    const line = String(input.line ?? "").trim();
    if (line.length < 2) return no("Say which task to give.");
    return { kind, input, tasks: [], needsYes: true, summary: `Add ${JSON.stringify(line)} and give it to ${input.name || to}` };
  }

  const ids = kind === "cancel_tasks" || kind === "delete_for_good"
    ? (Array.isArray(input.ids) ? input.ids : [])
    : [input.id];
  const picked = ids.map(find);
  if (!picked.length || picked.some((t) => !t)) return no("One of those tasks is not on this phone.");

  if (kind === "change_task") {
    const t = picked[0];
    if (!isOpen(t)) return no(`${q(t)} is closed. Bring it back first.`);
    const wording = input.title || input.when;
    if (t.step_id && wording) return no(`${q(t)} is a workflow step. Only the workflow's owner can rename or move it.`);
    return { kind, input, tasks: [t], needsYes: false, summary: `Change ${q(t)}` };
  }
  if (kind === "mark_done") {
    const t = picked[0];
    if (!isOpen(t)) return no(`${q(t)} is already closed.`);
    if (t.step_id) return no(`${q(t)} is a workflow step. Press Done on the list: it asks for the answer the workflow needs.`);
    if (runOf(t)) return { kind, input, tasks: [t], needsYes: true, summary: `Mark ${q(t)} done. It has a workflow, so every open step is cancelled for everyone` };
    return { kind, input, tasks: [t], needsYes: false, summary: `Mark ${q(t)} done` };
  }
  if (kind === "bring_back") {
    const t = picked[0];
    if (!isClosed(t)) return no(`${q(t)} is already on the list.`);
    if (t.step_id) return no(`${q(t)} is a workflow step. The workflow decides whether it opens again.`);
    return { kind, input, tasks: [t], needsYes: false, summary: `Bring back ${q(t)}` };
  }
  if (kind === "cancel_tasks") {
    const bad = picked.find((t) => !isOpen(t) || t.step_id);
    if (bad) return no(bad.step_id ? `${q(bad)} is a workflow step and cannot be cancelled here.` : `${q(bad)} is already closed.`);
    const flows = picked.filter(runOf).length;
    return {
      kind, input, tasks: picked, needsYes: true,
      summary: `Cancel ${picked.length === 1 ? q(picked[0]) : `${picked.length} tasks: ${picked.map(q).join(", ")}`}`
        + (flows ? `. ${flows === 1 ? "One has" : `${flows} have`} a workflow, which closes too` : "")
        + ". They go to Done and can be revived",
    };
  }
  if (kind === "delete_for_good") {
    const bad = picked.find((t) => !isClosed(t));
    if (bad) return no(`${q(bad)} is still open. Cancel it first; only closed tasks can be erased.`);
    return {
      kind, input, tasks: picked, needsYes: true,
      summary: `Erase ${picked.length === 1 ? q(picked[0]) : `${picked.length} tasks: ${picked.map(q).join(", ")}`} for good. Undo works only while this chat is open`,
    };
  }
  return no(`The app does not know "${kind}".`);
}

/** A workflow as numbered sentences, for the Yes card. */
export function workflowLines(input, me) {
  const steps = Array.isArray(input?.steps) ? input.steps : [];
  const name = new Map(steps.map((s) => [s.key, s.title || s.key]));
  const who = (s) => (!s.doer_email || s.doer_email === me ? "you" : s.doer_email);
  return steps.map((s, i) => {
    const after = (s.waits ?? []).map((w) =>
      w.on === "overdue" ? `${name.get(w.step)} is late`
        : w.on === "exhausted" ? `${name.get(w.step)} reaches its limit`
        : w.answer ? `${name.get(w.step)} answers ${w.answer}` : `${name.get(w.step)} is done`);
    const join = s.need === 1 ? " or " : " and ";
    const ask = s.question ? ` Asks: ${s.question} (${(s.answers ?? []).join(", ")}).` : "";
    const loop = s.loop_answer ? ` ${s.loop_answer} goes back, at most ${s.loop_limit} times.` : "";
    return `${i + 1}. ${s.title || s.key}, by ${who(s)}${after.length ? `, after ${after.join(join)}` : ""}.${ask}${loop}`;
  });
}
