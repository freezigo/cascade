// Cascade — the four things that close or reopen one task (session 172).
//
// THEY LEFT `mvp.list.js` BECAUSE A SECOND CALLER ARRIVED. The chat can mark a
// task done, bring one back, cancel one and erase one, and each of those has
// rules the list learned one session at a time: Done clears the alarm and
// spawns the next repeat, Undone takes the spawn back and lands a repeat on
// its next date, the bin cancels rather than erases. A second copy of any of
// them in the chat is the drift this project has paid for five times.
//
// THE STORE IS AN ARGUMENT, never imported (session 127's rule): a write path
// that imports the real store cannot be reached by a check, and
// `check_chat.mjs` hands in one that records every call.

const v = new URL(import.meta.url).search;
const { spawn, nextDue, successorId, addSuccessor } = await import(`./repeat.js${v}`);
const { alarmCleared } = await import(`./alarm.js${v}`);

/** Done. A repeat spawns its next occurrence, with the derived id. */
export async function markDone(store, task, all, now) {
  await store.update(task.id, alarmCleared({ ...task, task_state: "done", closed_at: now, updated_at: now }));
  const next = spawn({ ...task, task_state: "done" }, successorId(task), now);
  await addSuccessor(store, next, all);
  return next ?? null;
}

/**
 * Back on the list. Takes back what the Done created, and lands a repeat on
 * the next date its own rule gives (session 129), because the catch-up would
 * otherwise cancel a stale occurrence straight back again.
 */
export async function reopen(store, task, all, now) {
  for (const t of all) if (t.spawned_from === task.id) await store.remove(t.id);
  const due = nextDue(task, now);
  const back = due
    ? { due_at: due, first_due_at: null, alarm_snoozed_until: null, alarm_unanswered_at: null }
    : {};
  await store.update(task.id, { ...task, ...back, task_state: "ready", closed_at: null, updated_at: now });
}

/** The bin. Cancelled, not erased, so Revive can bring it back (session 130). */
export async function cancel(store, task, now) {
  await store.update(task.id, alarmCleared({ ...task, task_state: "cancelled", closed_at: now, updated_at: now }));
}

/** The one erase. Only ever offered on a task that is already closed. */
export async function purge(store, task) {
  await store.remove(task.id);
}

/** Open tasks can be cancelled; only closed ones can be erased. */
export const isClosed = (task) => task?.task_state === "done" || task?.task_state === "cancelled";
