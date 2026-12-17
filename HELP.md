# Cascade help

How Cascade works, in simple words. Written for two readers:

- **People using Cascade.** Part 1.
- **The Cascade help bot.** Part 1 plus Part 2, which says how to make tasks and workflows for a person from a chat.

Matches **build 89** (17 December 2026). The build number shows at the top of the app. If the app does something this file does not describe, trust the app and tell the owner.

---

# Part 1. Using Cascade

## 1. What Cascade is

Cascade keeps your tasks and reminders. You type a task the way you think it, and Cascade reads the date, the time and how firm it is from your words.

- Example: you type `call raj tomorrow 5pm`. Cascade makes the task **call raj**, due **tomorrow at 5pm**.
- Example: you type `pay electricity bill by friday`. Cascade makes **pay electricity bill**, due **Friday**.
- Example: you type `buy new drill`. There is no date, so it goes to **Ideas**.

Cascade also does:

- **Alarms** that ring on your Android phone, even when it is locked.
- **Repeats**, for example every day, every week or every 30 minutes.
- **Hand-offs**: give a task to another Cascade user. They accept it or send it back.
- **Workflows**: a chain of steps, done by different people, one after another.
- **Google Calendar**: copy your tasks into your calendar, and bring calendar events in as tasks. Android app only.

## 2. Where to open it

| Where | How |
|---|---|
| Phone (best) | The Android app. Download it from **Account → The Android app → Download the Android app (APK)**. Alarms ring only in the Android app. |
| Computer or any browser | `cascade.freezigo.in` |
| From the ERP | **Home → Cascade** in the ERP menu. Cascade then shows **← ERP** to go back. |

The old address `freezigo-raj.github.io/cascade` is no longer updated. Use `cascade.freezigo.in`.

**Signing in.** Use your email and password. Forgot it? Press the reset link on the sign-in page, then open the email. The email link works in any browser.

**Works without internet.** You can add and change tasks with no signal. They are sent when the signal comes back.

## 3. The main screen (the list)

At the top: the date, the build number, and a small sync pill.

- **Green**: everything is saved on the server.
- **Amber with "N waiting"**: N changes are only on this phone so far. Do not clear app data or reinstall while it shows.

**Tabs**

| Tab | What it holds | Example |
|---|---|---|
| **Tasks** | Everything with a date | `file GST return friday` |
| **Ideas** | Everything with no date. Shortest first | `learn excel pivots` |
| **Done** | Finished and cancelled tasks. Newest first | |
| **Alarms** | Not a tab. Opens the Alarms screen (section 7) | |

Inside **Tasks** there are three buttons:

- **Today**: today's tasks, plus anything overdue. Overdue tasks sit at the top under **Now**.
- **Tomorrow**: tomorrow's tasks.
- **Later**: everything after tomorrow.

Each button shows the total time of its tasks, for example `Today · 1h 40m`.

**Search box.** Type a word to find any open task, whatever tab it is on. Example: type `raj` to find `call raj` and `send raj the drawings`. Tap a tab to clear the search.

**Pull down** from the top of the list to refresh from the server.

**Order of tasks.** Pinned tasks first. Then hard deadlines. Then tasks whose alarm rang with no answer. Then by date, how important, how firm, type and length.

### What is on a task row

A row shows the **title** and one **sentence**, for example `Due today.` or `Overdue.`

- A **bell** means the task has an alarm.
- A **loop** means the task repeats.

| Button | What it does |
|---|---|
| **Circle** | Mark done. The task moves to Done. |
| **Pin** | Keep it at the top. Press again to unpin. |
| **Bin** | Cancel the task. It moves to Done as "Cancelled". You can bring it back. |
| **Push buttons** | Move the date in one tap. Example: `Tomorrow`, `+2 days`, `Next week`. Only the buttons that make sense are shown. A very full day is skipped. |
| Tap the title | Open the task to change it. |

### On the Done tab

| Button | What it does |
|---|---|
| **Revive** (or the filled circle) | Bring the task back to your list. |
| **Delete for good** | Erase it for ever. This is the only press that cannot be taken back. |

## 4. Adding a task

Press **+**. Type in the box. Press **Add**.

### What you can type

Cascade reads these words. Everything else becomes the title.

| You want | Type | Example |
|---|---|---|
| A day | `today`, `tomorrow` (or `tmrw`), `monday`… `sunday` (or `mon`, `fri`) | `call vendor fri` |
| Next week's day | `next friday` means the Friday after the coming one | `meet CA next friday` |
| A part of the day | `morning` (9 to 12), `afternoon` (12 to 6), `evening` (6 to 9), `tonight` | `check stock tomorrow morning` |
| An exact time | `5pm`, `5 pm`, `5:30pm`, `5.30pm`, `17:30`. A plain `5` is not a time. | `call raj at 5:30pm` |
| In some minutes or hours | `in 30 mins`, `in 2 hours` | `restart compressor in 30 mins` |
| A calendar date | `20 Aug`, `aug 20`, `15th aug`, `20 August 2027`. `15th` alone means this month (next month if it has gone). `20/8` is not read. | `renew insurance 20 jan` |
| A wider time | `weekend`, `this week`, `next week`, `next month`, `someday` | `clean store next week` |
| Must be done before (marked firm) | `by`, `before`, `till`, `until`, `due` | `submit quote by thursday` |
| A hard deadline | `deadline`, `last date`, `cutoff`, `no later than`, `latest` | `insurance last date 15 jan` |
| Not before | `after`, `from`, `starting`, `not before` | `call bank after monday` |
| A rough date | `maybe` | `maybe visit Rajkot plant saturday` |
| An alarm | the word `alarm` plus an exact time | `take medicine 9pm alarm` |
| Several items in one task | commas | `buy tape, glue, gloves` |

Rules worth knowing:

- **The first date typed wins.** In `call raj friday tomorrow`, Friday wins.
- **A time that has already passed today means tomorrow.** At 6pm, `call raj 5pm` means tomorrow 5pm.
- **A day or date in the past stays in the past.** `yesterday` makes an overdue task. In December, `20 Aug` means last August, so type the year: `20 Aug 2027`.
- A plain number is not a time. `file form 8` is a title, not 8 o'clock.
- A line must have at least 2 characters, and at most 280.

### Buttons under the box

You can tap instead of typing. A tap beats what you typed.

| Button | What it does | Example |
|---|---|---|
| ✓ chip | Shows the date Cascade read. Tap it to remove that date. | `✓ Tomorrow 5pm` |
| Date chips | This afternoon, This evening, Tonight, Tomorrow morning, Tomorrow afternoon, Tomorrow evening, Weekend, Next weekend, Next week, Next month | |
| **Pick date** / **Pick time** | Open a calendar or a clock | |
| Time chips | 9am, 12pm, 3pm, 6pm, 9pm | |
| **Alarm** | Turn the alarm on. Only shows when the task has an exact time. It says when it will ring, for example `rings 4:45pm today` | |
| **Lead** slider | How many minutes before the time to ring. 0 to 60. Normal is 15. | Due 5pm, lead 15 → rings 4:45pm |
| **Low / Normal / High** | How important it is. A new task may start at **High** by itself, with a line saying why, when you often push or finish late this kind of task (section 11a). Tap any of the three to choose yourself. | `High, because you push "call" tasks 2 times on average.` |
| **Type** dropdown | What kind of task. Cascade guesses from the verb. | `pay` → deadline, `meet` → appointment |
| **⋯** | Opens the advanced panel | |

### Advanced panel (⋯)

| Control | What it does | Example |
|---|---|---|
| **Notes** | Any extra text. Up to 2000 characters. Notes are not searched. | Vendor phone number |
| **Repeat every** | A number and a unit: min, hr, day, week, month, year. **Never** turns it off. | `1 week` → "every Wednesday at 5pm" |
| **How firm** | auto, normal, soft, hard. Hard keeps it near the top. | |
| **Takes about** | A slider, 5 minutes to 7 days | |
| **Hand it over → Give to someone…** | Give this task to another person (section 9) | |
| **Workflow → Add a workflow…** | Attach a workflow to this task (section 10) | |

### Warnings when you press Add

One box can show all three. Press **Add anyway** or **Cancel**.

- **Same task already there**: `"check sensor" already exists, due today.`
- **Same time taken**: `"meet supplier" is at 5pm.`
- **Two hard deadlines on one day**: `"file GSTR-1" is also due Friday.`

## 5. Changing a task

Tap the task. The box shows its title. Change the words or the buttons, then press **Edit** (it saves). Press **✕** to leave without saving.

- If your new words have no date, the date stays as it was.
- To remove a date, tap the ✓ chip.

On a computer (wide screen) the list and the box sit side by side. Keys: `n` new task, `/` search, `Esc` let go.

## 6. Repeats

Set a repeat in the advanced panel. Units: minute, hour, day, week, month, year.

- There is only **one open copy** of a repeating task at a time.
- Mark it done and the next copy appears, on the next date of the schedule.
- The schedule never moves because you were late. Rent due the 1st, paid the 4th, is next due the 1st.
- If you miss one, Cascade cancels it and makes the current one when you open the app.
- The old copy (done or missed) is **erased when the next copy's time arrives**. Example: an hourly task's old copy goes every hour.
- **Push** moves only this copy, not the series.
- To stop the series: **Never** in the advanced panel, or **Stop repeat** on the Alarms screen.

## 7. Alarms

An alarm needs a task with an **exact time** (for example `5pm`, not `evening`).

**Turn it on:** type the word `alarm`, or use the **Alarm** toggle under the box.

**When it rings (Android app):**

- It rings for 2 minutes. No answer: it snoozes 5 minutes and rings again, up to 5 times. Then it stops and the task is marked "rang unanswered", which moves it up the list.
- The notification has **Done** and **Snooze**.
- On the lock screen you also get: snooze 5, 10, 30 or 60 minutes; push buttons; **Pick time**; **Pick date & time**; **Cancel alarm** (stops this ring only) and **Cancel this one** or **Cancel task**.
- In a browser, alarms are saved but do not ring.

**The Alarms screen** (the **Alarms** button after Done) lists every alarm in the order it will ring.

| Button | What it does |
|---|---|
| Lead slider | Change how early it rings |
| **Alarm off** | No more alarm. On a repeat this stops it for the whole series. |
| **Clear snooze** | Remove a pending snooze |
| **Stop repeat** | The task stops repeating. The date and alarm stay. |
| **Delete** | Cancel the task |

A second view, **Repeats**, lists every repeating task, with or without an alarm. `NOT armed on this phone` means the phone does not hold that alarm.

**If alarms do not ring or do not show:** open **Account → Alarms**. Each row is a phone permission. Press **Turn on** on any row that says off: Notifications, Exact timing, Full screen on the lock screen, Unrestricted battery. Also check the phone's own settings: Apps → Cascade → Notifications → Alarms → set to **Alert** with pop-up on.

## 8. Account screen

Press **Account** on the list.

| Group | What it holds |
|---|---|
| Who you are | Your email, counts of your tasks, **Sign out** |
| The Android app | Download link for the APK. Installing over the old app keeps every task. |
| Alarms | Phone permissions, each with **Turn on** |
| Google Calendar | Section 11 |
| Handing work over | People you gave work to, people you block |
| Export | **Export tasks (JSON)**: every task in one file |
| This build | Version numbers, **Check for updates** |
| Not yet on the server | Only shows when changes are stuck. Shows the exact error. |

**Updates** arrive by themselves within about a day. To get one now press **Check for updates**.

## 9. Giving a task to someone (hand-off)

1. Open the task. Press **⋯ → Give to someone…**
2. Type their email or pick a name you used before. You can give them a nickname.
3. Press **Give it**.

What happens:

- The task stays on your list as **Offered to Raj** until they answer.
- No signal? It says **Sending to Raj** and goes when the signal returns. You can **Cancel** it until then.
- You can **Withdraw** it while they have not answered.
- If they **take it**, it leaves your list and becomes their task.
- If they **send it back**, it stays yours with their reason, for example `Raj sent it back: no time this week`.
- If you finish it yourself, the offer is taken back.

Everything travels: title, date, notes, alarm, repeat, pin, type, firmness, time it takes, importance.

**When someone gives you a task** it shows under **Sent to you**:

| Button | What it does |
|---|---|
| **Take it** | It joins your list |
| **Change it before you take it** | Change the date or words first. The sender sees what you changed. |
| **Send it back** | Pick a reason: Not mine to do, No time this week, Need more detail, Wrong person, or type your own |
| **Never from this address** | Block this person. Someone you worked with before gets a "declined"; a stranger gets no answer. |

You can give a task to someone who has not installed Cascade yet. It waits for them.

## 10. Workflows

A workflow is a set of **steps**, joined by **arrows**. Each step can be done by a different person. When one step is done, the next one starts by itself and lands on that person's list as a normal task.

Example: **New BMC order**
1. Raj checks the drawing. Due 2 days after he gets it.
2. Then Hazrat orders parts **and** Divyal plans the build, at the same time.
3. When both are done, Divyal builds it.
4. Then you do the QC check. It asks "Pass or fail?"
5. **Fail** sends it to Divyal for rework, then back to QC. At most 2 times; after that it goes to "Escalate QC failure".
6. **Pass** goes to Dispatch.

### Words used

| Word | Meaning |
|---|---|
| **Template** | A saved recipe you can reuse many times. Only you see your templates. |
| **Workflow (run)** | One real use of a recipe, with real people and dates. Changing the template later does not change runs already started. |
| **Owner** | The person who runs the workflow. Only the owner can change it. |
| **Doer** | The person who does one step. They see only their own step and the workflow's name. A step with no doer is the owner's. |
| **Main task** | The task the workflow is for. It sits on the owner's list and ticks itself done when every step is done. |

### Where to find it

- The **Workflows** button on the list opens the Workflows screen.
- Or open a task → **⋯ → Add a workflow…**

The Workflows screen has:

- **From someone new**: steps from a person you have never worked with. **Take it** or **Never from them**. After the first one, their steps arrive by themselves.
- **Running**: workflows in progress. Tap one to see it.
- **Templates**: **+ New template**, and for each one **Start**, **Edit**, **Delete**.
- **Finished**: done or closed workflows, with **Remove**.

### Making a template (on a computer)

The steps are boxes on a canvas. The full canvas can be changed **on a computer only**. On a phone you can tap a step and change its name, its doer or its due date.

1. **Workflows → + New template.** Type a name.
2. Add boxes with **+ Step**, **+ Question** or **+ Repeat**. Or double-click the canvas.
3. Drag from the dot on a box's right edge to another box to draw an arrow.
4. Click a box or an arrow to fill its details on the side.
5. Fix anything listed in red under the canvas. **Save template** works only when the list is empty.

**A step's details**

| Field | Choices | Example |
|---|---|---|
| **Name** | Any text | `Check drawing` |
| **Who does it** | You, or an email | `hazrat@freezigo.in` |
| **Kind** | Step, Question, Repeat | |
| **Question** and **Answers** (Question only) | A question and 2 or more answers, separated by commas | `Pass or fail?` / `Pass, Fail` |
| **Go back at most … times** (Question with an arrow going back) | A number | `2` |
| **Every / On / On day** (Repeat only) | Day; Week plus a weekday; Month plus a date | Every week on Mon |
| **Ends on / Or when done** (Repeat only) | A date, or a step in this workflow. Whichever comes first. With neither, it repeats until you stop it. | Ends when "Dispatch" is done |
| **Starts when** | **All arrows in** (AND), or **Any one** (OR) | |
| **Cancel the others once it starts** | With Any one: cancel the other open steps that lead here | |
| **Due** | No due date; or a number of minutes, hours or days **after the workflow starts** or **after this step starts** | 2 days after this step starts |
| **Wait first** | Minutes, hours or days to wait before the step starts | Wait 1 day (for paint to dry) |

**An arrow's details** ("Starts")

| Choice | Meaning |
|---|---|
| **When done** | The next step starts when this one is done |
| **When the answer is …** | Only on that answer (from a Question) |
| **When late** | Starts if this step goes past its due date. Use for escalation. |
| **Limit reached** | Where to go when a go-back loop has run its maximum times |

Rules the canvas checks:

- At least one step must have no arrow coming in, so something can start.
- A circle of arrows is allowed only through a Question that goes back a set number of times, and that Question needs a **Limit reached** arrow out.
- **When late** needs the earlier step to have a due date.
- A Repeat cannot ask a question.
- For a go-back loop, send **Fail** to its own rework step and back to the Question. Do not send it back to a step that waits for several arrows (All arrows in): on the second round it will not start.

### Starting a workflow

1. **Templates → Start**, or **⋯ → Add a workflow…** on a task.
2. **For the task**: type the main task, as you would type any task. Example: `Prompt order 12 units by 30 dec`.
3. **Copy steps from**: pick a template, or build the steps here for this one time.
4. **Owner**: **Me**, or **Someone else** (type their email). Someone else must accept it, like a hand-off, and it starts when they do.
5. Press **Start the workflow**.

### While it runs

- Each step lands on its doer's list as a normal task, with alarms, push and search.
- The doer presses **Done**. If the step asks a question, Cascade asks for the answer first.
- A doer cannot cancel or delete a workflow step. Only the owner can change it.
- When every step is done, the main task ticks itself done.

**The owner can, mid-way:**

- Change steps that have not started yet: anything.
- Change steps already started: only the name, the doer, and when a repeat ends. A new doer gets it at once, and the old doer is told.
- **Take this step out** (a started step), **Stop repeating now**, **Save changes**.
- **Start it now** (if it is waiting).
- **Save as a template**: copy this workflow into a new template.
- **Close the workflow**: stops it and cancels every open step for everyone.

## 11. Google Calendar (Android app only)

Open **Account → Google Calendar**.

**Tasks into the calendar.** Switch it on and pick a calendar. Every task with a date is written into that calendar. A task with a time is a 30-minute block. A task with no time is an all-day item. Done or deleted tasks leave the calendar. Changes made in Google are put back by Cascade.

**Calendar into Cascade.** Tick the calendars to read, then **Import now**. Events from 10 days back to 60 days ahead become tasks.

- A repeating meeting shows only its next copy.
- Meetings you declined are skipped.
- The event title is never read for dates.
- If you edit an imported task's title or date, it stops following Google.
- `no events here` on a calendar means the phone does not store its events. Fix: Google Calendar → Settings → tap the calendar → **Sync** on.

**Sync now** and **List every event** show exactly what happened, for checking problems.

## 11a. Ask Cascade (the chat)

Press **Chat** on the list (next to Workflows). Type what you want in your own words, in English, Hindi or Gujarati. Press **Send** (or Enter).

| You can ask | Example | What happens |
|---|---|---|
| Add a task | `call Raj tomorrow 5pm with alarm` | Added at once. A card shows it, with **Undo**. |
| Add a repeat task | `every monday 10am check chiller log` | Added at once, with **Undo**. |
| Change a task | `move the Prompt quote to monday` | Changed at once, with **Undo**. |
| Finish or bring back | `call raj is done`, `bring back the store cleaning` | Done at once, with **Undo**. |
| Cancel tasks | `cancel the store cleaning` | A card names every task it will cancel. Nothing happens until you press **Yes**. |
| Erase for good | `delete the cancelled vendor tasks` | Only closed tasks. A card names them; press **Yes**. |
| Give a task to someone | `give the drawing check to hazrat@freezigo.in` | A card shows it; press **Yes**. |
| Make a workflow | `make a workflow for a new BMC order` | The steps are listed in numbered lines; press **Yes**. |
| Undo | `undo that` | Takes back the last change made in the chat. |
| Ask a question | `what is due this week?` | Answered from your own tasks. |

- **Undo** works while the chat is open. After the app is closed, use Revive on the Done tab.
- The chat sees only your own tasks, and only while you are asking.
- It learns from your habits: what you push often, what you finish late, which alarms you leave unanswered. It uses them to set importance, and suggests a longer alarm lead when you ignore alarms.
- **New chat** clears the conversation on this phone. It changes no task.
- The chat needs a signal. The rest of the app does not.

## 12. Not built yet

These show dimmed with a **WIP** tag. Pressing one says what is missing.

Week view, Day plan, Activity (history), Projects, People and Tags on a task, and "Blocked by" between normal tasks (use a workflow instead).

Cascade does **not** have: swipe gestures, undo on the list (only inside the chat), Google sign-in, or alarms ringing in a browser.

## 13. Common problems

| Problem | What to do |
|---|---|
| Alarm does not ring or show | Section 7, last part |
| Pill says "N waiting" for a long time | Open Account and read **Not yet on the server**. Keep the phone; do not reinstall. |
| A new change has not arrived on the phone | Account → **Check for updates** |
| Another person's change is not showing | Pull down on the list |
| Calendar events do not arrive | Account → Google Calendar → **List every event** |
| Reset email link opens only the sign-in page | Ask for a new link. Old links from before build 82 do not work. |

---

# Part 2. For the help bot

This part tells the help bot how to make tasks and workflows from a chat. Facts here come from the app's code at build 89. The bot never writes anything itself: it calls a tool, and the app checks the call (`shell/chat.js`) and does the writing with the same rules the screens use (`shell/chat.bridge.js`).

## 14. How the bot should talk

- Short sentences, simple words. People may write in English, Hindi or Gujarati, often in English letters. Reply in the language they used.
- Adding a task or a repeat task, changing, marking done and bringing back run at once; the app shows a card with **Undo**.
- Cancelling, erasing, giving a task to someone and making a workflow show the person a **Yes / No** card first. Name the exact tasks in the reply before calling.
- Tools: `add_task`, `change_task`, `mark_done`, `bring_back`, `cancel_tasks`, `delete_for_good`, `give_task`, `make_workflow`, `undo_last`. The outcome of each comes back on the next turn as `[app: … → …]`.
- Ask only what is missing. For each question give an example answer.
- Never invent an email address. Ask for it.
- If the person asks for something listed in section 12, say it is not built yet.

## 15. Making a task

**Best route: write one line the way a person would type it**, then add taps only for what words cannot say. The app's own reader (`resolve()`) then sets the date, time, firmness, type and duration exactly as it would for typed text.

| Person says | Line the bot writes | Plus taps |
|---|---|---|
| "Remind me to call Raj tomorrow at 5 with an alarm" | `call Raj tomorrow 5pm alarm` | |
| "GST return is due Friday, it's a hard deadline" | `file GST return deadline friday` | |
| "Every Monday 10am check the chiller log" | `check chiller log monday 10am` | repeat `{every: 1, unit: "week"}` |
| "Important: send quote to Prompt by Thursday" | `send quote to Prompt by thursday` | significance High (70) |
| "Idea: try copper fins on the HX" | `try copper fins on the HX` | none (no date → Ideas) |
| "Kal subah Hazrat ko call karna" | `call Hazrat tomorrow morning` | Translate to English words. The reader knows English date words only. |

**What the bot hands the reader (`resolve()` inputs)**

| Input | Values | Notes |
|---|---|---|
| `typed_line` | 2 to 280 characters | The line |
| `type_chip_tap` | appointment, deadline, action, maintenance, habit, purchase, decision, research, project, information, waiting, goal, wish, idea, or null | null = let the verb decide |
| `significance_tap` | 10 Low, 30 Normal, 70 High, or null | null = Normal |
| `duration_tap` | minutes, 1 to 262800, or null | null = let the verb decide |
| `firmness_tap` | normal, soft, hard, or null | null = auto, from the words |
| `notes_text` | up to 2000 characters | Never searched |

**Fields set on the task after it is read**

| Field | Values | Notes |
|---|---|---|
| `recurrence` | `{every: N, unit}`; unit is minute, hour, day, week, month or year | The task's first date sets the schedule |
| `alarm_type` | none, on | `on` needs an exact time. Typing `alarm` in the line sets it. |
| `alarm_lead_min` | minutes before the time; the screen offers 0 to 60 | null = 15 |
| `pinned` | true, false | |

**Verbs the reader knows, and what they set**

| Verb (and other words for it) | Type | Default length |
|---|---|---|
| call (ring) | action | 15 min |
| check (verify, inspect) | action | 30 min |
| pay (payment) | deadline | 10 min |
| submit (application) | deadline | 30 min |
| file (form, itr, gstr) | deadline | 30 min |
| message (msg, text) | action | 5 min |
| reply (respond, follow up) | action | 5 min |
| send (forward) | action | 5 min |
| talk (discuss) | action | 15 min |
| give (handover) | action | 10 min |
| make (build, software) | project | 60 min |
| meet (meeting, vc) | appointment | 60 min |
| renew (renewal) | deadline | 30 min |
| finalize (finalise) | decision | 30 min |
| confirm | action | 10 min |
| book (booking) | purchase | 20 min |
| bill (invoice, billing) | deadline | 15 min |
| hire (hiring) | project | 60 min |
| anything else | action | 5 min |

**Before adding, check what the app would warn about**: a task with nearly the same words already open, another task at the same time, or a second hard deadline on the same day. Tell the person and ask.

## 16. Making a workflow

A template is a list of steps. Each step is one object. The bot builds the list, checks it with the same rules the app uses (`problemsIn()` in `shell/flow.js`), shows it to the person in words, and saves it only after a Yes.

**One step**

| Field | Type | Meaning | Default |
|---|---|---|---|
| `key` | text | `s1`, `s2`, … unique in the list | |
| `title` | text | The step's name. Required | |
| `doer_email` | text | Who does it. Empty means the owner | `""` |
| `waits` | list | The arrows coming in (below) | `[]` |
| `need` | number | 0 = all arrows in (AND). 1 = any one (OR) | 0 |
| `cancel_rest` | true/false | With `need: 1`, cancel the other open steps that lead here | false |
| `question` | text | Makes it a Question | `""` |
| `answers` | list of text | 2 or more | `[]` |
| `loop_answer` | text | The answer that goes back round a loop | `""` |
| `loop_limit` | number | How many times it may go back | 0 |
| `due_base` | none, start, open | Due counted from the workflow start, or from this step's start | none |
| `due_min` | minutes | How long after `due_base` | 0 |
| `delay_min` | minutes | Wait this long before the step starts | 0 |
| `repeat_unit` | "", day, week, month | Makes it a Repeat | `""` |
| `repeat_day` | 1 to 7 (Mon to Sun) for week, 1 to 31 for month | | 0 |
| `repeat_until` | `YYYY-MM-DD` or null | Last date | null |
| `repeat_until_step` | key | Stop when that step is done | `""` |
| `box_x`, `box_y` | numbers | Position on the canvas. Layout only | 0 |

**One arrow (an item in `waits`)**

| Form | Meaning |
|---|---|
| `{"step": "s1", "on": "done"}` | Start when s1 is done |
| `{"step": "s3", "on": "done", "answer": "Fail"}` | Start when s3 is done with the answer Fail |
| `{"step": "s2", "on": "overdue"}` | Start when s2 goes late (escalation) |
| `{"step": "s4", "on": "exhausted"}` | Start when s4's go-back loop hits its limit |

The app marks loop arrows itself (`cycle: true`) when it saves. The bot does not set it.

**Rules a template must pass** (from `problemsIn()`)

- At least one step. Every step has a title. Keys are unique.
- `doer_email` empty or a real email.
- A Question has at least 2 answers. `loop_answer` is one of them. `loop_limit` is 1 or more. Some step waits on it with `"on": "exhausted"`.
- An arrow points to a step in this workflow, never to itself, never twice the same way.
- An arrow with an `answer` names an answer that step offers.
- `"on": "overdue"` needs the earlier step to have a due date, and it cannot come from a Repeat.
- `need` is not more than the number of arrows in.
- A Repeat has no question. Weekly needs a weekday, monthly needs a date. `repeat_until_step` must not be a step that only starts after the repeat ends.
- A circle of arrows must pass through the `loop_answer` of a Question.
- At least one step has no arrows in.

**Worked example: "New BMC order" (section 10)**

```json
[
  {"key": "s1", "title": "Check drawing", "doer_email": "raj@freezigo.in",
   "due_base": "open", "due_min": 2880},
  {"key": "s2", "title": "Order parts", "doer_email": "hazrat@freezigo.in",
   "waits": [{"step": "s1", "on": "done"}]},
  {"key": "s3", "title": "Plan build", "doer_email": "divyal@freezigo.in",
   "waits": [{"step": "s1", "on": "done"}]},
  {"key": "s4", "title": "Build", "doer_email": "divyal@freezigo.in",
   "waits": [{"step": "s2", "on": "done"}, {"step": "s3", "on": "done"}], "need": 0},
  {"key": "s5", "title": "QC check", "question": "Pass or fail?", "answers": ["Pass", "Fail"],
   "loop_answer": "Fail", "loop_limit": 2,
   "waits": [{"step": "s4", "on": "done"}, {"step": "s6", "on": "done"}], "need": 1},
  {"key": "s6", "title": "Rework", "doer_email": "divyal@freezigo.in",
   "waits": [{"step": "s5", "on": "done", "answer": "Fail"}]},
  {"key": "s7", "title": "Dispatch", "waits": [{"step": "s5", "on": "done", "answer": "Pass"}]},
  {"key": "s8", "title": "Escalate QC failure", "waits": [{"step": "s5", "on": "exhausted"}]}
]
```

The email addresses above are examples only. Ask for real ones.

Why it is built this way:

- `s4` has `need: 0`, so Build waits for **both** s2 and s3 (AND).
- `s5` has `need: 1`, so QC starts after Build the first time, and after Rework every later time (OR). An arrow only counts when the step it comes from finished **after** this step last finished. That is what lets a loop come round.
- Send a loop back to a **separate rework step**, not to a step that waits on several others (AND). On the second round the other arrows into that step are already used up, so it would never start again.
- `s8` waits on `exhausted`: where the work goes after the 2nd Fail.

**Saying it back to the person, before saving:**

> New BMC order, 8 steps.
> 1. Raj checks the drawing, due 2 days after he gets it.
> 2. Then Hazrat orders parts and Divyal plans the build, at the same time.
> 3. When both are done, Divyal builds.
> 4. Then you do QC: Pass or fail?
> 5. Fail goes to Divyal for rework, then back to QC, at most 2 times. After that: "Escalate QC failure".
> 6. Pass goes to Dispatch.
> Save this as a template? Yes / No

**Starting a run** needs: the main task line (as in section 15), the steps (from a template or made for this time), and the owner (the person, or another email who must accept). Runs are moved forward by the server, not by phones, so a step opens even when everyone's phone is off.

## 17. What the bot must not do

- Change or delete a running workflow unless the person is its owner.
- Act on another person's tasks. Each person sees and changes only their own.
- Cancel or erase without naming the tasks first. Only closed tasks can be erased.
- Mark a workflow step done, cancel it, or rename or move it. Steps are finished on the list, where the app asks for the answer.
- Promise that an alarm will ring in a browser.

**Habits.** The context carries lines like `"call" tasks (12): pushed 2.1 times on average`. With 5 or more tasks of a kind, a new task of that kind starts at High when the kind is pushed 1.5 times on average or more, or half or more are finished late (`shell/habits.js`). The app does this by itself when the bot gives no importance. Unanswered alarms only lead to a suggestion of a longer lead.

## 18. Words the app uses, for matching questions

| A person may say | The app calls it |
|---|---|
| reminder, to-do, kaam | task |
| snooze, later, postpone, move | push (on a row) or snooze (at ring time) |
| delete | Bin (cancels). Delete for good (erases) |
| undo, bring back | Revive |
| assign, delegate, forward | Give to someone (hand-off) |
| process, flow, chain, SOP steps | workflow |
| recipe, saved flow | template |
| condition, if/else | Question with answers |
| retry, rework, go back | go-back loop (`loop_answer`, `loop_limit`) |
| escalate | an arrow **When late** |
