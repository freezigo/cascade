// Cascade — screen 5, the chat (session 172).
//
// A conversation and nothing else. The words go to `chat.bridge.js`; what
// comes back is a reply and a list of actions. Each action is drawn as a card
// saying what it does: the ones that may run straight away have already run
// and carry Undo; the ones that need a Yes (a workflow, a hand-off, a cancel,
// an erase) wait with Yes and No.
//
// THE BOX IS BUILT ONCE AND NEVER REDRAWN (sessions 99, 107, 110, 124). Only
// the log below it is rebuilt.
//
// THE CONVERSATION IS KEPT ON THIS PHONE ONLY, the last forty messages, so it
// survives a screen change. Undo does not survive a reload: it holds records
// in memory, and a record held past its moment is the old undo's mistake.

const v = new URL(import.meta.url).search;
const B = await import(`./chat.bridge.js${v}`);
const { el, button } = await import(`./mvp.paint.js${v}`);

const KEEP = "cascade:chat";
const loadLog = () => {
  try { return JSON.parse(localStorage.getItem(KEEP) || "[]").slice(-40); } catch { return []; }
};
const saveLog = (log) => {
  try {
    localStorage.setItem(KEEP, JSON.stringify(log.slice(-40).map(({ role, text, cards }) => ({
      role, text, cards: (cards ?? []).map(({ summary, lines, state, said }) => ({ summary, lines, state: state === "ask" ? "gone" : state, said })),
    }))));
  } catch { /* storage refused: the chat still works, it just forgets */ }
};

export function mountChat(root, on) {
  let log = loadLog();
  let busy = false;
  const undos = [];

  root.innerHTML = "";
  const bar = el("div", "bar");
  bar.appendChild(button("act pill", "\u2039 Back", () => on.close()));
  bar.appendChild(button("act pill", "New chat", () => { log = []; undos.length = 0; saveLog(log); draw(); }));
  const head = el("div", "head-block");
  const left = el("div", "");
  left.append(el("div", "kicker", "ASK CASCADE"), el("h1", "head-title", "Chat"));
  head.appendChild(left);
  const list = el("div", "chat-log");
  const form = el("div", "chat-form");
  const box = el("textarea", "box chat-box");
  box.rows = 2;
  box.placeholder = "e.g. remind me to call Raj tomorrow at 5 with an alarm";
  const send = button("act pill go", "Send", () => submit());
  form.append(box, send);
  root.append(bar, head, list, form);

  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  });

  /** What the model is told it said: its words, then what the app did. */
  const asSent = (m) => {
    if (m.role !== "assistant") return { role: "user", text: m.text };
    const did = (m.cards ?? []).map((c) => `[app: ${c.summary} \u2192 ${c.said || c.state}]`);
    return { role: "assistant", text: [m.text, ...did].filter(Boolean).join("\n") || "(no reply)" };
  };

  function cardOf(msg, card) {
    const box2 = el("div", `chat-card chat-${card.state}`);
    box2.appendChild(el("div", "chat-card-what", card.summary));
    for (const line of card.lines ?? []) box2.appendChild(el("div", "chat-card-line", line));
    if (card.said) box2.appendChild(el("div", "chat-card-said", card.said));
    const acts = el("div", "alarm-acts");
    if (card.state === "ask" && card.action) {
      acts.appendChild(button("act pill go", "Yes", () => decide(msg, card, true)));
      acts.appendChild(button("act pill", "No", () => decide(msg, card, false)));
    }
    if (card.state === "done" && card.undo) {
      acts.appendChild(button("act pill", "Undo", async () => {
        const at = undos.indexOf(card);
        if (at >= 0) undos.splice(at, 1);
        card.said = await B.undo(card.undo);
        card.state = "undone";
        card.undo = null;
        saveLog(log); draw();
      }));
    }
    if (acts.childNodes.length) box2.appendChild(acts);
    return box2;
  }

  function draw() {
    list.innerHTML = "";
    if (!log.length) {
      list.appendChild(el("div", "alarm-note",
        "Ask in your own words. Examples: \u201ccall Raj tomorrow 5pm with alarm\u201d, "
        + "\u201cmove the Prompt quote to Monday\u201d, \u201cmake a workflow for a new BMC order\u201d, "
        + "\u201cwhat is due this week?\u201d"));
    }
    for (const m of log) {
      const row = el("div", `chat-msg chat-${m.role === "user" ? "me" : "bot"}`);
      if (m.text) row.appendChild(el("div", "chat-text", m.text));
      for (const c of m.cards ?? []) row.appendChild(cardOf(m, c));
      list.appendChild(row);
    }
    if (busy) list.appendChild(el("div", "chat-msg chat-bot chat-wait", "Thinking\u2026"));
    send.disabled = busy;
    window.scrollTo(0, document.body.scrollHeight);
  }

  async function run(card) {
    const out = await B.perform(card.action);
    card.state = out.ok ? "done" : "failed";
    card.said = out.said;
    card.undo = out.ok ? out.undo : null;
    if (card.undo) undos.push(card);
  }

  async function decide(msg, card, yes) {
    if (card.state !== "ask") return;
    card.state = "busy";
    draw();
    if (yes) await run(card);
    else { card.state = "declined"; card.said = "Not done."; }
    saveLog(log); draw();
  }

  async function submit() {
    const text = box.value.trim();
    if (!text || busy) return;
    box.value = "";
    log.push({ role: "user", text });
    busy = true;
    draw();
    const reply = await B.ask(log.map(asSent));
    busy = false;
    if (!reply.ok) {
      log.push({ role: "assistant", text: reply.why, cards: [] });
      saveLog(log); draw();
      return;
    }
    const msg = { role: "assistant", text: reply.text, cards: [] };
    log.push(msg);
    const e = await B.env();
    for (const call of reply.calls) {
      if (call.name === "undo_last") {
        const last = undos.pop();
        msg.cards.push({ summary: "Undo the last change", state: "done",
          said: last ? await B.undo(last.undo) : "There is nothing to undo in this chat." });
        if (last) { last.state = "undone"; last.undo = null; last.said = "Undone."; }
        continue;
      }
      const a = B.prepare(call, e);
      if (a.refused) { msg.cards.push({ summary: "Not done", said: a.refused, state: "refused" }); continue; }
      const card = { summary: a.summary, lines: a.lines ?? [], state: a.needsYes ? "ask" : "busy", action: a };
      msg.cards.push(card);
      if (!a.needsYes) await run(card);
    }
    saveLog(log); draw();
  }

  draw();
  box.focus();
  return { unmount() {} };
}
