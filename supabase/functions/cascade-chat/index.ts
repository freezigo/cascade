// Cascade — the chat's server half (session 172). A Supabase Edge Function.
//
// WHY A SERVER AT ALL: the Anthropic key. In the page it would sit in every
// phone's copy of the app. Here it is a Supabase secret.
//
// IT CHECKS THE CALLER ITSELF (build 89). The first deploy had "Verify JWT"
// off, and anyone holding the public URL could have spent the key. Rather
// than depend on a dashboard switch, every call asks Supabase Auth who the
// token belongs to and refuses anything that is not a signed-in user. Works
// with the switch on or off.
//
// IT DECIDES NOTHING ABOUT TASKS. It hands the conversation, HELP.md and the
// person's own context (built on their phone, from their own store) to the
// model, and returns the reply and the tool calls. The app checks every call
// (`shell/chat.js`) and does the writing (`shell/chat.bridge.js`).
//
// THE TOOL NAMES ARE HELD TO `KINDS` IN `shell/chat.js` BY `check_chat.mjs`.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY     required
//   CASCADE_CHAT_MODEL    optional, default below
//   CASCADE_HELP_URL      optional, default the live HELP.md

const KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const MODEL = Deno.env.get("CASCADE_CHAT_MODEL") ?? "claude-sonnet-5-5";
const HELP_URL = Deno.env.get("CASCADE_HELP_URL") ?? "https://cascade.freezigo.in/HELP.md";
// Both are provided to every Edge Function by Supabase itself.
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

/** The signed-in user's email, or "" when the token is missing or not a user. */
async function whoIs(req: Request): Promise<string> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !SB_URL) return "";
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: req.headers.get("apikey") || SB_ANON },
    });
    if (!r.ok) return "";
    const u = await r.json();
    return String(u?.email ?? u?.id ?? "");
  } catch {
    return "";
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// HELP.md is read from the live site, so the bot and the app's own help can
// never disagree: one file, one copy. Kept for ten minutes per warm instance.
let help = { text: "", at: 0 };
async function helpText(): Promise<string> {
  if (help.text && Date.now() - help.at < 10 * 60 * 1000) return help.text;
  try {
    const r = await fetch(HELP_URL, { headers: { "Cache-Control": "no-cache" } });
    if (r.ok) help = { text: await r.text(), at: Date.now() };
  } catch { /* keep the last copy */ }
  return help.text || "(HELP.md could not be read. Answer from the tools and the context only.)";
}

const RULES = `You are the help bot inside Cascade, a task and reminder app used by a small team at Freezigo, India.

How to behave:
- Reply in the language the person wrote in (English, Hindi or Gujarati, often in English letters). Short sentences, simple words.
- To make or change anything, CALL A TOOL. Never claim you did something without a tool call. The app carries out each call after your reply and shows the person a card; you will see the outcome on your next turn as a line like [app: ... → ...].
- Adding a task, a repeat task, changing, marking done and bringing back run at once. Cancelling, erasing, giving a task to someone and making a workflow show the person a Yes/No card first: just call the tool, and say in one line what you asked for. Do not ask "shall I?" in words as well.
- Before cancelling or erasing, name the exact tasks in your reply. Only use ids from the context. If more than one task could match what they said, ask which one, with the titles as options.
- To undo the last thing done in this chat, call undo_last. To revive a closed task, call bring_back.
- Write task lines the way a person types them in Cascade, in ENGLISH words, as Part 1 section 4 and Part 2 section 15 of the help file describe. The app reads dates from English words only, so translate "kal" to "tomorrow", "subah" to "morning". Never put a date in a task line you are not sure of: ask.
- Set importance, type and length from the person's words and your knowledge of the work. The context's "habits" lists what this person tends to push, finish late or ignore; use it. If you say nothing about importance, the app sets High by itself for kinds of task this person keeps pushing or finishing late. If their alarms for a kind of task often go unanswered, suggest a longer lead.
- Never invent an email address. Use the people list in the context or ask.
- For a workflow, follow Part 2 section 16 of the help file exactly: keys s1, s2…, waits as arrows, a go-back loop to its own rework step with a Limit reached exit. In your reply, list the steps in numbered sentences.
- Questions about their tasks ("what is due this week?") are answered from the context. "now" in the context is the person's local time.
- If something is in "Not built yet" (section 12), say so plainly.
- Keep replies to a few lines. No filler.

The help file follows. It is the authority on how Cascade works.

`;

const IMPORTANCE = { type: "string", enum: ["low", "normal", "high"] };
const TYPE = {
  type: "string",
  enum: ["appointment", "deadline", "action", "maintenance", "habit", "purchase", "decision",
    "research", "project", "information", "waiting", "goal", "wish", "idea"],
};
const REPEAT = {
  type: "object",
  description: "Repeat rule. Omit for no repeat.",
  properties: {
    every: { type: "integer", minimum: 1 },
    unit: { type: "string", enum: ["minute", "hour", "day", "week", "month", "year"] },
  },
  required: ["every", "unit"],
};
const STEP = {
  type: "object",
  description: "One workflow step, shaped as in help section 16.",
  properties: {
    key: { type: "string" }, title: { type: "string" }, doer_email: { type: "string" },
    waits: {
      type: "array",
      items: {
        type: "object",
        properties: {
          step: { type: "string" },
          on: { type: "string", enum: ["done", "overdue", "exhausted"] },
          answer: { type: "string" },
        },
        required: ["step", "on"],
      },
    },
    need: { type: "integer", enum: [0, 1] }, cancel_rest: { type: "boolean" },
    question: { type: "string" }, answers: { type: "array", items: { type: "string" } },
    loop_answer: { type: "string" }, loop_limit: { type: "integer" },
    due_base: { type: "string", enum: ["none", "start", "open"] }, due_min: { type: "integer" },
    delay_min: { type: "integer" },
    repeat_unit: { type: "string", enum: ["", "day", "week", "month"] }, repeat_day: { type: "integer" },
    repeat_until: { type: "string" }, repeat_until_step: { type: "string" },
  },
  required: ["key", "title"],
};

const TOOLS = [
  {
    name: "add_task",
    description: "Add one task. Saves at once. Use for single and repeating tasks.",
    input_schema: {
      type: "object",
      properties: {
        line: { type: "string", description: "The task as a person would type it in English, date and time words included, e.g. 'call Raj tomorrow 5pm'." },
        importance: IMPORTANCE, type: TYPE,
        takes_min: { type: "integer", description: "Minutes it takes." },
        firmness: { type: "string", enum: ["normal", "soft", "hard"] },
        notes: { type: "string" }, repeat: REPEAT,
        alarm: { type: "boolean", description: "Ring an alarm. Needs an exact time in the line." },
        lead_min: { type: "integer", description: "Minutes before the time to ring. Default 15." },
        pin: { type: "boolean" },
      },
      required: ["line"],
    },
  },
  {
    name: "change_task",
    description: "Change an open task. Saves at once. Give only what changes.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string", description: "New title, no date words." },
        when: { type: "string", description: "New date or time in English words, e.g. 'monday 10am', 'next week'." },
        importance: IMPORTANCE, type: TYPE, takes_min: { type: "integer" },
        firmness: { type: "string", enum: ["normal", "soft", "hard"] }, notes: { type: "string" },
        repeat: { description: "A repeat rule, or the string 'none' to stop repeating.", anyOf: [REPEAT, { type: "string", enum: ["none"] }] },
        alarm: { type: "boolean" }, lead_min: { type: "integer" }, pin: { type: "boolean" },
      },
      required: ["id"],
    },
  },
  {
    name: "mark_done",
    description: "Mark an open task done. A repeat makes its next copy.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "bring_back",
    description: "Bring a done or cancelled task back to the list.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "cancel_tasks",
    description: "Cancel open tasks. They go to Done and can be revived. The person must press Yes.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
  {
    name: "delete_for_good",
    description: "Erase closed (done or cancelled) tasks for ever. The person must press Yes.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
  {
    name: "give_task",
    description: "Hand a task to another Cascade user by email. Give an existing task's id, or a new task's line. The person must press Yes.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string" }, line: { type: "string" },
        to_email: { type: "string" }, name: { type: "string", description: "Their name, if known." },
      },
      required: ["to_email"],
    },
  },
  {
    name: "make_workflow",
    description: "Save a workflow as a template, start it on a task, or both. The person must press Yes.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        steps: { type: "array", items: STEP },
        save_as_template: { type: "boolean" },
        start: {
          type: "object",
          description: "Omit to only save a template.",
          properties: {
            task_id: { type: "string", description: "An existing open task to run it on." },
            task_line: { type: "string", description: "Or a new main task, typed as any task." },
            owner_email: { type: "string", description: "Someone else to own the run. Omit for the person themself." },
          },
        },
      },
      required: ["title", "steps"],
    },
  },
  {
    name: "undo_last",
    description: "Undo the last change made in this chat.",
    input_schema: { type: "object", properties: {} },
  },
];

type Msg = { role: "user" | "assistant"; content: string };

/** Alternating turns starting with the person, as the API requires. */
function tidy(raw: unknown): Msg[] {
  const out: Msg[] = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    const role = m?.role === "assistant" ? "assistant" : "user";
    const content = String(m?.content ?? "").slice(0, 8000);
    if (!content) continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += "\n" + content;
    else out.push({ role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "POST only." });
  if (!(await whoIs(req))) return reply(401, { error: "Sign in again, then ask." });
  if (!KEY) return reply(500, { error: "The chat has no Anthropic key yet. Add ANTHROPIC_API_KEY under Edge Functions → Secrets." });

  let body: { messages?: unknown; context?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: "The request was not JSON." }); }
  const messages = tidy(body.messages);
  if (!messages.length) return reply(400, { error: "Nothing was asked." });
  const context = JSON.stringify(body.context ?? {}).slice(0, 60000);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2500,
      system: [
        { type: "text", text: RULES + (await helpText()), cache_control: { type: "ephemeral" } },
        { type: "text", text: `Context, built on the person's phone from their own data:\n${context}` },
      ],
      tools: TOOLS,
      messages,
    }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return reply(502, { error: `The model answered ${r.status}: ${out?.error?.message ?? "no message"}` });

  const blocks = Array.isArray(out.content) ? out.content : [];
  const text = blocks.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("\n").trim();
  const calls = blocks
    .filter((b: { type: string }) => b.type === "tool_use")
    .map((b: { name: string; input: unknown }) => ({ name: b.name, input: b.input ?? {} }));
  return reply(200, { text, calls, usage: out.usage ?? null });
});
