// Cascade — the workflow screens (session 164).
//
//   mountFlows    every workflow he owns, his templates, and steps from people
//                 he does not know yet
//   mountBuilder  one template or one run, step by step: make it, change it,
//                 start it, give it away, close it
//   heldStrip     the strip at the foot of the list, drawn only while a step
//                 from somebody new is waiting to be taken
//
// THE RULES ARE IN `flow.js` AND THE DATABASE; this file draws them. Every
// sentence that judges a workflow (`problemsIn`, `runLabel`, `waitWords`,
// `stepStateWord`) is written there, where a check can read it.
//
// ANY INPUT THAT CAN HOLD A CARET IS BUILT ONCE AND NEVER REDRAWN (sessions 99,
// 107, 110, 124). Typing in a step's title changes the model and the words that
// show that title elsewhere, in place. Only a PRESS (a chip, a select, a move,
// an add or a remove) rebuilds the step cards, and a press has already taken
// the caret away.

const v = new URL(import.meta.url).search;
const { el, button } = await import(`./mvp.paint.js${v}`);
const { nowLocal } = await import(`./mvp.clock.js${v}`);
const { partAConfig } = await import(`./config.js${v}`);
const { resolve } = await import(`./resolve.js${v}`);
const { tasks } = await import(`./store.select.js${v}`);
const { ask } = await import(`./mvp.dialog.js${v}`);
const F = await import(`./flow.js${v}`);
const B = await import(`./flow.bridge.js${v}`);
const people = await import(`./people.bridge.js${v}`);
const { mountCanvas } = await import(`./mvp.canvas.js${v}`);

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `Fri 4 Dec, 5:00pm`, read in this phone's own clock. */
function fmtWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours(), m = d.getMinutes();
  const clock = `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
  return `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}, ${clock}`;
}

/** A task from a typed line, read by the same engine every capture is. */
function taskFromLine(line) {
  return resolve({
    typed_line: line,
    chip_spans: [], type_chip_tap: null, significance_tap: null,
    duration_tap: null, firmness_tap: null, notes_text: "",
    bound_task_id: null, row_action: null,
    now: nowLocal(), new_id: crypto.randomUUID(), config: partAConfig, existing_tasks: [],
  }).task;
}

function section(root, name) {
  const wrap = el("div", "flow-section");
  wrap.appendChild(el("div", "flow-section-name", name));
  root.appendChild(wrap);
  return wrap;
}

// =================================================================== home

export function mountFlows(root, on) {
  let alive = true;

  async function draw() {
    if (!alive) return;
    const [flows, runs, steps] = await Promise.all([B.knownFlows(), B.knownRuns(), B.knownSteps()]);
    const me = B.myEmail();
    const now = nowLocal();
    root.innerHTML = "";

    const bar = el("div", "bar");
    bar.appendChild(button("act pill", "‹ Back", () => on.close()));
    root.appendChild(bar);
    const head = el("div", "head-block");
    const left = el("div", "");
    left.append(el("div", "kicker", "WORKFLOWS"), el("h1", "head-title", "Workflows"));
    head.appendChild(left);
    root.appendChild(head);

    // FROM SOMEBODY NEW (settled 2 Dec: automatic only from people already
    // known). Taking one makes them known, so this happens once per person.
    const held = B.held();
    if (held.length) {
      const s = section(root, "From someone new");
      for (const step of held) {
        const row = el("div", "given-row");
        row.appendChild(el("div", "given-title", step.title));
        row.appendChild(el("div", "given-who",
          `from ${on.labelFor(step.owner_email)} · in ${step.run_title}`
          + (step.due_at ? ` · due ${fmtWhen(step.due_at)}` : "")));
        const acts = el("div", "alarm-acts");
        acts.appendChild(button("act pill", "Take it", async () => {
          await B.take(step);
          on.say?.(`"${step.title}" is on your list.`);
          draw();
        }));
        acts.appendChild(button("act pill danger", "Never from them", async () => {
          const ok = await ask([`Block ${step.owner_email}? Nothing they send will reach you, and they are not told.`], "Block");
          if (!ok) return;
          const out = await B.refuseFrom(step);
          on.say?.(out?.ok === false ? out.why : `Blocked ${step.owner_email}.`);
          draw();
        }));
        row.appendChild(acts);
        s.appendChild(row);
      }
    }

    const live = runs.filter((r) => r.state === "running" || r.state === "waiting");
    if (live.length) {
      const s = section(root, "Running");
      for (const run of live) {
        const row = button("given-row received-row", "", () => on.openBuilder({ mode: "run", runId: run.id }));
        row.appendChild(el("div", "given-title", run.title));
        const said = F.runLabel({ id: run.task_id }, { runs, steps, me, labelFor: on.labelFor, now });
        if (said) row.appendChild(el("div", "given-who", said));
        s.appendChild(row);
      }
    }

    const t = section(root, "Templates");
    t.appendChild(button("act pill flow-new", "+ New template", () => on.openBuilder({ mode: "template" })));
    for (const flow of flows) {
      const row = el("div", "given-row");
      row.appendChild(el("div", "given-title", flow.title));
      const n = (flow.steps ?? []).length;
      row.appendChild(el("div", "given-who", n === 1 ? "1 step" : `${n} steps`));
      const acts = el("div", "alarm-acts");
      acts.appendChild(button("act pill", "Start", () => on.openBuilder({ mode: "start", flowId: flow.id })));
      acts.appendChild(button("act pill", "Edit", () => on.openBuilder({ mode: "template", flowId: flow.id })));
      acts.appendChild(button("act pill danger", "Delete", async () => {
        const ok = await ask([`Delete the template "${flow.title}"? Workflows already made from it are not touched.`], "Delete");
        if (!ok) return;
        const out = await B.deleteFlow(flow.id);
        on.say?.(out.ok ? `Deleted "${flow.title}".` : out.why);
        draw();
      }));
      row.appendChild(acts);
      t.appendChild(row);
    }

    const over = runs.filter((r) => r.state === "done" || r.state === "closed").slice(0, 20);
    if (over.length) {
      const s = section(root, "Finished");
      for (const run of over) {
        const row = el("div", "given-row");
        row.appendChild(button("alarm-title", run.title, () => on.openBuilder({ mode: "run", runId: run.id })));
        row.appendChild(el("div", "given-who",
          `${run.state === "done" ? "Done" : "Closed"}${run.closed_at ? ` · ${fmtWhen(run.closed_at)}` : ""}`));
        const acts = el("div", "alarm-acts");
        acts.appendChild(button("act pill danger", "Remove", async () => {
          const out = await B.deleteRun(run);
          on.say?.(out.ok ? `Removed "${run.title}".` : out.why);
          draw();
        }));
        row.appendChild(acts);
        s.appendChild(row);
      }
    }
  }

  draw();
  B.refresh().then((out) => { if (out && !out.ok) on.say?.(out.why); }).catch(() => {});
  const again = () => { draw().catch(() => {}); };
  window.addEventListener("cascade:flows-changed", again);
  return {
    unmount() {
      alive = false;
      window.removeEventListener("cascade:flows-changed", again);
    },
  };
}

// ================================================================ builder

const MODE_HEAD = {
  template: ["TEMPLATE", "A workflow to reuse"],
  start: ["NEW WORKFLOW", "Start a workflow"],
  run: ["WORKFLOW", "Workflow"],
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * THE COMPUTER, his answer: "the whole canvas is only editable on computer".
 * A fine pointer and room for the canvas beside its panel. A phone, and the
 * APK on one, views the drawing and edits a step's details only.
 */
const onComputer = () => matchMedia("(pointer: fine)").matches && window.innerWidth >= 900;

/**
 * THE BUILDER, ONE CANVAS (session 167, build 83, his answers of 5 Dec).
 *
 * A workflow is steps and arrows and nothing else. An arrow is a wait drawn
 * from the step waited on: "when done", "when the answer is ___", "when late",
 * or "when the go-back limit is reached". Parallel is two arrows out of one
 * step; a join is the step they meet at, set to wait for all or for any one.
 * Going back is an arrow with an answer that points back round a loop.
 *
 * Mid-flow: what has happened is locked; what has not may change. The rules
 * are `F.STARTED_EDITABLE` and `F.editPlan`; this screen only offers what
 * they will accept.
 */
export function mountBuilder(root, on) {
  const mode = on.mode;
  const computer = onComputer();
  let steps = [];
  let flowId = on.flowId ?? null;
  let runRec = null;
  let taskRec = null;
  let giveMode = "me";
  let busy = false;
  let dirty = false;
  let sel = null;
  let canvas = null;

  const finished = () => Boolean(runRec && (runRec.state === "done" || runRec.state === "closed"));
  /** The engine has acted on it: only `F.STARTED_EDITABLE` may change. */
  const started = (s) => mode === "run" && Boolean(s?.state) && s.state !== "waiting";
  const fullEdit = (s) => !finished() && !started(s);
  const over = (s) => ["done", "skipped", "cancelled"].includes(s?.state);
  const canLayout = () => computer && !finished() && !(mode === "run" && !runRec);
  const nameOf = (s) => s?.title || "Untitled step";
  const byKey = (k) => steps.find((s) => s.key === k);

  // ------------------------------------------------------------- skeleton

  root.innerHTML = "";
  const bar = el("div", "bar");
  bar.appendChild(button("act pill", "‹ Back", () => on.close()));
  const head = el("div", "head-block");
  const left = el("div", "");
  const kicker = el("div", "kicker", MODE_HEAD[mode][0]);
  const h1 = el("h1", "head-title", MODE_HEAD[mode][1]);
  left.append(kicker, h1);
  head.appendChild(left);

  const status = el("div", "flow-status");
  const titleLabel = el("div", "flow-label", "");
  const titleBox = el("input", "flow-title");
  titleBox.type = "text";
  const pickRow = el("div", "flow-pick");
  const ownerRow = el("div", "flow-owner");
  const giveBox = el("input", "flow-give");
  giveBox.type = "email";
  giveBox.placeholder = "their email";
  giveBox.setAttribute("list", "flow-people");
  const peopleList = el("datalist", "");
  peopleList.id = "flow-people";

  const tools = el("div", "cv-tools");
  const body = el("div", "cv-body" + (computer ? " cv-body-wide" : ""));
  const host = el("div", "cv-host");
  const side = el("div", "cv-side");
  const problemsBox = el("div", "flow-problems");
  body.append(host, side);
  const acts = el("div", "alarm-acts flow-acts");

  root.append(bar, head, status, titleLabel, titleBox, pickRow, ownerRow, tools, body, problemsBox, acts, peopleList);

  titleBox.addEventListener("input", () => { dirty = true; paintProblems(); });
  giveBox.addEventListener("input", () => paintProblems());

  // ------------------------------------------------------------ problems

  function problems() {
    const out = F.problemsIn(steps);
    const name = titleBox.value.trim();
    if (mode === "template" && !name) out.unshift("The template needs a name.");
    if (mode === "start" && !taskRec && !name) out.unshift("Type the task this workflow is for.");
    if (mode === "start" && giveMode === "other" && !/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(giveBox.value.trim())) {
      out.unshift("Type the email of the person who will own it.");
    }
    return out;
  }

  function paintProblems() {
    const list = finished() ? [] : problems();
    problemsBox.innerHTML = "";
    for (const p of list) problemsBox.appendChild(el("div", "flow-problem", p));
    const save = acts.querySelector("[data-save]");
    if (save) save.disabled = Boolean(list.length) || busy;
  }

  function changed(what) {
    dirty = true;
    if (what !== "move") drawSide();
    paintProblems();
  }

  // --------------------------------------------------------------- tools

  function drawTools() {
    tools.innerHTML = "";
    if (finished()) return;
    if (!computer) {
      tools.appendChild(el("div", "alarm-note cv-note",
        "On a phone the drawing is fixed. Tap a step to change its name, its doer or its due date. Add steps and draw arrows on a computer."));
      return;
    }
    const add = el("div", "cv-palette");
    add.append(
      button("act pill", "+ Step", () => addStep("step")),
      button("act pill", "+ Question", () => addStep("question")),
      button("act pill", "+ Repeat", () => addStep("repeat")),
    );
    tools.append(add, el("div", "alarm-note cv-note",
      "Drag a box to move it. Drag from the dot on its right edge to another box to draw an arrow. Click an arrow, then drag its middle dot to curve it. Delete removes what is picked."));
  }

  /**
   * WHERE A NEW BOX GOES: to the right of the step picked, as the next one
   * usually is, or in the middle of the view; then down until it covers no
   * other box.
   */
  function freeSpot() {
    const picked = sel?.type === "step" ? byKey(sel.key) : null;
    let at = picked ? { x: picked.box_x + F.BOX_W + 72, y: picked.box_y } : canvas.centre();
    const hits = (p) => steps.some((o) => Math.abs(o.box_x - p.x) < F.BOX_W + 16 && Math.abs(o.box_y - p.y) < F.BOX_H + 16);
    for (let i = 0; i < 40 && hits(at); i++) at = { x: at.x, y: at.y + F.BOX_H + 32 };
    return at;
  }

  function addStep(kind, x, y) {
    const s = F.blankStep(F.nextKey(steps));
    const at = x === undefined ? freeSpot() : { x, y };
    s.box_x = at.x;
    s.box_y = at.y;
    if (kind === "question") { s.question = "Which way?"; s.answers = ["Yes", "No"]; }
    if (kind === "repeat") { s.repeat_unit = "week"; s.repeat_day = 1; }
    steps.push(s);
    sel = { type: "step", key: s.key };
    canvas.pick(sel);
    canvas.reveal(s);
    changed();
    side.querySelector(".cv-f-title")?.focus();
  }

  // ------------------------------------------------------------ arrows

  /**
   * WHAT A DROPPED ARROW MAY MEAN, from these two steps. An arrow back round a
   * loop can only be a go-back: it needs an answer, and the step it leaves
   * goes back on that answer a set number of times.
   */
  function connectOptions(from, to) {
    if (mode === "run" && started(to)) {
      return [{ note: `"${nameOf(to)}" has already started, so nothing new can lead into it.` }];
    }
    const circle = F.closesCircle(steps, from.key, to.key);
    const out = [];
    const add = (wait, label, hint) => out.push({ label, hint, apply: () => addArrow(from, to, wait) });
    if (!circle) add({ step: from.key, on: "done" }, "When done", "then");
    for (const a of from.question ? from.answers ?? [] : []) {
      add({ step: from.key, on: "done", answer: a }, `When the answer is ${a}`, circle ? "go back" : "if / else");
    }
    if (!circle && !from.repeat_unit) add({ step: from.key, on: "overdue" }, "When late", from.due_base === "none" ? "give it a due date" : "escalate");
    if (from.loop_answer) add({ step: from.key, on: "exhausted" }, "When the go-back limit is reached", "the way out");
    if (circle && !from.question) {
      out.push({ note: `An arrow back to an earlier step goes back on an answer. Make "${nameOf(from)}" a question first.` });
    }
    return out;
  }

  function addArrow(from, to, wait) {
    const sig = (w) => `${w.step}|${w.on}|${w.answer ?? ""}`;
    if ((to.waits ?? []).some((w) => sig(w) === sig(wait))) { on.say?.("That arrow is already there."); return; }
    to.waits = [...(to.waits ?? []), wait];
    syncLoop(from);
    sel = { type: "arrow", to: to.key, index: to.waits.length - 1 };
    canvas.pick(sel);
    changed();
  }

  /**
   * THE GO-BACK ANSWER FOLLOWS THE ARROWS. A step goes back on the answer its
   * loop-closing arrow carries, a set number of times; with no such arrow it
   * does not go back at all.
   */
  function syncLoop(from) {
    if (!from) return;
    const back = F.arrowsOf(steps).filter((a) => a.from === from.key && a.cycle && a.answer);
    if (!back.length) { from.loop_answer = ""; from.loop_limit = 0; return; }
    if (!back.some((a) => a.answer === from.loop_answer)) from.loop_answer = back[0].answer;
    if (!(from.loop_limit >= 1)) from.loop_limit = 2;
  }

  function arrowAt(s) {
    const to = byKey(s.to);
    const w = to?.waits?.[s.index];
    if (!w) return null;
    const a = F.arrowsOf(steps).find((x) => x.to === s.to && x.index === s.index);
    return { to, wait: w, from: byKey(w.step), arrow: a };
  }

  // ------------------------------------------------------------- delete

  async function deleteSel(s) {
    if (finished()) return;
    if (s.type === "arrow") {
      const at = arrowAt(s);
      if (!at) return;
      if (mode === "run" && started(at.to)) { on.say?.(`"${nameOf(at.to)}" has started, so what led into it stays.`); return; }
      at.to.waits.splice(s.index, 1);
      syncLoop(at.from);
      sel = null;
      canvas.pick(null);
      changed();
      return;
    }
    const st = byKey(s.key);
    if (!st) return;
    if (mode === "run" && (st.state === "done" || st.state === "cancelled")) {
      on.say?.(`"${nameOf(st)}" has finished, so it stays: it is part of what happened.`);
      return;
    }
    if (mode === "run" && st.state === "open") {
      const who = F.doerOf(st);
      const ok = await ask([
        `Take "${nameOf(st)}" out now?`,
        `It is in progress. It comes off ${who === B.myEmail() ? "your" : `${on.labelFor?.(who) ?? who}'s`} list when you save, and they are told.`,
      ], "Take it out");
      if (!ok) return;
    }
    steps = steps.filter((x) => x.key !== st.key);
    for (const x of steps) {
      x.waits = (x.waits ?? []).filter((w) => w.step !== st.key);
      if (x.repeat_until_step === st.key) x.repeat_until_step = "";
    }
    for (const x of steps) syncLoop(x);
    sel = null;
    canvas.pick(null);
    changed();
  }

  // -------------------------------------------------------------- looks

  function stepLook(s) {
    if (mode !== "run" || !s.state) return "";
    if (s.state === "open") {
      if (!s.repeat_unit && s.due_at && Date.parse(s.due_at) < Date.parse(nowLocal())) return "late";
      return "open";
    }
    if (s.state === "done") return "done";
    if (s.state === "skipped" || s.state === "cancelled") return "gone";
    return "waiting";
  }

  function stepSub(s) {
    const who = F.normalise(s.doer_email);
    const me = B.myEmail();
    const owner = mode === "run" ? F.normalise(runRec?.owner_email) : me;
    const name = !who ? (owner === me ? "you" : on.labelFor?.(owner) ?? "owner")
      : who === me ? "you" : on.labelFor?.(who) ?? who;
    const parts = [name];
    if (mode === "run" && s.state) parts.push(F.stepStateWord(s, nowLocal()));
    else if (s.repeat_unit) parts.push(F.repeatWords(s, steps).split(",")[0]);
    return parts.join(" · ");
  }

  /** On a run: the path taken in bold, the paths that never will be faded. */
  function arrowLook(a, from) {
    if (mode !== "run" || !from?.state) return "";
    if (from.state === "skipped" || from.state === "cancelled") return "dim";
    if (from.state !== "done") return "";
    if (a.on === "exhausted") return from.exhausted ? "on" : "dim";
    if (a.on === "overdue") return "";
    if (a.answer) return from.answer === a.answer ? "on" : "dim";
    return "on";
  }

  // --------------------------------------------------------------- side

  function field(labelText, node) {
    const row = el("label", "cv-field");
    row.append(el("span", "flow-k", labelText), node);
    return row;
  }

  function input(cls, value, onInput, { type = "text", disabled = false, placeholder = "" } = {}) {
    const n = el("input", `flow-step-title ${cls}`);
    n.type = type;
    n.value = value ?? "";
    n.placeholder = placeholder;
    n.disabled = Boolean(disabled);
    n.addEventListener(type === "date" || type === "number" ? "change" : "input", () => onInput(n.value));
    return n;
  }

  function chips(options, current, onPick, disabled) {
    const row = el("div", "taps flow-chips");
    for (const [value, text] of options) {
      const c = button("chip" + (value === current ? " on" : ""), text, () => { if (!disabled) onPick(value); });
      c.disabled = Boolean(disabled);
      row.appendChild(c);
    }
    return row;
  }

  function drawSide() {
    side.innerHTML = "";
    if (sel?.type === "step" && byKey(sel.key)) { stepPanel(byKey(sel.key)); return; }
    if (sel?.type === "arrow" && arrowAt(sel)) { arrowPanel(arrowAt(sel)); return; }
    sel = null;
    side.appendChild(el("div", "cv-side-head", mode === "run" ? "This run" : "Nothing picked"));
    side.appendChild(el("div", "alarm-note", computer
      ? "Click a step or an arrow to change it. Double-click the canvas to add a step there."
      : "Tap a step to see it and change its details."));
    if (mode === "run") {
      const key = el("div", "cv-legend");
      for (const [cls, words] of [["done", "done"], ["open", "in progress"], ["late", "overdue"], ["waiting", "waiting"], ["gone", "skipped or cancelled"]]) {
        const item = el("span", "cv-legend-item");
        item.append(el("span", `cv-swatch cv-${cls}`), el("span", "", words));
        key.appendChild(item);
      }
      side.appendChild(key);
    }
  }

  function stepPanel(s) {
    const full = fullEdit(s);
    const live = !finished() && !over(s);
    const design = full && computer;
    const kind = s.repeat_unit ? "repeat" : s.question ? "question" : "step";

    const top = el("div", "cv-side-head", mode === "run" && s.state ? `Step · ${F.stepStateWord(s, nowLocal())}` : "Step");
    side.appendChild(top);

    side.appendChild(field("Name", input("cv-f-title", s.title, (val) => { s.title = val; canvas.draw(); changed("move"); },
      { disabled: finished(), placeholder: "e.g. Check sensor" })));
    const who = input("cv-f-who", s.doer_email, (val) => { s.doer_email = val; canvas.draw(); changed("move"); },
      { type: "email", disabled: !live, placeholder: "their email, or empty for the owner" });
    who.setAttribute("list", "flow-people");
    side.appendChild(field("Who does it", who));
    if (mode === "run" && s.state === "open" && F.normalise(s.doer_email) !== F.normalise(original.get(s.key)?.doer_email ?? s.doer_email)) {
      side.appendChild(el("div", "alarm-note", "Saved, it comes off the old doer's list and they are told."));
    }

    if (design) {
      side.appendChild(field("Kind", chips([["step", "Step"], ["question", "Question"], ["repeat", "Repeat"]], kind, (k) => {
        if (k === "step") { s.question = ""; s.answers = []; s.loop_answer = ""; s.loop_limit = 0; s.repeat_unit = ""; }
        if (k === "question") { s.repeat_unit = ""; if (!s.question) { s.question = "Which way?"; s.answers = ["Yes", "No"]; } }
        if (k === "repeat") { s.question = ""; s.answers = []; s.loop_answer = ""; s.loop_limit = 0; s.repeat_unit = s.repeat_unit || "week"; s.repeat_day = s.repeat_day || 1; }
        canvas.draw();
        changed();
      })));
    } else if (kind !== "step") {
      side.appendChild(el("div", "alarm-note", kind === "repeat" ? `Repeats ${F.repeatWords(s, steps)}.` : `Asks: ${s.question} (${(s.answers ?? []).join(", ")})`));
    }

    if (kind === "question" && design) {
      side.appendChild(field("Question", input("cv-f-q", s.question, (val) => { s.question = val; changed("move"); })));
      side.appendChild(field("Answers", input("cv-f-a", (s.answers ?? []).join(", "), (val) => {
        s.answers = F.answersFrom(val);
        canvas.draw();
        changed("move");
      }, { placeholder: "e.g. agrees, declines, wants a call" })));
      side.appendChild(el("div", "alarm-note", "Each answer can have its own arrow out. Draw one per path; there can be as many as you need."));
    }

    if (kind === "repeat") {
      if (design) {
        side.appendChild(field("Every", chips([["day", "Day"], ["week", "Week"], ["month", "Month"]], s.repeat_unit, (u) => {
          s.repeat_unit = u;
          s.repeat_day = u === "day" ? 0 : u === "week" ? (s.repeat_day >= 1 && s.repeat_day <= 7 ? s.repeat_day : 1) : (s.repeat_day || 1);
          canvas.draw();
          changed();
        })));
        if (s.repeat_unit === "week") {
          side.appendChild(field("On", chips(WEEKDAYS.map((d, i) => [i + 1, d]), s.repeat_day, (d) => { s.repeat_day = d; canvas.draw(); changed(); })));
        }
        if (s.repeat_unit === "month") {
          const n = input("cv-f-day", String(s.repeat_day || 1), (val) => { s.repeat_day = Math.max(1, Math.min(31, Math.trunc(Number(val) || 1))); canvas.draw(); changed(); }, { type: "number" });
          n.min = "1"; n.max = "31";
          side.appendChild(field("On day", n));
        }
      }
      // THE END MAY CHANGE WHILE IT RUNS (`F.STARTED_EDITABLE`): a repeat that
      // should go on longer, or stop sooner, is the commonest edit there is.
      const endOk = !finished() && (full || (s.state === "open"));
      side.appendChild(field("Ends on", input("cv-f-until", s.repeat_until ?? "", (val) => { s.repeat_until = val || null; changed("move"); },
        { type: "date", disabled: !endOk })));
      const stopSel = el("select", "flow-select");
      stopSel.disabled = !endOk;
      stopSel.appendChild(Object.assign(el("option", "", "no step"), { value: "" }));
      for (const x of steps) {
        if (x.key === s.key) continue;
        const o = el("option", "", nameOf(x));
        o.value = x.key;
        if (x.key === s.repeat_until_step) o.selected = true;
        stopSel.appendChild(o);
      }
      stopSel.addEventListener("change", () => { s.repeat_until_step = stopSel.value; changed(); });
      side.appendChild(field("Or when done", stopSel));
      side.appendChild(el("div", "alarm-note", "Whichever comes first ends it. With neither, it repeats until you stop it. The arrows out of it start once it ends."));
      if (mode === "run" && s.state === "open" && !finished()) {
        side.appendChild(button("act pill", "Stop repeating now", async () => {
          if (dirty) { on.say?.("Save your changes first."); return; }
          const ok = await ask([`Stop "${nameOf(s)}" repeating?`, "The steps after it start now."], "Stop it");
          if (!ok) return;
          const out = await B.stopRepeat(s);
          on.say?.(out.ok ? `"${nameOf(s)}" has stopped repeating.` : out.why);
          if (out.ok) await load();
        }));
      }
    }

    if ((s.waits ?? []).length >= 2 && design) {
      side.appendChild(field("Starts when", chips([[0, "All arrows in"], [1, "Any one"]], s.need === 1 ? 1 : 0, (n) => {
        s.need = n;
        if (n === 0) s.cancel_rest = false;
        changed();
      })));
      if (s.need === 1) {
        const c = el("label", "flow-check");
        const box = el("input", "");
        box.type = "checkbox";
        box.checked = Boolean(s.cancel_rest);
        box.addEventListener("change", () => { s.cancel_rest = box.checked; changed("move"); });
        c.append(box, el("span", "", "Cancel the others once it starts"));
        side.appendChild(c);
      }
    }

    if (!s.repeat_unit) {
      const dueRow = el("div", "flow-row");
      const base = el("select", "flow-select");
      for (const [val, words] of [["none", "No due date"], ["start", "after the workflow starts"], ["open", "after this step starts"]]) {
        const o = el("option", "", words);
        o.value = val;
        if (val === s.due_base) o.selected = true;
        base.appendChild(o);
      }
      base.disabled = !full;
      const { n, unit } = F.splitMinutes(s.due_min);
      const num = el("input", "num flow-num");
      num.type = "number"; num.min = "0"; num.value = String(n || 1);
      const un = el("select", "flow-select");
      for (const u of ["minutes", "hours", "days"]) {
        const o = el("option", "", u); o.value = u; if (u === (n ? unit : "days")) o.selected = true; un.appendChild(o);
      }
      const setDue = () => {
        s.due_base = base.value;
        s.due_min = base.value === "none" ? 0 : Math.max(0, Math.trunc(Number(num.value) || 0)) * F.UNIT_MIN[un.value];
        num.style.display = un.style.display = base.value === "none" ? "none" : "";
        changed("move");
      };
      num.disabled = un.disabled = !full;
      base.addEventListener("change", setDue);
      num.addEventListener("change", setDue);
      un.addEventListener("change", setDue);
      num.style.display = un.style.display = s.due_base === "none" ? "none" : "";
      dueRow.append(num, un, base);
      side.appendChild(field("Due", dueRow));
      if (design) {
        const d = F.splitMinutes(s.delay_min);
        const dn = el("input", "num flow-num");
        dn.type = "number"; dn.min = "0"; dn.value = String(d.n);
        const du = el("select", "flow-select");
        for (const u of ["minutes", "hours", "days"]) { const o = el("option", "", u); o.value = u; if (u === d.unit) o.selected = true; du.appendChild(o); }
        const setDelay = () => { s.delay_min = Math.max(0, Math.trunc(Number(dn.value) || 0)) * F.UNIT_MIN[du.value]; changed("move"); };
        dn.addEventListener("change", setDelay);
        du.addEventListener("change", setDelay);
        const r = el("div", "flow-row");
        r.append(dn, du);
        side.appendChild(field("Wait first", r));
      }
    }

    if (mode === "run") {
      const facts = [];
      if (s.due_at && !s.repeat_unit) facts.push(`due ${fmtWhen(s.due_at)}`);
      if (s.done_at) facts.push(`finished ${fmtWhen(s.done_at)}`);
      if (s.answer) facts.push(`answered ${s.answer}`);
      if (facts.length) side.appendChild(el("div", "alarm-note", facts.join(" · ")));
    }

    if (computer && !finished() && !(mode === "run" && (s.state === "done" || s.state === "cancelled"))) {
      side.appendChild(button("act pill danger cv-del", mode === "run" && s.state === "open" ? "Take this step out" : "Delete step",
        () => deleteSel({ type: "step", key: s.key })));
    }
  }

  function arrowPanel({ to, wait, from, arrow }) {
    const may = computer && fullEdit(to);
    side.appendChild(el("div", "cv-side-head", "Arrow"));
    side.appendChild(el("div", "cv-arrow-line", `${nameOf(from)}  →  ${nameOf(to)}`));
    const options = [];
    if (!arrow?.cycle) options.push(["done|", "When done"]);
    for (const a of from?.question ? from.answers ?? [] : []) options.push([`done|${a}`, `When ${a}`]);
    if (!arrow?.cycle && !from?.repeat_unit) options.push(["overdue|", "When late"]);
    if (from?.loop_answer) options.push(["exhausted|", "Limit reached"]);
    const current = `${wait.on}|${wait.answer ?? ""}`;
    side.appendChild(field("Starts", chips(options, current, (val) => {
      const [onWhat, ans] = val.split("|");
      const next = { step: wait.step, on: onWhat };
      if (ans) next.answer = ans;
      if (wait.bend) next.bend = wait.bend;
      to.waits[sel.index] = next;
      syncLoop(from);
      canvas.draw();
      changed();
    }, !may)));
    if (arrow?.cycle && wait.answer && from?.loop_answer === wait.answer) {
      const n = el("input", "num flow-num");
      n.type = "number"; n.min = "1"; n.value = String(from.loop_limit || 1);
      n.disabled = !(computer && fullEdit(from));
      n.addEventListener("change", () => { from.loop_limit = Math.max(1, Math.trunc(Number(n.value) || 1)); canvas.draw(); changed(); });
      const r = el("div", "flow-times");
      r.append(el("span", "", "Go back at most"), n, el("span", "", "times"));
      side.appendChild(r);
      side.appendChild(el("div", "alarm-note", `After that, "${wait.answer}" follows the arrow marked "limit reached" out of "${nameOf(from)}". Draw one if it is not there.`));
    }
    if (wait.on === "overdue" && from?.due_base === "none") {
      side.appendChild(el("div", "alarm-note", `"${nameOf(from)}" needs a due date for this arrow to fire.`));
    }
    if (computer && !finished()) {
      const row = el("div", "cv-row");
      if (wait.bend) row.appendChild(button("act pill", "Straighten", () => { delete wait.bend; canvas.draw(); changed(); }));
      if (fullEdit(to)) row.appendChild(button("act pill danger", "Delete arrow", () => deleteSel(sel)));
      side.appendChild(row);
    }
  }

  // ------------------------------------------------------------- canvas

  function mountTheCanvas() {
    canvas?.destroy();
    canvas = mountCanvas(host, {
      getSteps: () => steps,
      canLayout,
      canConnectFrom: (s) => mode !== "run" || !["skipped", "cancelled"].includes(s.state),
      connectOptions,
      stepLook,
      stepSub,
      arrowLook,
      onSelect: (next) => { sel = next; drawSide(); },
      onChange: (what) => changed(what),
      onDelete: (s) => deleteSel(s),
      onAddAt: (x, y) => addStep("step", x, y),
    });
  }

  // -------------------------------------------------------------- actions

  function drawActs() {
    acts.innerHTML = "";
    const say = (text) => on.say?.(text);
    const run = async (fn) => {
      if (busy) return;
      busy = true;
      paintProblems();
      try { await fn(); } finally { busy = false; paintProblems(); }
    };

    if (mode === "template") {
      const save = button("act pill go", "Save template", () => run(async () => {
        const out = await B.saveFlow({ id: flowId, title: titleBox.value, steps });
        if (!out.ok) { say(out.why); return; }
        dirty = false;
        say(`Saved "${out.flow.title}".`);
        on.close();
      }));
      save.dataset.save = "1";
      acts.appendChild(save);
      return;
    }

    if (mode === "start") {
      const save = button("act pill go", "Start the workflow", () => run(async () => {
        let task = taskRec;
        if (!task) {
          task = taskFromLine(titleBox.value.trim());
          if (!task.title) { say("Type the task this workflow is for."); return; }
          await tasks.add(task);
        }
        const giveTo = giveMode === "other" ? { to: giveBox.value.trim() } : null;
        const out = await B.startRun({ task, steps, title: task.title, flowId, giveTo });
        if (!out.ok) {
          say(taskRec ? out.why : `"${task.title}" is on your list, but the workflow did not start: ${out.why}`);
          return;
        }
        dirty = false;
        say(out.given
          ? (out.queued
            ? `Waiting for a signal to send it to ${giveTo.to}. It starts when they accept.`
            : `Sent to ${giveTo.to}. It starts when they accept.`)
          : `Started "${task.title}".`);
        on.close();
      }));
      save.dataset.save = "1";
      acts.appendChild(save);
      return;
    }

    // RUN
    if (!runRec) return;
    if (!finished()) {
      const save = button("act pill go", "Save changes", () => run(async () => {
        const out = await B.editRun(runRec, steps, titleBox.value);
        say(out.ok ? "Saved. The workflow moves on from here." : out.why);
        if (out.ok) { dirty = false; await load(); }
      }));
      save.dataset.save = "1";
      acts.appendChild(save);
      if (runRec.state === "waiting") {
        acts.appendChild(button("act pill", "Start it now", () => run(async () => {
          const out = await B.startWaiting(runRec);
          say(out.ok ? "Started." : out.why);
          if (out.ok) await load();
        })));
      }
    }
    acts.appendChild(button("act pill", "Save as a template", () => run(async () => {
      const out = await B.saveRunAsFlow(runRec, titleBox.value.trim() || runRec.title);
      say(out.ok ? `Saved as the template "${out.flow.title}".` : out.why);
    })));
    if (!finished()) {
      acts.appendChild(button("act pill danger", "Close the workflow", () => run(async () => {
        const open = F.openCount(runRec, await B.knownSteps());
        const ok = await ask([
          `Close "${runRec.title}"?`,
          open ? `${open === 1 ? "1 step that has not finished is" : `${open} steps that have not finished are`} cancelled for everyone.` : "",
        ], "Close it");
        if (!ok) return;
        const out = await B.closeRun(runRec);
        say(out.ok ? `Closed "${runRec.title}".` : out.why);
        if (out.ok) on.close();
      })));
    }
  }

  // ------------------------------------------------------------- loading

  const copy = (list) => (list ?? []).map((s) => ({ ...s, answers: [...(s.answers ?? [])], waits: (s.waits ?? []).map((w) => ({ ...w, ...(w.bend ? { bend: [...w.bend] } : {}) })) }));
  let original = new Map();

  async function load() {
    const [flows, runs, all] = await Promise.all([B.knownFlows(), B.knownRuns(), B.knownSteps()]);
    const contactCards = await people.contacts().catch(() => []);
    peopleList.innerHTML = "";
    for (const c of contactCards) {
      const o = el("option", "");
      o.value = c.email;
      if (c.name) o.label = c.name;
      peopleList.appendChild(o);
    }

    if (mode === "template") {
      const flow = flows.find((f) => f.id === flowId);
      h1.textContent = flow ? flow.title : "New template";
      titleLabel.textContent = "Name";
      titleBox.placeholder = "e.g. Sensor install";
      titleBox.value = flow?.title ?? "";
      steps = F.autoLayout(copy((flow?.steps ?? []).map(F.definitionOf)));
      if (!steps.length) steps = F.autoLayout([F.blankStep("s1")]);
    } else if (mode === "start") {
      taskRec = on.taskId ? (await tasks.all()).find((t) => t.id === on.taskId) ?? null : null;
      titleLabel.textContent = taskRec ? "For the task" : "The task it is for, typed as you would any task";
      titleBox.placeholder = "e.g. Prompt order 42 by friday";
      titleBox.value = taskRec ? taskRec.title : "";
      titleBox.disabled = Boolean(taskRec);
      const flow = flows.find((f) => f.id === flowId);
      steps = F.autoLayout(copy((flow?.steps ?? []).map(F.definitionOf)));
      if (!steps.length) steps = F.autoLayout([F.blankStep("s1")]);
      drawPick(flows);
      drawOwner();
    } else {
      runRec = runs.find((r) => r.id === on.runId) ?? null;
      if (!runRec) {
        status.textContent = "This workflow is not on this phone. Pull down on the list to refresh.";
        return;
      }
      h1.textContent = runRec.title;
      titleLabel.textContent = "Title";
      titleBox.value = runRec.title;
      titleBox.disabled = finished();
      steps = F.autoLayout(copy(F.stepsOf(runRec, all)));
      original = new Map(copy(steps).map((s) => [s.key, s]));
      const said = F.runLabel({ id: runRec.task_id }, { runs, steps: all, me: B.myEmail(), labelFor: on.labelFor, now: nowLocal() });
      status.textContent = runRec.state === "done" ? "Done. Every step is finished."
        : runRec.state === "closed" ? "Closed early. Its open steps were cancelled."
        : said;
    }
    if (sel?.type === "step" && !byKey(sel.key)) sel = null;
    if (sel?.type === "arrow" && !arrowAt(sel)) sel = null;
    drawTools();
    mountTheCanvas();
    if (sel) canvas.pick(sel);
    drawSide();
    drawActs();
    paintProblems();
  }

  /** Start from one of his templates, or build it here. */
  function drawPick(flows) {
    pickRow.innerHTML = "";
    if (!flows.length) return;
    pickRow.appendChild(el("span", "flow-k", "Copy steps from"));
    const row = el("div", "taps flow-chips");
    for (const f of flows) {
      row.appendChild(button("chip" + (f.id === flowId ? " on" : ""), f.title, () => {
        flowId = f.id;
        steps = F.autoLayout(copy((f.steps ?? []).map(F.definitionOf)));
        sel = null;
        drawPick(flows);
        canvas.draw();
        canvas.fit();
        drawSide();
        paintProblems();
      }));
    }
    pickRow.appendChild(row);
  }

  /** His answer: the main task may go to someone else, and needs their Accept. */
  function drawOwner() {
    ownerRow.innerHTML = "";
    ownerRow.appendChild(el("span", "flow-k", "Owner"));
    const row = el("div", "taps flow-chips");
    row.appendChild(button("chip" + (giveMode === "me" ? " on" : ""), "Me", () => { giveMode = "me"; drawOwner(); paintProblems(); }));
    row.appendChild(button("chip" + (giveMode === "other" ? " on" : ""), "Someone else", () => { giveMode = "other"; drawOwner(); paintProblems(); }));
    ownerRow.appendChild(row);
    ownerRow.appendChild(giveBox);
    giveBox.style.display = giveMode === "other" ? "" : "none";
    if (giveMode === "other") {
      ownerRow.appendChild(el("div", "alarm-note",
        "They get it like any hand-off. It starts when they accept, and they can change or close it after that."));
    }
  }

  load();
  const again = () => {
    // A pull while he is drawing would throw away what he drew. Only a run he
    // has not touched follows the server.
    if (mode !== "run" || !runRec || dirty) return;
    load().catch(() => {});
  };
  window.addEventListener("cascade:flows-changed", again);
  return {
    unmount() {
      window.removeEventListener("cascade:flows-changed", again);
      canvas?.destroy();
    },
  };
}

// ============================================================= the strip

/**
 * STEPS FROM SOMEBODY NEW, AT THE FOOT OF THE LIST, and only while there are
 * any. The same rule as the Received strip (session 159): a permanent strip
 * for a thing that happens rarely is height taken off the 70% floor every day.
 */
export function heldStrip(root, on) {
  function draw() {
    const held = B.held();
    root.innerHTML = "";
    root.style.display = held.length ? "" : "none";
    if (!held.length) return;
    const b = button("received", "", () => on.open());
    b.appendChild(el("span", "received-dot", String(held.length)));
    b.appendChild(el("span", "received-text",
      held.length === 1 ? "1 workflow step from someone new" : `${held.length} workflow steps from someone new`));
    b.appendChild(el("span", "received-who",
      [...new Set(held.map((s) => on.labelFor(s.owner_email)))].slice(0, 2).join(", ")));
    root.appendChild(b);
  }
  draw();
  const again = () => draw();
  window.addEventListener("cascade:flows-changed", again);
  return {
    draw,
    unmount() { window.removeEventListener("cascade:flows-changed", again); },
  };
}
