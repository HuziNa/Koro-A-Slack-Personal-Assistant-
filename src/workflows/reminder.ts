import {
  proxyActivities,
  sleep,
  setHandler,
  defineSignal,
  defineQuery,
  continueAsNew,
} from '@temporalio/workflow';
import type * as activities from '../activities/index.js';

// Activity proxies
const { sendReminderNotification } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 3 },
});

// Signal definitions
export const addReminderSignal = defineSignal<[{
  id: string;
  text: string;
  createdAt: string;
  trigger: { type: 'absolute'; timestamp: string } | { type: 'recurrence'; intervalMs: number; description: string };
  userId?: string;
}]>('addReminder');

export const cancelReminderSignal = defineSignal<[{ id: string }]>('cancelReminder');

export const snoozeReminderSignal = defineSignal<[{ id: string; snoozeUntil: string; durationLabel: string }]>('snoozeReminder');

// Query definitions
export const listRemindersQuery = defineQuery<Array<{
  id: string;
  text: string;
  status: string;
  trigger: { type: string; description?: string };
  createdAt: string;
  snoozedUntil?: string;
}>>('listReminders');

interface Reminder {
  id: string;
  text: string;
  createdAt: string;
  trigger: { type: 'absolute'; timestamp: string } | { type: 'recurrence'; intervalMs: number; description: string };
  status: 'active' | 'fired' | 'cancelled' | 'snoozed';
  nextFireAt?: string;
  snoozedUntil?: string;
  userId?: string;
}

/**
 * Reminder Workflow.
 * Manages all reminders for a single user.
 * Long-running workflow that uses signals, queries, and timers.
 */
export async function reminderWorkflow(initialReminders: Reminder[]): Promise<void> {
  const reminders = new Map<string, Reminder>();

  // Load initial reminders
  for (const r of initialReminders) {
    reminders.set(r.id, r);
  }

  // Register signal handlers
  setHandler(addReminderSignal, (input) => {
    const reminder: Reminder = {
      id: input.id,
      text: input.text,
      createdAt: input.createdAt,
      trigger: input.trigger,
      status: 'active',
    };
    if (input.userId) {
      reminder.userId = input.userId;
    }
    reminders.set(reminder.id, reminder);
  });

  setHandler(cancelReminderSignal, (input) => {
    const reminder = reminders.get(input.id);
    if (reminder) {
      reminder.status = 'cancelled';
    }
  });

  setHandler(snoozeReminderSignal, (input) => {
    const reminder = reminders.get(input.id);
    if (reminder) {
      reminder.status = 'snoozed';
      reminder.snoozedUntil = input.snoozeUntil;
    }
  });

  // Register query handler
  setHandler(listRemindersQuery, () => {
    return Array.from(reminders.values()).map((r) => {
      const result: {
        id: string;
        text: string;
        status: string;
        trigger: { type: string; description?: string };
        createdAt: string;
        snoozedUntil?: string;
      } = {
        id: r.id,
        text: r.text,
        status: r.status,
        trigger: r.trigger,
        createdAt: r.createdAt,
      };
      if (r.snoozedUntil) {
        result.snoozedUntil = r.snoozedUntil;
      }
      return result;
    });
  });

  // Main workflow loop — process reminders
  let signalCount = 0;

  while (true) {
    const activeReminders = Array.from(reminders.values()).filter(
      (r) => r.status === 'active' || r.status === 'snoozed'
    );

    if (activeReminders.length === 0) {
      // No active reminders — wait for signals indefinitely
      await sleep('1 year');
      continue;
    }

    // Find the next reminder to process
    let nextReminder: Reminder | null = null;
    let earliestTime = Infinity;

    for (const r of activeReminders) {
      let fireTime: number;

      if (r.status === 'snoozed' && r.snoozedUntil) {
        fireTime = new Date(r.snoozedUntil).getTime();
      } else if (r.trigger.type === 'absolute') {
        fireTime = new Date(r.trigger.timestamp).getTime();
      } else {
        // Recurrence — use nextFireAt or calculate from now
        fireTime = r.nextFireAt
          ? new Date(r.nextFireAt).getTime()
          : Date.now() + r.trigger.intervalMs;
      }

      if (fireTime < earliestTime) {
        earliestTime = fireTime;
        nextReminder = r;
      }
    }

    if (!nextReminder) {
      await sleep('1 year');
      continue;
    }

    // Calculate sleep duration
    const now = Date.now();
    const sleepMs = Math.max(0, earliestTime - now);

    // Sleep until the next reminder fires (or until interrupted by a signal)
    await sleep(sleepMs);

    // After sleep, check if the reminder is still active
    if (nextReminder.status === 'cancelled') {
      continue;
    }

    if (nextReminder.status === 'snoozed') {
      // Snoozed — will be processed in the next iteration
      continue;
    }

    // Fire the reminder
    try {
      await sendReminderNotification({
        userId: nextReminder.userId ?? '',
        text: nextReminder.text,
        reminderId: nextReminder.id,
      });

      // Update status based on trigger type
      if (nextReminder.trigger.type === 'recurrence') {
        // Recurring — schedule next fire
        nextReminder.status = 'active';
        nextReminder.nextFireAt = new Date(Date.now() + nextReminder.trigger.intervalMs).toISOString();
      } else {
        // One-time — mark as fired
        nextReminder.status = 'fired';
      }
    } catch (err) {
      // Activity failed — workflow continues, will retry on next iteration
    }

    signalCount++;

    // Continue-As-New if history gets too long
    if (signalCount > 50) {
      const active = Array.from(reminders.values()).filter(
        (r) => r.status === 'active' || r.status === 'snoozed'
      );
      await continueAsNew(active);
    }
  }
}
