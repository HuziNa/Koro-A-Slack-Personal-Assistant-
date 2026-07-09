import { proxyActivities } from '@temporalio/workflow';
import type { InternalMessage } from '../types/message.js';
import type * as activities from '../activities/index.js';

// Activity proxies with timeouts
const { postSlackMessage } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 3,
  },
});

/**
 * Main assistant workflow.
 * Receives a Slack message, posts a reply via the Slack Activity.
 *
 * This is a "fat workflow" — it orchestrates business logic.
 * Side effects (Slack API calls) happen inside Activities.
 */
export async function assistantWorkflow(
  message: InternalMessage,
): Promise<string> {
  // Post a reply back to the same Slack conversation
  // Use thread_ts if the message was in a thread, otherwise post to the channel
  const replyTs = await postSlackMessage({
    channel: message.channel,
    text: 'Hello from Temporal 👋',
    ...(message.threadTs ? { threadTs: message.threadTs } : {}),
  });

  return `Reply posted in ${message.channel} with ts ${replyTs}`;
}
