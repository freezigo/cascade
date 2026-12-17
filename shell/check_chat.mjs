// Cascade — the chat's rules, checked (session 172). THE TWELFTH CHECK.
//
// It reads the three files the chat stands on that touch no network:
// `habits.js` (what habits set), `chat.js` (which actions run, which wait for
// a Yes, which are refused) and `task.do.js` (closing and reopening, handed a
// store that records every call, session 127's seam).
//
// What it cannot see: the model, the edge function and the screen. The model
// is told the rules in HELP.md; this file proves that whatever it asks for is
// checked by the app before anything is written.
//
// Run: node shell/check_chat.mjs

import { partAConfig as config } from "./config.js";
import { habitKey, habitsOf, learnedFor, habitLines, SLIPPING } from "./habits.js";
import { actionOf, tapsOf, repeatOf, contextFor, workflowLines, KINDS } from "./chat.js";
import { markDone, reopen, cancel, purge } from "./task.do.js";
import { readFileSync } from "node:fs";
import { duplicateOccurrences, seriesKey, addSuccessor } from "./repeat.js";

let failed = 0;
const say = (ok, what) => {
  if (!ok) failed += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`);
};

const NOW = "2026-12-17T13:30:00+05:30";
let n = 0;
const task = (over = {}) => ({
  id: `t${++n}`, title: "call raj", normalised: "call raj", action_verb: "call",
  task_state: "ready", due_at: "2026-12-10T17:00:00+05:30", first_due_at: null,
  push_count: 0, closed_at: null, alarm_type: "none", reminder_fatigue: 0,
  significance: 30, recurrence: null, spawned_from: null, step_id: "", ...over,
});

console.log("habits");
say(habitKey({ action_verb: "pay" }) === "pay", "a known verb is its own bucket");
say(habitKey({ action_verb: "other", normalised: "buy tape" }) === "buy", "an unknown verb buckets by its first word");

const pushy = Array.from({ length: 5 }, () => task({ push_count: 2 }));
let h = habitsOf(pushy);
say(h.get("call")?.n === 5 && h.get("call")?.avgPush === 2, "five call tasks pushed twice each average 2");
let l = learnedFor({ action_verb: "call", significance: 30 }, h, config);
say(l?.significance === 70 && /push/.test(l.why), "a habitually pushed kind starts at High, and says why");
say(learnedFor({ action_verb: "call", significance: 70 }, h, config) === null, "a task already High is left alone");
say(learnedFor({ action_verb: "pay", significance: 30 }, h, config) === null, "a kind with no history says nothing");

h = habitsOf(pushy.slice(0, 4));
say(learnedFor({ action_verb: "call", significance: 30 }, h, config) === null,
  `fewer than ${config.learning.min_samples} tasks is not a habit`);

const late = Array.from({ length: 5 }, (_, i) => task({
  action_verb: "pay", task_state: "done", due_at: "2026-12-10T23:59:59+05:30",
  closed_at: i < 3 ? "2026-12-12T10:00:00+05:30" : "2026-12-09T10:00:00+05:30",
}));
h = habitsOf(late);
say(Math.abs(h.get("pay").lateRate - 0.6) < 1e-9, "three of five done late is a 60% late rate");
say(learnedFor({ action_verb: "pay", significance: 30 }, h, config)?.significance === 70,
  `a late rate at or over ${SLIPPING.late_rate * 100}% starts at High`);

const pushedLate = task({ push_count: 1, first_due_at: "2026-12-10T17:00:00+05:30", due_at: "2026-12-14T17:00:00+05:30",
  task_state: "done", closed_at: "2026-12-12T10:00:00+05:30" });
say(habitsOf([pushedLate]).get("call").late === 1, "late is measured from where it was FIRST due, so a push does not excuse it");

const ideas = Array.from({ length: 6 }, () => task({ due_at: null, push_count: 9 }));
say(habitsOf(ideas).size === 0, "an undated idea is never counted");

const ignored = Array.from({ length: 5 }, (_, i) => task({ action_verb: "check", alarm_type: "on", reminder_fatigue: i < 3 ? 1 : 0 }));
const lines = habitLines(habitsOf(ignored), config);
say(lines.length === 1 && /60% of alarms unanswered/.test(lines[0]), "ignored alarms are told to the chat in words");
say(learnedFor({ action_verb: "check", significance: 30 }, habitsOf(ignored), config) === null,
  "ignored alarms alone do not raise importance");

console.log("actions: what runs, what waits for Yes, what is refused");
const open = task({ title: "send quote" });
const closed = task({ title: "old thing", task_state: "cancelled", closed_at: NOW });
const step = task({ title: "QC check", step_id: "s-1" });
const main = task({ title: "BMC order" });
const ctx = { all: [open, closed, step, main], runs: [{ id: "r1", task_id: main.id, state: "running" }] };
const a = (name, input) => actionOf({ name, input }, ctx);

say(a("add_task", { line: "call raj tomorrow 5pm" }).needsYes === false, "a task saves straight away");
say(a("add_task", { line: "x" }).refused, "a line under two characters is refused");
say(a("change_task", { id: open.id, when: "monday" }).needsYes === false, "a change runs straight away");
say(a("mark_done", { id: open.id }).needsYes === false, "done runs straight away");
say(a("mark_done", { id: main.id }).needsYes === true, "done on a task with a running workflow waits for Yes");
say(Boolean(a("mark_done", { id: step.id }).refused), "done on a workflow step is refused: the list asks its answer");
say(a("bring_back", { id: closed.id }).needsYes === false, "bringing back runs straight away");
say(Boolean(a("bring_back", { id: open.id }).refused), "bringing back an open task is refused");
const c = a("cancel_tasks", { ids: [open.id] });
say(c.needsYes === true && c.summary.includes("send quote"), "a cancel waits for Yes and names what it cancels");
say(Boolean(a("cancel_tasks", { ids: [step.id] }).refused), "a workflow step cannot be cancelled from the chat");
say(Boolean(a("cancel_tasks", { ids: ["nope"] }).refused), "an id not on this phone is refused");
say(a("delete_for_good", { ids: [closed.id] }).needsYes === true, "an erase waits for Yes");
say(Boolean(a("delete_for_good", { ids: [open.id] }).refused), "an open task cannot be erased: cancel first");
say(a("give_task", { id: open.id, to_email: "raj@freezigo.in" }).needsYes === true, "a hand-off waits for Yes");
say(Boolean(a("give_task", { id: open.id, to_email: "raj" }).refused), "a hand-off to a non-address is refused");
say(a("make_workflow", { title: "BMC", steps: [{ key: "s1", title: "a" }] }).needsYes === true, "a workflow waits for Yes");
say(Boolean(actionOf({ name: "drop_table", input: {} }, ctx).refused), "an action the app does not know is refused");

console.log("taps");
const t = tapsOf({ importance: "High", type: "deadline", takes_min: 45, firmness: "hard", notes: "n" }, config);
say(t.significance_tap === 70 && t.type_chip_tap === "deadline" && t.duration_tap === 45 && t.firmness_tap === "hard",
  "importance, type, length and firmness become the four taps");
const bad = tapsOf({ importance: "urgent", type: "chore", takes_min: -3, firmness: "very" }, config);
say(bad.significance_tap === null && bad.type_chip_tap === null && bad.duration_tap === null && bad.firmness_tap === null,
  "a value the app does not have is dropped, not guessed");
say(JSON.stringify(repeatOf({ repeat: { every: 2, unit: "week" } })) === '{"every":2,"unit":"week"}', "a repeat is {every, unit}");
say(repeatOf({ repeat: { every: 1, unit: "fortnight" } }) === null && repeatOf({ repeat: "none" }) === null,
  "an unknown unit, or none, is no repeat");

console.log("context");
const cx = contextFor({ all: [open, closed, main], runs: ctx.runs, now: NOW, me: "v@f.in", habits: ["x"] });
say(cx.open_tasks.length === 2 && cx.recently_closed.length === 1, "open and closed tasks are told apart");
say(cx.open_tasks.find((x) => x.id === main.id)?.has_workflow === true, "a task with a running workflow says so");
const lw = workflowLines({ steps: [{ key: "s1", title: "Check" }, { key: "s2", title: "QC", doer_email: "h@f.in",
  waits: [{ step: "s1", on: "done" }], question: "Pass?", answers: ["Pass", "Fail"] }] }, "v@f.in");
say(lw[1] === "2. QC, by h@f.in, after Check is done. Asks: Pass? (Pass, Fail).", "a workflow reads back as numbered sentences");

console.log("the edge function offers exactly the actions the app checks");
const fn = readFileSync(new URL("../supabase/functions/cascade-chat/index.ts", import.meta.url), "utf8");
const offered = [...fn.matchAll(/name:\s*"([a-z_]+)"/g)].map((m) => m[1]);
say(KINDS.every((k) => offered.includes(k)) && offered.every((k) => KINDS.includes(k)),
  `tools ${offered.join(", ")}`);

console.log("closing and reopening, through a recording store");
const rec = () => {
  const calls = [];
  return { calls, add: async (r) => calls.push(["add", r]), update: async (id, r) => calls.push(["update", id, r]),
    remove: async (id) => calls.push(["remove", id]), all: async () => [] };
};
let s = rec();
const weekly = task({ title: "check log", recurrence: { every: 1, unit: "week" }, due_at: "2026-12-14T10:00:00+05:30" });
await markDone(s, weekly, [weekly], NOW);
say(s.calls[0][0] === "update" && s.calls[0][1] === weekly.id && s.calls[0][2].task_state === "done", "done closes it, update(id, record)");
say(s.calls[1]?.[0] === "add" && s.calls[1][2] === undefined && s.calls[1][1].spawned_from === weekly.id, "a repeat spawns its next occurrence");
s = rec();
await cancel(s, open, NOW);
say(s.calls.length === 1 && s.calls[0][2].task_state === "cancelled" && s.calls[0][2].closed_at === NOW, "the bin cancels, never erases");
s = rec();
const spawned = task({ spawned_from: closed.id });
await reopen(s, closed, [closed, spawned], NOW);
say(s.calls[0][0] === "remove" && s.calls[0][1] === spawned.id && s.calls[1][2].task_state === "ready", "reopening takes back what Done made");
s = rec();
await purge(s, closed);
say(s.calls.length === 1 && s.calls[0][0] === "remove", "an erase is one remove");

console.log("one open copy per series (build 89, his four Aaru D3 rows)");
const daily = { every: 1, unit: "day" };
const copy = (id, due, upd, over = {}) => ({ id, title: "Aaru D3", normalised: "aaru d3", task_state: "ready",
  due_at: due, updated_at: upd, recurrence: daily, step_id: "", ...over });
const four = [
  copy("d44e8543", "2026-12-18T10:00:00+05:30", "2026-12-17T11:30:51+05:30"),
  copy("893df8e2", "2026-12-18T10:00:00+05:30", "2026-12-17T13:00:22+05:30"),
  copy("b5f14e88", "2026-12-18T10:00:00+05:30", "2026-12-17T13:00:22+05:30"),
  copy("e540daee", "2026-12-18T10:00:00+05:30", "2026-12-17T13:00:22+05:30"),
];
const gone = duplicateOccurrences(four);
say(gone.length === 3 && !gone.includes("893df8e2"), "four open copies of one series keep one: the newest touched, then the smallest id");
say(JSON.stringify(duplicateOccurrences([...four].reverse()).sort()) === JSON.stringify([...gone].sort()),
  "every device picks the same keeper, whatever order its store returns");
say(duplicateOccurrences([copy("a", "2026-12-17T10:00:00+05:30", "x"), copy("b", "2026-12-18T10:00:00+05:30", "y")])[0] === "b",
  "of two dates, the earlier (the one actually owed) is kept");
say(duplicateOccurrences([copy("a", "2026-12-18T10:00:00+05:30", "x"), copy("b", "2026-12-18T10:00:00+05:30", "y", { task_state: "done" })]).length === 0,
  "a closed copy is not a duplicate: the replaced-occurrence rule owns it");
say(duplicateOccurrences([copy("a", "d", "x"), copy("b", "d", "y", { recurrence: { every: 2, unit: "day" } })]).length === 0,
  "a different rule is a different series");
say(duplicateOccurrences([copy("a", "d", "x", { step_id: "s1" }), copy("b", "d", "y", { step_id: "s2" })]).length === 0,
  "workflow steps are never merged");
say(seriesKey({ title: "x", recurrence: null }) === "", "a one-off has no series");
const st = rec();
await addSuccessor(st, copy("new", "2026-12-18T10:00:00+05:30", "z"), [four[0]]);
say(st.calls.length === 0, "a successor is not added when an open copy of its series already sits on that date");
await addSuccessor(st, copy("new", "2026-12-19T10:00:00+05:30", "z"), [four[0]]);
say(st.calls.length === 1, "it is added when the date is new");

console.log(failed ? `\n${failed} FAILED` : "\nall chat checks pass");
process.exit(failed ? 1 : 0);
