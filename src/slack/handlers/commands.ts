import type { App } from '@slack/bolt';
import type { Client } from '@temporalio/client';
import { nanoid } from 'nanoid';
import { parseTime } from '../../lib/time.js';
import { logger } from '../../lib/logger.js';

const TASK_QUEUE = 'slack-ai-task-queue';

/**
 * Registers all slash command handlers on the Bolt App.
 * Each handler is a thin layer: validate → parse → signal/start workflow.
 */
export function registerCommandHandlers(app: App, temporalClient: Client): void {
  app.command('/remindlater', async ({ command, ack, respond }) => {
    await ack();

    const { text, user_id, channel_id, response_url } = command;

    // Validate required fields
    if (!text || !text.trim()) {
      await respond({
        response_type: 'ephemeral',
        text: 'Please provide a reminder. Usage: `/remindlater <text> at <time>` or `/remindlater <text> every <interval>`',
      });
      return;
    }

    // Parse the time expression from the text
    // Strategy: try to split on "at" or "every" — text before is the reminder, text after is the time
    const { reminderText, timeExpression } = extractTimeExpression(text);

    if (!timeExpression) {
      await respond({
        response_type: 'ephemeral',
        text: 'I couldn\'t understand the time. Try:\n\u2022 `/remindlater Check server at 3pm`\n\u2022 `/remindlater Team standup at 9:00`\n\u2022 `/remindlater Backup at 2h`',
      });
      return;
    }

    // Parse the time expression (absolute timestamp or recurrence)
    const now = new Date();
    const parsedTime = parseTime(timeExpression, now);

    if (!parsedTime) {
      await respond({
        response_type: 'ephemeral',
        text: `I couldn't parse the time "${timeExpression}". Try formats like:\n\u2022 3pm, 15:00, 3:30pm\n\u2022 in 2 hours, in 30m, in 1d\n\u2022 tomorrow 9am\n\u2022 next monday`,
      });
      return;
    }

    // Generate unique reminder ID
    const reminderId = `remind-${nanoid(8)}`;

    // Build the structured input for the workflow
    const workflowInput = {
      id: reminderId,
      text: reminderText,
      createdAt: now.toISOString(),
      trigger: parsedTime.type === 'absolute'
        ? { type: 'absolute' as const, timestamp: parsedTime.timestamp }
        : { type: 'recurrence' as const, intervalMs: parsedTime.intervalMs, description: parsedTime.description },
    };

    // Workflow ID is deterministic per user
    const workflowId = `reminder-${user_id}`;

    try {
      // Try to signal an existing reminder workflow
      const handle = temporalClient.workflow.getHandle(workflowId);

      // Signal the workflow to add a reminder
      await handle.signal('addReminder', workflowInput);

      logger.info(
        { workflowId, reminderId, userId: user_id },
        'Reminder signal sent to existing workflow',
      );
    } catch {
      // No existing workflow — start a new one, then signal
      try {
        const handle = await temporalClient.workflow.start('reminderWorkflow', {
          args: [[]], // Start with empty reminders list
          taskQueue: TASK_QUEUE,
          workflowId,
        });

        // Now signal the newly started workflow
        await handle.signal('addReminder', workflowInput);

        logger.info(
          { workflowId, reminderId, userId: user_id },
          'Reminder workflow started and signaled',
        );
      } catch (err) {
        logger.error({ err, workflowId, reminderId }, 'Failed to start reminder workflow');

        await respond({
          response_type: 'ephemeral',
          text: 'Sorry, I encountered an error creating your reminder. Please try again.',
        });
        return;
      }
    }

    // Format the confirmation message
    let timeDesc: string;
    if (parsedTime.type === 'absolute') {
      const mins = Math.round(parsedTime.secondsFromNow / 60);
      if (mins < 60) {
        timeDesc = `in ${mins} minute${mins !== 1 ? 's' : ''}`;
      } else {
        const hours = Math.round(mins / 60);
        timeDesc = `in ${hours} hour${hours !== 1 ? 's' : ''}`;
      }
    } else {
      timeDesc = parsedTime.description;
    }

    await respond({
      response_type: 'ephemeral',
      text: `✅ Reminder set: "${reminderText}" — ${timeDesc}\nID: \`${reminderId}\``,
    });

    logger.info(
      { userId: user_id, reminderId, text: reminderText, timeExpression, timeDesc },
      'Reminder created',
    );
  });

  app.command('/reminders', async ({ command, ack, respond }) => {
    await ack();

    const { user_id } = command;
    const workflowId = `reminder-${user_id}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);

      // Query the workflow for active reminders
      const reminders = await handle.query('listReminders');

      if (!reminders || (Array.isArray(reminders) && reminders.length === 0)) {
        await respond({
          response_type: 'ephemeral',
          text: 'You have no active reminders. Use `/remindlater <text> at <time>` to create one.',
        });
        return;
      }

      // Format the reminder list
      const lines = ['📋 **Your Reminders**\n'];

      if (Array.isArray(reminders)) {
        for (const reminder of reminders) {
          const r = reminder as { id: string; text: string; status: string; trigger: { type: string; description?: string } };
          const statusIcon = r.status === 'snoozed' ? '🟡' : r.status === 'active' ? '🔴' : '🟢';
          const schedule = r.trigger.type === 'recurrence' ? r.trigger.description : 'one-time';
          lines.push(`${statusIcon} \`${r.id}\` "${r.text}" — ${schedule}`);
        }
      }

      lines.push('\nUse `/cancel <id>` or `/snoozenow <id> <duration>` to manage.');

      await respond({
        response_type: 'ephemeral',
        text: lines.join('\n'),
      });
    } catch {
      await respond({
        response_type: 'ephemeral',
        text: 'You have no active reminders. Use `/remindlater <text> at <time>` to create one.',
      });
    }
  });

  app.command('/snoozenow', async ({ command, ack, respond }) => {
    await ack();

    const { text, user_id } = command;

    if (!text || !text.trim()) {
      await respond({
        response_type: 'ephemeral',
        text: 'Usage: `/snoozenow <reminder-id> <duration>`\nExample: `/snoozenow abc123 30m`',
      });
      return;
    }

    // Parse: "<id> <duration>"
    const parts = text.trim().split(/\s+/);
    if (parts.length < 2 || !parts[0] || !parts[1]) {
      await respond({
        response_type: 'ephemeral',
        text: 'Usage: `/snoozenow <reminder-id> <duration>`\nExample: `/snoozenow abc123 30m`',
      });
      return;
    }

    const reminderId = parts[0];
    const durationStr = parts[1];

    // Parse the duration
    const durationMs = parseDuration(durationStr);
    if (!durationMs) {
      await respond({
        response_type: 'ephemeral',
        text: `I couldn't understand the duration "${durationStr}". Try: \`30m\`, \`1h\`, \`2h\`, \`1d\``,
      });
      return;
    }

    const snoozeUntil = new Date(Date.now() + durationMs);
    const workflowId = `reminder-${user_id}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('snoozeReminder', {
        id: reminderId,
        snoozeUntil: snoozeUntil.toISOString(),
        durationLabel: formatDuration(durationMs),
      });

      await respond({
        response_type: 'ephemeral',
        text: `✅ Reminder \`${reminderId}\` snoozed for ${formatDuration(durationMs)}.`,
      });
    } catch {
      await respond({
        response_type: 'ephemeral',
        text: `I couldn't find reminder \`${reminderId}\`. Use \`/reminders\` to see your active reminders.`,
      });
    }
  });

  app.command('/cancel', async ({ command, ack, respond }) => {
    await ack();

    const { text, user_id } = command;

    if (!text || !text.trim()) {
      await respond({
        response_type: 'ephemeral',
        text: 'Usage: `/cancel <reminder-id>`\nExample: `/cancel abc123`',
      });
      return;
    }

    const reminderId = text.trim();
    const workflowId = `reminder-${user_id}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('cancelReminder', { id: reminderId });

      await respond({
        response_type: 'ephemeral',
        text: `✅ Reminder \`${reminderId}\` cancelled.`,
      });
    } catch {
      await respond({
        response_type: 'ephemeral',
        text: `I couldn't find reminder \`${reminderId}\`. Use \`/reminders\` to see your active reminders.`,
      });
    }
  });

  app.command('/task', async ({ command, ack, respond }) => {
    await ack();

    const { text, user_id } = command;

    if (!text || !text.trim()) {
      await respond({
        response_type: 'ephemeral',
        text: 'Please provide a task description. Usage: `/task <description>`',
      });
      return;
    }

    const taskId = `task-${nanoid(8)}`;
    const now = new Date();
    const workflowId = `task-${user_id}`;

    try {
      // Try to signal existing workflow
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('addTask', {
        id: taskId,
        description: text.trim(),
        createdAt: now.toISOString(),
      });

      logger.info(
        { workflowId, taskId, userId: user_id },
        'Task signal sent to existing workflow',
      );
    } catch {
      // Start new workflow, then signal
      try {
        const handle = await temporalClient.workflow.start('taskWorkflow', {
          args: [[]],
          taskQueue: TASK_QUEUE,
          workflowId,
        });

        await handle.signal('addTask', {
          id: taskId,
          description: text.trim(),
          createdAt: now.toISOString(),
        });

        logger.info(
          { workflowId, taskId, userId: user_id },
          'Task workflow started and signaled',
        );
      } catch (err) {
        logger.error({ err, workflowId, taskId }, 'Failed to start task workflow');

        await respond({
          response_type: 'ephemeral',
          text: 'Sorry, I encountered an error creating your task. Please try again.',
        });
        return;
      }
    }

    await respond({
      response_type: 'ephemeral',
      text: `✅ Task created: "${text.trim()}"\nID: \`${taskId}\``,
    });
  });

  app.command('/tasks', async ({ command, ack, respond }) => {
    await ack();

    const { user_id } = command;
    const workflowId = `task-${user_id}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      const tasks = await handle.query('listTasks');

      if (!tasks || (Array.isArray(tasks) && tasks.length === 0)) {
        await respond({
          response_type: 'ephemeral',
          text: 'You have no tasks. Use `/task <description>` to create one.',
        });
        return;
      }

      const lines = ['📋 **Your Tasks**\n'];

      if (Array.isArray(tasks)) {
        for (const task of tasks) {
          const t = task as { id: string; description: string; status: string; createdAt: string };
          const icon = t.status === 'completed' ? '✅' : '⬜';
          const date = new Date(t.createdAt).toLocaleDateString();
          lines.push(`${icon} \`${t.id}\` ${t.description} — created ${date}`);
        }
      }

      lines.push('\nUse `/done <id>` to mark complete.');

      await respond({
        response_type: 'ephemeral',
        text: lines.join('\n'),
      });
    } catch {
      await respond({
        response_type: 'ephemeral',
        text: 'You have no tasks. Use `/task <description>` to create one.',
      });
    }
  });

  app.command('/done', async ({ command, ack, respond }) => {
    await ack();

    const { text, user_id } = command;

    if (!text || !text.trim()) {
      await respond({
        response_type: 'ephemeral',
        text: 'Usage: `/done <task-id>`\nExample: `/done task-abc123`',
      });
      return;
    }

    const taskId = text.trim();
    const workflowId = `task-${user_id}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('completeTask', { id: taskId });

      await respond({
        response_type: 'ephemeral',
        text: `✅ Task \`${taskId}\` marked as complete.`,
      });
    } catch {
      await respond({
        response_type: 'ephemeral',
        text: `I couldn't find task \`${taskId}\`. Use \`/tasks\` to see your active tasks.`,
      });
    }
  });

  logger.info('Slash command handlers registered');
}

/**
 * Extracts the time expression from a remindlater command text.
 *
 * Strategy: look for "at" or "every" as the split point.
 * Everything before is the reminder text, everything after is the time.
 *
 * Examples:
 *   "Check server at 3pm"      → { reminderText: "Check server", timeExpression: "at 3pm" }
 *   "Team standup every 1d"    → { reminderText: "Team standup", timeExpression: "every 1d" }
 *   "Backup at 2h"             → { reminderText: "Backup", timeExpression: "at 2h" }
 */
function extractTimeExpression(text: string): { reminderText: string; timeExpression: string | null } {
  const trimmed = text.trim();

  // Try splitting on " every " (recurrence)
  const everyIndex = trimmed.toLowerCase().indexOf(' every ');
  if (everyIndex !== -1) {
    return {
      reminderText: trimmed.slice(0, everyIndex).trim(),
      timeExpression: trimmed.slice(everyIndex + 1).trim(), // "every ..."
    };
  }

  // Try splitting on " at " (absolute time)
  const atIndex = trimmed.toLowerCase().indexOf(' at ');
  if (atIndex !== -1) {
    return {
      reminderText: trimmed.slice(0, atIndex).trim(),
      timeExpression: trimmed.slice(atIndex + 1).trim(), // "at ..."
    };
  }

  // Try splitting on " in " (relative time)
  const inIndex = trimmed.toLowerCase().indexOf(' in ');
  if (inIndex !== -1) {
    return {
      reminderText: trimmed.slice(0, inIndex).trim(),
      timeExpression: trimmed.slice(inIndex + 1).trim(), // "in ..."
    };
  }

  // Try "tomorrow"
  const tomorrowIndex = trimmed.toLowerCase().indexOf('tomorrow');
  if (tomorrowIndex !== -1) {
    return {
      reminderText: trimmed.slice(0, tomorrowIndex).trim(),
      timeExpression: trimmed.slice(tomorrowIndex).trim(),
    };
  }

  // Try "next <day>"
  const nextIndex = trimmed.toLowerCase().indexOf('next ');
  if (nextIndex !== -1) {
    const afterNext = trimmed.slice(nextIndex + 5).toLowerCase();
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    for (const day of days) {
      if (afterNext.startsWith(day)) {
        return {
          reminderText: trimmed.slice(0, nextIndex).trim(),
          timeExpression: trimmed.slice(nextIndex).trim(),
        };
      }
    }
  }

  // No time expression found
  return { reminderText: trimmed, timeExpression: null };
}

/**
 * Parses a duration string like "30m", "1h", "2h", "1d" into milliseconds.
 */
function parseDuration(text: string): number | null {
  const match = text.trim().match(/^(\d+)(m|h|d|w)$/);
  if (!match) return null;

  const amount = parseInt(match[1] ?? '0', 10);
  const unit = match[2];

  switch (unit) {
    case 'm': return amount * 60 * 1000;
    case 'h': return amount * 60 * 60 * 1000;
    case 'd': return amount * 24 * 60 * 60 * 1000;
    case 'w': return amount * 7 * 24 * 60 * 60 * 1000;
    default: return null;
  }
}

/**
 * Formats milliseconds into a human-readable string.
 */
function formatDuration(ms: number): string {
  const hours = Math.floor(ms / (60 * 60 * 1000));
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days} day${days !== 1 ? 's' : ''}`;
  }
  if (hours > 0) {
    return `${hours} hour${hours !== 1 ? 's' : ''}`;
  }
  return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
}
