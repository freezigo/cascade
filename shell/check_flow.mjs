// Cascade — workflows, checked.
//
// THE ELEVENTH CHECK. It reads `shell/flow.js`, which imports nothing but the
// engine and the row helpers, so every rule a phone follows about a workflow is
// assertable here.
//
// WHAT IT CANNOT SEE, stated the way `check_offers.mjs` states its own limits:
// the half of the rules that MOVES a run — which step opens when, the branch not
// taken, loops, overdue, the hand-over — is `cascade_flow_settle` and its doors
// in `migrate_workflow.sql`. That half is run against a real Postgres by
// `tools/workflow_sql/run.sh`, which needs a Postgres this project does not
// ship and is a TOOL rather than a check for that reason. This file holds the
// column lists to that file's tables, which is the seam a phone can break.
//
// Run: node shell/check_flow.mjs

import { partAConfig as config } from "./config.js";
import * as F from "./flow.js";
import { canSend } from "./offer.js";
import { readFileSync } from "node:fs";

let failed = 0;
const say = (ok, what) => {
  if (!ok) failed += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`);
};
const has = (list, words) => list.some((p) => p.includes(words));

const NOW = "2026-12-02T15:00:00+05:30";
const ME = "vishal@x.in";

// ------------------------------------------------- the columns, both ways

{
  const sql = readFileSync(new URL("../migrate_workflow.sql", import.meta.url), "utf8");
  const columnsOf = (table) => {
    const m = new RegExp(`create table if not exists ${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
    if (!m) return null;
    return m[1].split("\n")
      .map((l) => l.replace(/--.*$/, "").trim())
      .filter((l) => l && !/^(constraint|primary|unique)\b/.test(l))
      .map((l) => l.split(/\s+/)[0])
      .filter((w) => /^[a-z_]+$/.test(w))
      // Columns added to a table that may already exist (session 167).
      .concat([...sql.matchAll(new RegExp(`alter table ${table} add column if not exists ([a-z_]+)`, "g"))].map((x) => x[1]));
  };
  for (const [table, list] of [["cascade_flow", F.FLOW_COLUMNS], ["cascade_run", F.RUN_COLUMNS], ["cascade_step", F.STEP_COLUMNS]]) {
    const cols = columnsOf(table);
    say(Boolean(cols && cols.length), `${table} is found in migrate_workflow.sql`);
    const extra = list.filter((c) => !cols.includes(c));
    const missing = cols.filter((c) => !list.includes(c));
    say(!extra.length, `${table}: every name the app lists is a column${extra.length ? ` (not: ${extra})` : ""}`);
    say(!missing.length, `${table}: every column is in the app's list${missing.length ? ` (missing: ${missing})` : ""}`);
  }
  for (const f of F.STEP_DEFINITION) say(F.STEP_COLUMNS.includes(f), `the definition field ${f} is a step column`);
  for (const f of F.RUN_WRITTEN) say(F.RUN_COLUMNS.includes(f), `the run field ${f} a phone writes is a run column`);
  say(/add column if not exists step_id text not null default ''/.test(sql),
    "the migration gives cascade_task its step_id column");
  const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
  say(/step_id\s+text not null default ''/.test(schema), "schema.sql states step_id too, so check_writes holds TASK_COLUMNS to it");
  // The engine's insides are callable by nobody: Supabase grants every new
  // function to anon and authenticated by default.
  for (const fn of ["cascade_flow_settle", "cascade_flow_open", "cascade_flow_tick_seq", "cascade_wait_status"]) {
    say(new RegExp(`revoke all on function ${fn}\\([^)]*\\)\\s+from public, anon, authenticated`).test(sql),
      `${fn} is revoked from anon and authenticated by name`);
  }
}

// --------------------------------------------------------- rows and records

{
  const step = { id: "s", run_id: "r", key: "s1", title: "QC", due_at: "2026-12-04T17:00:00+05:30", updated_at: NOW, pending: true };
  const row = F.rowOf(step, ["id", "run_id", "key", "title", "updated_at", "due_at"], F.INSTANTS.step);
  say(!("pending" in row), "a field the table has not got never reaches a row");
  say(row.due_at_offset === "+05:30" && row.updated_at_offset === "+05:30", "each instant goes with its offset");
  const back = F.recordOf({ due_at: "2026-12-04T11:30:00+00:00", due_at_offset: "+05:30" }, ["due_at"]);
  say(back.due_at === "2026-12-04T17:00:00+05:30" && !("due_at_offset" in back), "a row comes back in the zone it was written in");
}

// ------------------------------------------------------------- definitions

{
  const d = F.definitionOf({ key: "s1", title: "  QC ", doer_email: " RAJ@X.in ", question: "Pass?",
    answers: ["Yes", " No ", ""], loop_answer: "No", loop_limit: "2", due_base: "weird", due_min: 99,
    waits: [{ step: "s0", on: "nonsense" }, { step: "" }], extra: 1 });
  say(d.title === "QC" && d.doer_email === "raj@x.in", "a title is trimmed and an address lower-cased");
  say(d.answers.join("|") === "Yes|No", "blank answers are dropped");
  say(d.loop_limit === 2, "a typed number is read as a number");
  say(d.due_base === "none" && d.due_min === 0, "an unknown date base reads as no date, and no date has no minutes");
  say(d.waits.length === 1 && d.waits[0].on === "done", "an unknown trigger reads as done, and a wait on nothing is dropped");
  say(!("extra" in d), "only the definition survives");
  const noQ = F.definitionOf({ key: "s2", title: "x", answers: ["a", "b"], loop_answer: "a", loop_limit: 3 });
  say(!noQ.answers.length && !noQ.loop_answer && !noQ.loop_limit, "answers and a loop mean nothing without a question");
  say(F.answersFrom("Yes, no, YES,  Maybe ,").join("|") === "Yes|no|Maybe", "answers typed as a line, duplicates folded");
  say(F.nextKey([{ key: "s1" }, { key: "s7" }, { key: "x" }]) === "s8", "the next key never reuses one");
}

// ---------------------------------------------------------------- the loop

const qcLoop = () => [
  { key: "s1", title: "Assemble", doer_email: "hazrat@x.in" },
  { key: "s2", title: "QC", doer_email: "raj@x.in", need: 1, waits: [{ step: "s1" }, { step: "s3" }],
    question: "Pass?", answers: ["Yes", "No"], loop_answer: "No", loop_limit: 2, due_base: "open", due_min: 60 },
  { key: "s3", title: "Rework", doer_email: "hazrat@x.in", waits: [{ step: "s2", answer: "No" }] },
  { key: "s4", title: "Dispatch", waits: [{ step: "s2", answer: "Yes" }] },
  { key: "s5", title: "Raj reviews", doer_email: "raj@x.in", waits: [{ step: "s2", on: "exhausted" }] },
  { key: "s6", title: "Chase", waits: [{ step: "s2", on: "overdue" }] },
];

{
  const marked = F.markCycles(qcLoop());
  const qc = marked.find((s) => s.key === "s2");
  const rework = marked.find((s) => s.key === "s3");
  const dispatch = marked.find((s) => s.key === "s4");
  say(qc.waits.find((w) => w.step === "s3").cycle === true, "QC waiting on Rework closes the loop");
  say(!qc.waits.find((w) => w.step === "s1").cycle, "QC waiting on Assemble does not, so Assemble cannot set it off twice");
  say(rework.waits[0].cycle === true, "Rework waiting on QC's No is inside the loop too");
  say(!dispatch.waits[0].cycle, "Dispatch waiting on QC's Yes is outside it");
  say(F.problemsIn(qcLoop()).length === 0, "the QC loop with an exit is a workflow that can finish");
}

// ----------------------------------------------------------- what is refused

{
  const p = (steps) => F.problemsIn(steps);
  say(has(p([]), "at least one step"), "an empty workflow is refused");
  say(has(p([{ key: "s1", title: "" }]), "needs a title"), "a step with no title is refused");
  say(has(p([{ key: "s1", title: "a", doer_email: "raj" }]), "does not look like an email"), "a doer that is not an address is refused");
  say(has(p([{ key: "s1", title: "a", question: "Ok?", answers: ["Yes"] }]), "at least two answers"), "a question with one answer is refused");
  say(has(p([{ key: "s1", title: "a" }, { key: "s2", title: "b", waits: [{ step: "s1", answer: "Yes" }] }]), "does not offer that answer"),
    "waiting for an answer a step never gives is refused");
  say(has(p([{ key: "s1", title: "a" }, { key: "s2", title: "b", waits: [{ step: "s1", on: "exhausted" }] }]), "never goes back"),
    "waiting for a limit on a step with no loop is refused");
  say(has(p([{ key: "s1", title: "a" }, { key: "s2", title: "b", waits: [{ step: "s1", on: "overdue" }] }]), "needs a due date"),
    "escalating on a step with no due date is refused, because it can never be overdue");
  say(has(p([{ key: "s1", title: "a" }, { key: "s2", title: "b", need: 3, waits: [{ step: "s1" }] }]), "can never happen"),
    "needing more steps than are waited on is refused");
  say(has(p([{ key: "s1", title: "a", waits: [{ step: "s1" }] }]), "itself"), "a step waiting on itself is refused");
  const noExit = qcLoop().filter((s) => s.key !== "s5");
  say(has(p(noExit), "limit is reached"), "HIS ANSWER: a step that goes back must name where it goes at the limit");
  say(has(p([{ key: "s1", title: "a" }, { key: "s2", title: "b", waits: [{ step: "s3" }] }, { key: "s3", title: "c", waits: [{ step: "s2" }] }]), "circle"),
    "a circle with no question to break it is refused");
  say(has(p([{ key: "s1", title: "a", waits: [{ step: "s2" }] }, { key: "s2", title: "b", waits: [{ step: "s1" }] }]), "nothing can start"),
    "a workflow where everything waits on something cannot start, and says so");
}

// ------------------------------------------------------- template and run

{
  let n = 0;
  const ids = () => `id-${++n}`;
  const { run, steps } = F.makeRun({ id: "r1", owner: "u1", ownerEmail: "Vishal@X.in", title: " Prompt order 42 ",
    flowId: "f1", taskId: "t1", steps: qcLoop(), now: NOW, ids });
  say(run.state === "waiting" && run.seq === 0 && run.tz === "+05:30", "a run is made waiting, with the maker's offset");
  say(run.title === "Prompt order 42" && run.owner_email === "vishal@x.in", "its title is trimmed and its owner's address lower-cased");
  say(steps.length === 6 && steps.every((s, i) => s.pos === i + 1 && s.run_id === "r1"), "every step is copied, in order, into the run");
  say(new Set(steps.map((s) => s.id)).size === 6, "every step gets its own id");
  say(steps[1].waits.find((w) => w.step === "s3").cycle === true, "the copy carries which waits close a loop");
  const row = F.rowOf(steps[1], ["id", "run_id", "pos", ...F.STEP_DEFINITION, "updated_at"], F.INSTANTS.step);
  say(!("state" in row) && !("round" in row), "a phone never sends the engine's columns");
  const flow = F.flowFromRun(run, [...steps].reverse(), { id: "f2", owner: "u2", now: NOW });
  say(flow.title === "Prompt order 42" && flow.steps.map((s) => s.key).join() === "s1,s2,s3,s4,s5,s6",
    "a run saved as a template keeps its steps in their order");
  say(!("id" in flow.steps[0]) && !("state" in flow.steps[0]), "a template holds the definition and nothing about the run");
}

{
  let n = 0;
  const ids = () => `new-${++n}`;
  const before = [
    { id: "a", key: "s1", title: "Assemble", state: "done", waits: [], doer_email: "hazrat@x.in" },
    { id: "b", key: "s2", title: "QC", state: "waiting", waits: [{ step: "s1" }] },
    { id: "c", key: "s3", title: "Old", state: "waiting", waits: [] },
    { id: "d", key: "s4", title: "Started", state: "open", waits: [] },
  ];
  const after = [
    { key: "s1", title: "Assemble well", doer_email: "divyal@x.in", waits: [{ step: "s9" }] },
    { key: "s2", title: "QC", waits: [] },
    { key: "s5", title: "Call Arshad", waits: [{ step: "s2" }] },
  ];
  const plan = F.editPlan(before, after, { runId: "r", now: NOW, ids });
  const s1 = plan.change.find((s) => s.key === "s1");
  say(s1.title === "Assemble well" && s1.doer_email === "divyal@x.in", "a started step may be renamed and given to someone else");
  say(s1.waits.length === 0, "but what it waited on is history and does not change");
  say(plan.change.find((s) => s.key === "s2").waits.length === 0, "a waiting step may change entirely");
  say(plan.add.length === 1 && plan.add[0].id === "new-1" && plan.add[0].pos === 3, "a new step is added with its own id, in place");
  say(plan.remove.map((s) => s.id).join() === "c", "a waiting step taken out is removed");
  // HIS ANSWER, 5 DEC (supersedes "refused" from 2 Dec): a step in progress
  // may be taken out; it is cancelled at once and its doer is told.
  say(plan.cancel.map((s) => s.id).join() === "d" && !plan.refused.length,
    "a step in progress taken out is cancelled, not deleted and not refused");
  const done = F.editPlan([{ id: "e", key: "s1", title: "Done one", state: "done", waits: [] }], [], { runId: "r", now: NOW, ids });
  say(done.refused.map((s) => s.id).join() === "e", "a finished step cannot be taken out: it is history");
}

// ------------------------------------------------------------ the canvas (167)

{
  const ids = (() => { let n = 0; return () => `new-${++n}`; })();
  const before = [
    { id: "a", key: "s1", pos: 1, title: "Order", state: "done", box_x: 40, box_y: 40, waits: [] },
    { id: "b", key: "s2", pos: 2, title: "Collect", state: "open", repeat_unit: "month", repeat_day: 7, box_x: 280, box_y: 40,
      waits: [{ step: "s1", on: "done" }] },
  ];
  const after = [
    { ...before[0], box_x: 60, title: "Order renamed" },
    { ...before[1], box_x: 300, repeat_day: 9, repeat_until: "2027-03-31", waits: [{ step: "s1", on: "done", bend: [0, -30] }] },
  ];
  const plan = F.editPlan(before, after, { runId: "r", now: NOW, ids });
  const a = plan.change.find((s) => s.key === "s1"), b = plan.change.find((s) => s.key === "s2");
  say(a && a.box_x === 60 && a.title === "Order renamed", "a finished step's box may be moved and renamed");
  say(b && b.box_x === 300 && b.repeat_day === 7 && b.repeat_until === "2027-03-31",
    "a repeat in progress keeps its schedule but takes a new end");
  say(b && JSON.stringify(b.waits[0].bend) === "[0,-30]", "a started step keeps its arrows but takes their new curve");
  const same = F.editPlan(before, before, { runId: "r", now: NOW, ids });
  say(!same.change.length, "nothing changed sends nothing");

  const laid = F.autoLayout([
    { key: "s1", title: "A", waits: [] },
    { key: "s2", title: "B", waits: [{ step: "s1" }] },
    { key: "s3", title: "C", waits: [{ step: "s1" }] },
    { key: "s4", title: "D", waits: [{ step: "s2" }, { step: "s3" }] },
  ]);
  const at = Object.fromEntries(laid.map((s) => [s.key, [s.box_x, s.box_y]]));
  say(at.s1[0] < at.s2[0] && at.s2[0] === at.s3[0] && at.s3[0] < at.s4[0] && at.s2[1] !== at.s3[1],
    "a workflow from before the canvas is laid out once, left to right, branches stacked");
  say(F.autoLayout([{ key: "s1", box_x: 5, box_y: 9, waits: [] }])[0].box_x === 5, "a box already placed stays where it is");

  const loop = qcLoop();
  const arrows = F.arrowsOf(loop);
  say(arrows.some((x) => x.from === "s3" && x.to === "s2" && x.cycle), "an arrow that closes a loop is known as one");
  say(F.closesCircle([{ key: "s1", waits: [] }, { key: "s2", waits: [{ step: "s1" }] }], "s2", "s1"),
    "an arrow back to an earlier step closes a circle");
  say(F.arrowWords({ on: "overdue" }) === "if late" && F.arrowWords({ on: "exhausted" }) === "limit reached",
    "an arrow says what sets it off");

  const rep = { key: "s2", title: "Collect", repeat_unit: "month", repeat_day: 7, repeat_until_step: "s3", waits: [] };
  const hire = { key: "s3", title: "Hire", waits: [] };
  say(F.repeatWords(rep, [rep, hire]) === 'every month on the 7th, until "Hire" is done', `a repeat reads in words (${F.repeatWords(rep, [rep, hire])})`);
  say(F.repeatWords({ repeat_unit: "week", repeat_day: 1 }) === "every Monday, until stopped", "a repeat with no end runs until stopped");
  say(F.problemsIn([{ ...rep, question: "Ok?", answers: ["Yes", "No"] }, hire]).some((p) => p.includes("cannot ask a question")),
    "a repeat cannot ask a question");
  say(has(F.problemsIn([{ ...rep, repeat_day: 0 }, hire]), "pick the date"), "a monthly repeat needs its date");
  say(has(F.problemsIn([rep, { ...hire, waits: [{ step: "s2" }] }]), "only starts after"),
    "a repeat cannot wait for a step that waits for it");
  say(has(F.problemsIn([rep, hire, { key: "s4", title: "Chase", waits: [{ step: "s2", on: "overdue" }] }]), "never late as a whole"),
    "nothing waits on a repeat being late");
  say(F.definitionOf({ ...rep, due_base: "start", due_min: 60 }).due_base === "none", "a repeat takes its dates from its schedule");
  say(F.definitionOf({ key: "s1", repeat_until: "" }).repeat_until === null, "an empty end date is sent as nothing, never as an empty string");

  say(F.firstRound({ repeat_unit: "month", repeat_day: 7 }, "2026-12-05T10:00:00+05:30").startsWith("2026-12-07"), "a monthly repeat starts on its next date");
  say(F.firstRound({ repeat_unit: "month", repeat_day: 3 }, "2026-12-05T10:00:00+05:30").startsWith("2027-01-03"), "and rolls into next month once it has passed");
  say(F.firstRound({ repeat_unit: "month", repeat_day: 31 }, "2027-02-05T10:00:00+05:30").startsWith("2027-02-28"), "a 31st in a short month is its last day");
  say(F.firstRound({ repeat_unit: "week", repeat_day: 1 }, "2026-12-05T10:00:00+05:30").startsWith("2026-12-07"), "a weekly repeat starts on its next weekday (5 Dec is a Saturday)");
  say(F.firstRound({ repeat_unit: "week", repeat_day: 6 }, "2026-12-05T10:00:00+05:30").startsWith("2026-12-05"), "today counts when it is the day");

  const step = { id: "rp-1", run_id: "r", key: "s2", title: "Collect data", state: "open", round: 1, repeat_unit: "month", repeat_day: 7,
    doer_email: ME, owner_email: "raj@x.in", waits: [] };
  const t = F.fromStep(step, { now: NOW, config });
  say(t.recurrence && t.recurrence.unit === "month" && t.recurrence.every === 1 && t.due_at.startsWith("2026-12-07"),
    "a repeating step reaches its doer as a repeating task, due on its first day");
  const round2 = { ...t, id: "another-round", task_state: "ready" };
  const p1 = F.plan({ steps: [step], tasks: [{ ...t, task_state: "done" }, round2], me: ME, now: NOW, known: () => true, complete: true });
  say(!p1.finish.length && !p1.cancel.length && !p1.take.length, "a later round of a repeat is left alone while the repeat runs");
  const p2 = F.plan({ steps: [{ ...step, state: "done" }], tasks: [round2], me: ME, now: NOW, known: () => true, complete: true });
  say(p2.cancel.length === 1 && !p2.finish.length, "when the repeat ends, the round still open is cancelled, not marked done");
  const o = F.owed({ steps: [step], tasks: [{ ...t, task_state: "done" }], answers: {} });
  say(!o.report.length && !o.reopen.length, "finishing a round of a repeat owes the server nothing");
  const p3 = F.plan({ steps: [{ ...step, title: "Collect + clean data" }], tasks: [{ ...t, task_state: "ready" }], me: ME, now: NOW, known: () => true, complete: true });
  say(p3.retitle.length === 1 && p3.retitle[0].title === "Collect + clean data", "a step renamed by its owner renames the doer's task");
  say(F.stepStateWord(step, NOW) === "repeating", "a repeat in progress reads as repeating");
}

// --------------------------------------------------------- steps as tasks

const openStep = (over = {}) => ({
  id: "st-1", run_id: "r1", key: "s2", title: "Check QC on order 42", doer_email: "raj@x.in",
  owner_email: ME, run_title: "Prompt order 42", state: "open", round: 1,
  question: "Pass?", answers: ["Yes", "No"],
  starts_at: "2026-12-02T14:00:00+05:30", due_at: "2026-12-04T11:30:00+00:00",
  ...over,
});

{
  say(F.doerOf({ doer_email: "", owner_email: "Vishal@x.in" }) === "vishal@x.in", "HIS ANSWER: a step with no doer is the run owner's");
  say(F.stepTaskId("a", 1) === F.stepTaskId("a", 1), "a step's task id is derived, so two devices agree on it");
  say(F.stepTaskId("a", 1) !== F.stepTaskId("a", 2), "each time round a loop is a new task");
  say(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/.test(F.stepTaskId("a", 1)), "and it is shaped like the uuids the table takes");
  say(F.isMineNow(openStep(), "RAJ@x.in", NOW), "an open step is his when he is its doer");
  say(!F.isMineNow(openStep(), "hazrat@x.in", NOW), "and nobody else's");
  say(!F.isMineNow(openStep({ starts_at: "2026-12-02T18:00:00+05:30" }), "raj@x.in", NOW), "a step still on its timer has not arrived yet");
  say(!F.isMineNow(openStep({ state: "waiting" }), "raj@x.in", NOW), "a waiting step has not arrived");

  const t = F.fromStep(openStep(), { now: NOW, config });
  say(t.step_id === "st-1" && t.id === F.stepTaskId("st-1", 1), "the task knows which step it is");
  say(t.title === "Check QC on order 42", "the title is the step's, word for word");
  say(t.due_at === "2026-12-04T17:00:00+05:30" && t.has_time && t.date_precision === "time",
    "the step's due date arrives as an exact time in this phone's zone");
  say(t.task_state === "ready" && t.offer_id === "" && t.push_count === 0, "it is an ordinary open task");
  say(t.est_duration_min > 0 && t.significance >= 0 && t.significance <= 100, "it meets the table's checks");
  say(!canSend(t, []), "a step on a doer's list is not handed on: its owner says who does it");
  const plain = F.fromStep(openStep({ due_at: "" }), { now: NOW, config });
  say(plain.due_at === "2026-12-02T23:59:59+05:30" && !plain.has_time && plain.date_precision === "day",
    "a step with no date is due by the end of the day it arrives");
  const dated = F.fromStep(openStep({ title: "Call Arshad friday" }), { now: NOW, config });
  say(dated.title === "Call Arshad friday" && dated.due_at === "2026-12-04T17:00:00+05:30",
    "date words in a step's title are words, and never move its date");
}

{
  const known = (e) => e === ME;
  const steps = [
    openStep(),
    openStep({ id: "st-2", owner_email: "stranger@y.in", run_title: "Spam" }),
    openStep({ id: "st-3", doer_email: "hazrat@x.in" }),
  ];
  const p = F.plan({ steps, tasks: [], me: "raj@x.in", now: NOW, known, complete: true });
  say(p.take.map((s) => s.id).join() === "st-1", "a step from somebody known is taken");
  say(p.hold.map((s) => s.id).join() === "st-2", "a step from a stranger is held, not added");
  const mine = F.fromStep(steps[0], { now: NOW, config });
  const again = F.plan({ steps, tasks: [mine], me: "raj@x.in", now: NOW, known, complete: true });
  say(!again.take.length, "a step already taken is not taken twice");

  const gone = F.plan({ steps: [], tasks: [mine], me: "raj@x.in", now: NOW, known, complete: true });
  say(gone.remove.length === 1, "a task for a step he can no longer see is removed after a full pull");
  const failed = F.plan({ steps: [], tasks: [mine], me: "raj@x.in", now: NOW, known, complete: false });
  say(!failed.remove.length, "but never after a pull that did not finish");
  const moved = F.plan({ steps: [openStep({ doer_email: "divyal@x.in" })], tasks: [mine], me: "raj@x.in", now: NOW, known, complete: true });
  say(moved.remove.length === 1, "a step given to somebody else leaves his list");
  const ownerMoved = F.plan({ steps: [openStep({ doer_email: "", owner_email: "samrat@x.in" })],
    tasks: [F.fromStep(openStep({ doer_email: "" }), { now: NOW, config })], me: ME, now: NOW, known, complete: true });
  say(ownerMoved.remove.length === 1, "HIS ANSWER: a step that defaulted to the owner moves when the run is given away");
  const closed = F.plan({ steps: [openStep({ state: "cancelled" })], tasks: [mine], me: "raj@x.in", now: NOW, known, complete: true });
  say(closed.cancel.length === 1, "a step the run cancelled cancels his task, and leaves it on the Done tab");
  const elsewhere = F.plan({ steps: [openStep({ state: "done" })], tasks: [mine], me: "raj@x.in", now: NOW, known, complete: true });
  say(elsewhere.finish.length === 1, "a step finished on his other phone finishes the task here");
}

{
  const step = openStep();
  const task = { ...F.fromStep(step, { now: NOW, config }) };
  const o = (t, answers) => F.owed({ steps: [step], tasks: [t], answers });
  say(o({ ...task, task_state: "done" }, { [task.id]: "Yes" }).report[0]?.answer === "Yes", "a finished step reports its answer");
  say(o({ ...task, task_state: "done" }, {}).ask.length === 1, "a finished step whose question was never answered is asked again");
  say(o({ ...task, task_state: "done" }, { [task.id]: "Maybe" }).ask.length === 1, "an answer it does not offer is not an answer");
  say(o({ ...task, task_state: "cancelled" }, {}).reopen.length === 1, "HIS ANSWER: a doer cannot decline, so a cancelled step comes back");
  const noQ = openStep({ question: "", answers: [] });
  const t2 = F.fromStep(noQ, { now: NOW, config });
  say(F.owed({ steps: [noQ], tasks: [{ ...t2, task_state: "done" }], answers: {} }).report[0]?.answer === "", "a step with no question reports done with nothing");
  say(!F.owed({ steps: [{ ...step, state: "done" }], tasks: [{ ...task, task_state: "done" }], answers: {} }).report.length,
    "a step already done owes nothing");
  say(!F.owed({ steps: [{ ...step, round: 2 }], tasks: [{ ...task, task_state: "done" }], answers: {} }).report.length,
    "last time round's task does not finish this time round");
}

// -------------------------------------------------------------- the words

{
  const run = { id: "r1", task_id: "t1", state: "running" };
  const steps = [
    openStep({ run_id: "r1", pos: 1, title: "QC", doer_email: "raj@x.in", due_at: "2026-12-01T09:00:00+05:30" }),
    openStep({ id: "x2", run_id: "r1", pos: 2, title: "Dispatch", doer_email: "", owner_email: ME, due_at: "" }),
    openStep({ id: "x3", run_id: "r1", pos: 3, state: "waiting" }),
  ];
  const labelFor = (e) => (e === "raj@x.in" ? "Raj" : e);
  const said = F.runLabel({ id: "t1" }, { runs: [run], steps, me: ME, labelFor, now: NOW });
  say(said === "Waiting on Raj (QC), you (Dispatch) · 1 step overdue", `the owner's row says who it waits on and what is late (${said})`);
  say(F.runLabel({ id: "t1" }, { runs: [{ ...run, state: "closed" }], steps, me: ME, now: NOW }) === "Workflow closed", "a closed run says so");
  say(F.runLabel({ id: "nope" }, { runs: [run], steps, me: ME, now: NOW }) === "", "a task that is not a run says nothing");
  say(F.stepLabel({ step_id: "st-1" }, steps) === "Step in Prompt order 42 · asks: Pass?", "a doer's row says which run, and the question waiting for him");
  say(F.openCount(run, steps) === 3, "closing would cancel the open and the waiting steps");
  say(F.stepStateWord(steps[0], NOW) === "overdue" && F.stepStateWord({ state: "done", answer: "No" }, NOW) === "done · No",
    "a step's state reads in plain words");
  say(F.waitWords({ step: "s2", answer: "No" }, qcLoop()) === '"QC" is answered No', "a wait reads back as words");
  const m = F.splitMinutes(2880);
  say(m.n === 2 && m.unit === "days" && F.splitMinutes(90).unit === "minutes", "minutes split into the largest whole unit");
}

console.log(failed ? `\nCHECK FLOW: FAIL (${failed})` : "\nCHECK FLOW: PASS");
process.exit(failed ? 1 : 0);
