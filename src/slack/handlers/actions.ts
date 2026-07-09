import type { App, BlockAction, BlockElementAction } from '@slack/bolt';
import type { Client } from '@temporalio/client';
import { logger } from '../../lib/logger.js';

type BlockActionsBody = BlockAction<BlockElementAction>;

/**
 * Registers action handlers for interactive Block Kit buttons.
 * Each handler is a thin layer: parse action_id → signal workflow → update message.
 */
export function registerActionHandlers(app: App, temporalClient: Client): void {
  // Handle all actions starting with "snooze_remind_"
  app.action(/^snooze_remind_.+$/, async ({ action, ack, body, respond }) => {
    await ack();

    if (body.type !== 'block_actions') return;

    const actionBody = body as BlockActionsBody;
    const actionData = action as { action_id?: string };
    const actionId = actionData.action_id ?? '';
    const userId = actionBody.user.id;

    // Parse action_id: "snooze_remind_{reminderId}_{duration}"
    const parsed = parseSnoozeActionId(actionId);
    if (!parsed) {
      logger.error({ actionId }, 'Failed to parse snooze action_id');
      return;
    }

    const { reminderId, duration } = parsed;

    // Calculate snooze time
    const now = new Date();
    let snoozeUntil: Date;
    let durationLabel: string;

    if (duration === 'tomorrow') {
      snoozeUntil = new Date(now);
      snoozeUntil.setDate(snoozeUntil.getDate() + 1);
      snoozeUntil.setHours(9, 0, 0, 0);
      durationLabel = 'until tomorrow at 9:00 AM';
    } else {
      const durationMs = parseDurationString(duration);
      if (!durationMs) {
        logger.error({ duration }, 'Failed to parse duration');
        return;
      }
      snoozeUntil = new Date(now.getTime() + durationMs);
      durationLabel = formatDurationLabel(durationMs);
    }

    const workflowId = `reminder-${userId}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('snoozeReminder', {
        id: reminderId,
        snoozeUntil: snoozeUntil.toISOString(),
        durationLabel,
      });

      logger.info(
        { workflowId, reminderId, userId, duration, snoozeUntil: snoozeUntil.toISOString() },
        'Snooze signal sent',
      );

      // Update the original message
      if (actionBody.container && 'message_ts' in actionBody.container && actionBody.container.message_ts) {
        const messageTs = actionBody.container.message_ts as string;
        const channelId = actionBody.container.channel_id as string;
        const reminderText = extractReminderText(actionBody);

        const { WebClient } = await import('@slack/web-api');
        const { env } = await import('../../config/env.js');
        const client = new WebClient(env.SLACK_BOT_TOKEN);

        await client.chat.update({
          channel: channelId,
          ts: messageTs,
          text: `\u2705 Reminder Snoozed: ${reminderText}`,
          blocks: [
            {
              type: 'header',
              text: { type: 'plain_text', text: '\u2705 Reminder Snoozed', emoji: true },
            },
            {
              type: 'section',
              text: { type: 'mrkdwn', text: `*${reminderText}*` },
            },
            {
              type: 'context',
              elements: [{ type: 'mrkdwn', text: `Snoozed ${durationLabel}` }],
            },
          ],
        });
      }

      if (respond) {
        await respond({
          response_type: 'ephemeral',
          text: `\u2705 Reminder snoozed ${durationLabel}.`,
        });
      }
    } catch (err) {
      logger.error({ err, workflowId, reminderId }, 'Failed to snooze reminder');
      if (respond) {
        await respond({ response_type: 'ephemeral', text: 'Failed to snooze reminder. Please try again.' });
      }
    }
  });

  // Handle all actions starting with "dismiss_remind_"
  app.action(/^dismiss_remind_.+$/, async ({ action, ack, body, respond }) => {
    await ack();

    if (body.type !== 'block_actions') return;

    const actionBody = body as BlockActionsBody;
    const actionData = action as { action_id?: string };
    const actionId = actionData.action_id ?? '';
    const userId = actionBody.user.id;

    const reminderId = actionId.replace('dismiss_remind_', '');
    const workflowId = `reminder-${userId}`;

    try {
      const handle = temporalClient.workflow.getHandle(workflowId);
      await handle.signal('cancelReminder', { id: reminderId });

      logger.info({ workflowId, reminderId, userId }, 'Dismiss signal sent');

      if (actionBody.container && 'message_ts' in actionBody.container && actionBody.container.message_ts) {
        const messageTs = actionBody.container.message_ts as string;
        const channelId = actionBody.container.channel_id as string;
        const reminderText = extractReminderText(actionBody);

        const { WebClient } = await import('@slack/web-api');
        const { env } = await import('../../config/env.js');
        const client = new WebClient(env.SLACK_BOT_TOKEN);

        await client.chat.update({
          channel: channelId,
          ts: messageTs,
          text: `\u274c Reminder Dismissed: ${reminderText}`,
          blocks: [
            {
              type: 'header',
              text: { type: 'plain_text', text: '\u274c Reminder Dismissed', emoji: true },
            },
            {
              type: 'section',
              text: { type: 'mrkdwn', text: `*${reminderText}*` },
            },
            {
              type: 'context',
              elements: [{ type: 'mrkdwn', text: 'This reminder has been cancelled.' }],
            },
          ],
        });
      }

      if (respond) {
        await respond({ response_type: 'ephemeral', text: '\u2705 Reminder dismissed.' });
      }
    } catch (err) {
      logger.error({ err, workflowId, reminderId }, 'Failed to dismiss reminder');
      if (respond) {
        await respond({ response_type: 'ephemeral', text: 'Failed to dismiss reminder. Please try again.' });
      }
    }
  });

  logger.info('Action handlers registered');
}

/**
 * Parses a snooze action_id.
 * Format: "snooze_remind_{reminderId}_{duration}"
 */
function parseSnoozeActionId(actionId: string): { reminderId: string; duration: string } | null {
  const rest = actionId.replace('snooze_remind_', '');
  const lastUnderscore = rest.lastIndexOf('_');
  if (lastUnderscore === -1) return null;

  const reminderId = rest.slice(0, lastUnderscore);
  const duration = rest.slice(lastUnderscore + 1);

  if (!reminderId || !duration) return null;
  return { reminderId, duration };
}

/**
 * Parses a duration string into milliseconds.
 */
function parseDurationString(text: string): number | null {
  const match = text.match(/^(\d+)(m|h|d|w)$/);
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
 * Formats milliseconds into a human-readable duration label.
 */
function formatDurationLabel(ms: number): string {
  const hours = Math.floor(ms / (60 * 60 * 1000));
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `for ${days} day${days !== 1 ? 's' : ''}`;
  }
  if (hours > 0) {
    return `for ${hours} hour${hours !== 1 ? 's' : ''}`;
  }
  return `for ${minutes} minute${minutes !== 1 ? 's' : ''}`;
}

/**
 * Extracts the reminder text from a block_actions body.
 */
function extractReminderText(body: BlockActionsBody): string {
  try {
    const message = body.message as { blocks?: Array<{ type: string; text?: { type: string; text: string } }> } | undefined;
    if (!message?.blocks) return 'Unknown reminder';

    for (const block of message.blocks) {
      if (block.type === 'section' && block.text?.type === 'mrkdwn') {
        return block.text.text.replace(/\*/g, '');
      }
    }
  } catch {
    // Fallback
  }
  return 'Unknown reminder';
}
