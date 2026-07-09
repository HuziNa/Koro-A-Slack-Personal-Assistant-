import { WebClient } from '@slack/web-api';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

// Singleton Slack Web API client for posting messages
const slack = new WebClient(env.SLACK_BOT_TOKEN);

export interface SendReminderParams {
  /** User's Slack ID (for DM channel) */
  userId: string;
  /** Reminder text */
  text: string;
  /** Reminder ID (for action_id routing) */
  reminderId: string;
}

/**
 * Posts a Block Kit reminder notification to a user's DM.
 * Includes interactive buttons: Snooze 1h, Snooze Tomorrow, Dismiss.
 * This is a Temporal Activity — it performs a side effect (HTTP call to Slack API).
 */
export async function sendReminderNotification(params: SendReminderParams): Promise<string> {
  const { userId, text, reminderId } = params;

  logger.info(
    { userId, reminderId, text },
    'Sending reminder notification',
  );

  const result = await slack.chat.postMessage({
    channel: userId,
    text: `\u23f0 Reminder: ${text}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '\u23f0 Reminder',
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${text}*`,
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: 'Snooze 1h',
              emoji: true,
            },
            action_id: `snooze_remind_${reminderId}_1h`,
            value: '3600000',
          },
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: 'Snooze Tomorrow',
              emoji: true,
            },
            action_id: `snooze_remind_${reminderId}_tomorrow`,
            value: 'tomorrow',
          },
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: 'Dismiss',
              emoji: true,
            },
            action_id: `dismiss_remind_${reminderId}`,
            style: 'danger',
          },
        ],
      },
    ],
  });

  if (!result.ok) {
    throw new Error(`Slack API error: ${result.error}`);
  }

  logger.info(
    { userId, reminderId, ts: result.ts },
    'Reminder notification sent',
  );

  return result.ts as string;
}

/**
 * Updates a reminder notification message after a button click.
 * Replaces the interactive buttons with a status message.
 */
export async function updateReminderMessage(params: {
  channel: string;
  ts: string;
  text: string;
  status: 'snoozed' | 'dismissed';
  statusText: string;
}): Promise<void> {
  const { channel, ts, text, status, statusText } = params;

  const headerIcon = status === 'snoozed' ? '\u2705 Reminder Snoozed' : '\u274c Reminder Dismissed';

  const result = await slack.chat.update({
    channel,
    ts,
    text: `${headerIcon}: ${text}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: headerIcon,
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${text}*`,
        },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: statusText,
          },
        ],
      },
    ],
  });

  if (!result.ok) {
    throw new Error(`Slack API error: ${result.error}`);
  }

  logger.info(
    { channel, ts, status },
    'Reminder message updated',
  );
}
