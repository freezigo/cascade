// Cascade — the chat's calls (session 172). Talks to the server and the store
// and decides nothing: every rule is in `chat.js`, `habits.js`, `task.do.js`,
// `resolve.js` and `flow.js`, so the chat makes a task the way the box makes
// one and closes it the way the list closes one.
//
// THE MODEL IS CALLED FROM A SUPABASE EDGE FUNCTION (`cascade-chat`), never
// from the page, because the Anthropic key would otherwise sit in every
// phone's copy of the app. The function checks the person is signed in.
//
// EVERY ACTION THAT RUNS RETURNS ITS UNDO. His ask: the chat must be able to
// undo. Undo was taken out of the app in session 132 because one stored entry
// restoring a whole record with an old stamp is the wrong shape for a store
// that merges. This is a different shape: the record as it was, written again
// NOW with a fresh stamp, held only for the life of this chat.

const v = new URL(import.meta.url).search;
const { partAConfig } = await import(`./config.js${v}`);
const { resolve } = await import(`./resolve.js${v}`);
const { tasks } = await import(`./store.select.js${v}`);
const { nowLocal } = await import(`./mvp.clock.js${v}`);
const { client } = await import(`./supabase.js${v}`);
const { SUPABASE_URL, SUPABASE_ANON_KEY } = await import(`./env.js${v}`);
const C = await import(`./chat.js${v}`);
const H = await import(`./habits.js${v}`);
const DO = await import(`./task.do.js${v}`);
const F = await import(`./flow.js${v}`);
const FLOWS = await import(`./flow.bridge.js${v}`);
const OFFERS = await import(`./offer.bridge.js${v}`);
const PEOPLE = await import(`./people.bridge.js${v}`);

const config = partAConfig;
const changed = () => window.dispatchEvent(new CustomEvent("cascade:store-changed", { detail: "chat" }));

/** Everything the rules need, read fresh before each step. */
export async function env() {
  const [all, runs, flows, people] = await Promise.all([
    tasks.all(),
    FLOWS.knownRuns().catch(() => []),
    FLOWS.knownFlows().catch(() => []),
    PEOPLE.contacts().catch(() => []),
  ]);
  return { all, runs, flows, people, me: FLOWS.myEmail() || "", now: nowLocal() };
}

// ------------------------------------------------------------------ server

/**
 * One turn. `history` is `[{ role, text }]`, oldest first. Returns
 * `{ ok, text, calls }` or `{ ok: false, why }`, the why verbatim.
 */
export async function ask(history) {
  const sb = client();
  if (!sb) return { ok: false, why: "This copy of Cascade has no server, so the chat cannot run." };
  if (!navigator.onLine) return { ok: false, why: "The chat needs a signal. Your tasks still work without one." };
  const { data } = await sb.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return { ok: false, why: "Sign in again, then ask." };

  const e = await env();
  const habits = H.habitLines(H.habitsOf(e.all), config);
  const context = C.contextFor({ ...e, habits });
  const messages = history.slice(-20).map((m) => ({ role: m.role, content: m.text }));

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/cascade-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ messages, context }),
    });
  } catch (err) {
    return { ok: false, why: `Could not reach the chat: ${err?.message ?? err}` };
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 404) return { ok: false, why: "The chat is not set up on the server yet (cascade-chat is missing)." };
  if (!res.ok) return { ok: false, why: body?.error || `The chat answered ${res.status}.` };
  const text = String(body.text ?? "");
  const calls = Array.isArray(body.calls) ? body.calls : [];
  // AN EMPTY ANSWER IS NOT AN ANSWER (build 89). The first deploy was
  // Supabase's own "Hello" template, which answers 200 with neither field,
  // and the chat drew an empty bubble. Say what came back instead.
  if (!text && !calls.length) {
    return { ok: false, why: `The server answered, but not with a reply: ${JSON.stringify(body).slice(0, 160)}` };
  }
  return { ok: true, text, calls };
}

// --------------------------------------------------------------- checking

/** A tool call, checked by `chat.js` and, for a workflow, by `flow.js`. */
export function prepare(call, e) {
  const a = C.actionOf(call, e);
  if (a.refused || a.kind !== "make_workflow") return a;
  const steps = F.autoLayout((a.input.steps ?? []).map(F.definitionOf));
  const problems = F.problemsIn(steps);
  if (problems.length) return { kind: a.kind, refused: `The workflow is not right yet: ${problems.join(" ")}` };
  return { ...a, steps, lines: C.workflowLines({ steps }, e.me) };
}

// ---------------------------------------------------------------- reading

function read(line, taps, e, boundId = null) {
  return resolve({
    typed_line: line, chip_spans: [], row_action: null,
    ...taps, bound_task_id: boundId, now: e.now,
    new_id: boundId || crypto.randomUUID(), config, existing_tasks: e.all,
  });
}

/** A new task the way the box makes one, habits included (his answer). */
function newTask(input, e) {
  const taps = C.tapsOf(input, config);
  let out = read(String(input.line).trim(), taps, e);
  let learned = "";
  if (taps.significance_tap === null) {
    const l = H.learnedFor(out.task, H.habitsOf(e.all), config);
    if (l) { out = read(String(input.line).trim(), { ...taps, significance_tap: l.significance }, e); learned = l.why; }
  }
  const wantsAlarm = input.alarm === true || out.task.alarm_type === "on";
  const alarm = wantsAlarm && out.task.has_time;
  const task = {
    ...out.task,
    recurrence: C.repeatOf(input) ?? out.task.recurrence ?? null,
    alarm_type: alarm ? "on" : "none",
    alarm_lead_min: alarm ? (Number.isFinite(Number(input.lead_min)) ? Math.max(0, Math.round(Number(input.lead_min))) : config.alarm_defaults.lead_min) : null,
    pinned: Boolean(input.pin),
    calendar_uid: "", calendar_detached: false,
  };
  const notes = [out.working?.due_phrase || "", learned, wantsAlarm && !alarm ? "No alarm: it needs an exact time." : ""];
  return { task, said: notes.filter(Boolean).join(" ") };
}

// ---------------------------------------------------------------- running

/**
 * Do one checked action. Returns `{ ok, said, undo }`; `undo` is null when
 * there is nothing to take back.
 */
export async function perform(a) {
  const e = await env();
  const now = e.now;
  const fresh = (id) => e.all.find((t) => t.id === id);

  if (a.kind === "add_task") {
    const { task, said } = newTask(a.input, e);
    await tasks.add(task);
    changed();
    return { ok: true, said: `Added "${task.title}". ${said}`.trim(), undo: { kind: "remove", ids: [task.id] } };
  }

  if (a.kind === "change_task") {
    const old = fresh(a.tasks[0].id);
    if (!old) return { ok: false, said: "That task is no longer on this phone." };
    const i = a.input;
    let next = { ...old };
    const retitle = Boolean(i.title) || ["importance", "type", "takes_min", "firmness", "notes"].some((k) => k in i);
    if (retitle) {
      const t = C.tapsOf(i, config);
      const out = read(String(i.title || old.title), {
        type_chip_tap: t.type_chip_tap ?? (old.type_source === "user" ? old.commitment_type : null),
        significance_tap: t.significance_tap ?? old.significance,
        duration_tap: t.duration_tap ?? (old.duration_source === "selected" ? old.est_duration_min : null),
        firmness_tap: t.firmness_tap,
        notes_text: "notes" in i ? t.notes_text : old.notes ?? "",
      }, e, old.id);
      const keepDate = {};
      for (const k of ["due_at", "earliest_start", "has_time", "date_phrase", "date_spans", "date_marker",
        "date_precision", "date_anchor", "date_hedge"]) keepDate[k] = old[k];
      keepDate.date_firmness = t.firmness_tap || old.date_firmness;
      next = { ...old, ...out.task, ...keepDate };
    }
    if (i.when) {
      const out = read(`${next.title} ${i.when}`, {}, e, old.id);
      if (!out.task.due_at) return { ok: false, said: `The app could not read a date in "${i.when}".` };
      next = {
        ...next, ...C.dateFieldsOf(out.task),
        first_due_at: old.first_due_at || old.due_at || null,
        push_count: (old.push_count ?? 0) + 1,
        alarm_snoozed_until: null, alarm_unanswered_at: null,
      };
    }
    if ("pin" in i) next.pinned = Boolean(i.pin);
    if ("repeat" in i) next.recurrence = C.repeatOf(i);
    if ("alarm" in i || "lead_min" in i) {
      const on = "alarm" in i ? Boolean(i.alarm) : next.alarm_type === "on";
      next.alarm_type = on && next.has_time ? "on" : "none";
      next.alarm_lead_min = next.alarm_type === "on"
        ? (Number.isFinite(Number(i.lead_min)) ? Math.max(0, Math.round(Number(i.lead_min))) : (old.alarm_lead_min ?? config.alarm_defaults.lead_min))
        : null;
    }
    // The same identity and history the editor carries across a save.
    next = {
      ...next, id: old.id, created_at: old.created_at, task_state: old.task_state, closed_at: old.closed_at,
      archived: old.archived, spawned_from: old.spawned_from ?? null, step_id: old.step_id ?? "",
      calendar_uid: old.calendar_uid ?? "",
      calendar_detached: Boolean(old.calendar_detached)
        || (Boolean(old.calendar_uid) && (next.title !== old.title || next.due_at !== old.due_at)),
      updated_at: now,
    };
    await tasks.update(old.id, next);
    changed();
    const said = i.when ? (read(next.title + " " + i.when, {}, e, old.id).working?.due_phrase || "") : "";
    return { ok: true, said: `Changed "${next.title}". ${said}`.trim(), undo: { kind: "restore", records: [old] } };
  }

  if (a.kind === "mark_done") {
    const old = fresh(a.tasks[0].id);
    if (!old) return { ok: false, said: "That task is no longer on this phone." };
    const next = await DO.markDone(tasks, old, e.all, now);
    changed();
    return { ok: true, said: `Done "${old.title}".`, undo: { kind: "restore", records: [old], remove: next ? [next.id] : [] } };
  }

  if (a.kind === "bring_back") {
    const old = fresh(a.tasks[0].id);
    if (!old) return { ok: false, said: "That task is no longer on this phone." };
    const gone = e.all.filter((t) => t.spawned_from === old.id);
    await DO.reopen(tasks, old, e.all, now);
    changed();
    return { ok: true, said: `Back "${old.title}".`, undo: { kind: "restore", records: [old], readd: gone } };
  }

  if (a.kind === "cancel_tasks") {
    const olds = a.tasks.map((t) => fresh(t.id)).filter(Boolean);
    for (const t of olds) {
      const run = (e.runs ?? []).find((r) => r.task_id === t.id && (r.state === "running" || r.state === "waiting"));
      if (run) await FLOWS.closeRun(run).catch(() => {});
      await DO.cancel(tasks, t, now);
    }
    changed();
    return { ok: true, said: `Cancelled ${olds.map((t) => `"${t.title}"`).join(", ")}.`, undo: { kind: "restore", records: olds } };
  }

  if (a.kind === "delete_for_good") {
    const olds = a.tasks.map((t) => fresh(t.id)).filter(Boolean);
    for (const t of olds) await DO.purge(tasks, t);
    changed();
    return { ok: true, said: `Erased ${olds.map((t) => `"${t.title}"`).join(", ")}.`, undo: { kind: "readd", records: olds } };
  }

  if (a.kind === "give_task") {
    let task = a.tasks[0] ? fresh(a.tasks[0].id) : null;
    let added = null;
    if (!task) {
      task = newTask({ line: a.input.line }, e).task;
      await tasks.add(task);
      added = task.id;
    }
    const out = await OFFERS.send(task, a.input.to_email, a.input.name || "");
    changed();
    if (!out.ok) return { ok: false, said: `Not sent: ${out.why}`, undo: added ? { kind: "remove", ids: [added] } : null };
    const who = a.input.name || a.input.to_email;
    return {
      ok: true,
      said: out.queued ? `Waiting for a signal. It goes to ${who} when there is one.` : `Given to ${who}. It leaves your list when they take it.`,
      undo: { kind: "unsend", taskId: task.id, ids: added ? [added] : [] },
    };
  }

  if (a.kind === "make_workflow") {
    const i = a.input;
    const title = String(i.title).trim();
    let flowId = null;
    const start = i.start && (i.start.task_line || i.start.task_id) ? i.start : null;
    if (i.save_as_template || !start) {
      const saved = await FLOWS.saveFlow({ title, steps: a.steps });
      if (!saved.ok) return { ok: false, said: `Not saved: ${saved.why}` };
      flowId = saved.flow.id;
    }
    if (!start) return { ok: true, said: `Saved the template "${title}". Start it from Workflows, or ask me.`, undo: { kind: "unflow", flowId } };
    let task = start.task_id ? fresh(start.task_id) : null;
    let added = null;
    if (!task) {
      task = newTask({ line: start.task_line || title }, e).task;
      await tasks.add(task);
      added = task.id;
    }
    const owner = String(start.owner_email ?? "").trim();
    const giveTo = owner && owner.toLowerCase() !== e.me ? { to: owner, name: "" } : null;
    const run = await FLOWS.startRun({ task, steps: a.steps, title, flowId, giveTo });
    changed();
    if (!run.ok) return { ok: false, said: `Not started: ${run.why}`, undo: added ? { kind: "remove", ids: [added] } : null };
    return {
      ok: true,
      said: giveTo ? `Sent to ${owner}. It starts when they accept.` : `Started "${title}".`,
      undo: { kind: "unrun", runId: run.run.id, ids: added ? [added] : [], flowId },
    };
  }
  return { ok: false, said: "Nothing was done." };
}

/** Take one action back. Returns a sentence. */
export async function undo(u) {
  if (!u) return "There is nothing to undo.";
  const now = nowLocal();
  if (u.kind === "remove") {
    for (const id of u.ids ?? []) await tasks.remove(id);
  } else if (u.kind === "restore") {
    for (const id of u.remove ?? []) await tasks.remove(id);
    const here = await tasks.all();
    for (const r of u.readd ?? []) if (!here.some((t) => t.id === r.id)) await tasks.add({ ...r, updated_at: now });
    for (const r of u.records ?? []) await tasks.update(r.id, { ...r, updated_at: now });
  } else if (u.kind === "readd") {
    for (const r of u.records ?? []) await tasks.add({ ...r, updated_at: now });
  } else if (u.kind === "unsend") {
    const offer = (await OFFERS.known()).find((o) => o.task_id === u.taskId && o.state === "offered");
    if (offer) {
      const out = offer.pending ? await OFFERS.cancelSend(offer) : await OFFERS.withdraw(offer);
      if (!out.ok) return `Could not take it back: ${out.why}`;
    }
    for (const id of u.ids ?? []) await tasks.remove(id);
  } else if (u.kind === "unflow") {
    const out = await FLOWS.deleteFlow(u.flowId);
    if (!out.ok) return `Could not delete the template: ${out.why}`;
  } else if (u.kind === "unrun") {
    const run = (await FLOWS.knownRuns()).find((r) => r.id === u.runId);
    if (run && (run.state === "running" || run.state === "waiting")) {
      const out = await FLOWS.closeRun(run);
      if (out && out.ok === false) return `Could not close the workflow: ${out.why}`;
    }
    for (const id of u.ids ?? []) await tasks.remove(id);
    if (u.flowId) await FLOWS.deleteFlow(u.flowId).catch(() => {});
  }
  changed();
  return "Undone.";
}
