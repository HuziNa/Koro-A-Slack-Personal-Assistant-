import { WebClient } from '@slack/web-api';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

// Singleton Slack Web API client for posting messages
const slack = new WebClient(env.SLACK_BOT_TOKEN);

export interface PostMessageParams {
  channel: string;
  text: string;
  threadTs?: string | undefined;
}

/**
 * Posts a message to a Slack channel or thread.
 * This is a Temporal Activity — it performs a side effect (HTTP call to Slack API).
 * Temporal will automatically retry on failure.
 */
export async function postSlackMessage(params: PostMessageParams): Promise<string> {
  logger.info(
    { channel: params.channel, threadTs: params.threadTs },
    'Posting Slack message',
  );

  const result = await slack.chat.postMessage({
    channel: params.channel,
    text: params.text,
    ...(params.threadTs ? { thread_ts: params.threadTs } : {}),
  });

  if (!result.ok) {
    throw new Error(`Slack API error: ${result.error}`);
  }

  logger.info(
    { channel: params.channel, ts: result.ts },
    'Slack message posted successfully',
  );

  return result.ts as string;
}
