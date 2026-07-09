import type { App } from '@slack/bolt';
import type { Client } from '@temporalio/client';
import { parseSlackMessage } from '../../types/message.js';
import { assistantWorkflow } from '../../workflows/assistant.js';
import { logger } from '../../lib/logger.js';

const TASK_QUEUE = 'slack-ai-task-queue';

/**
 * Registers the message event handler on the Bolt App.
 * This is a thin layer: validate → parse → start workflow.
 * No business logic lives here.
 */
export function registerMessageHandler(app: App, temporalClient: Client): void {
  app.message(async ({ message, say }) => {
    // Only handle user messages (not bot messages, edits, deletes)
    const parsed = parseSlackMessage(message);
    if (!parsed) {
      logger.debug({ message }, 'Ignored non-user message');
      return;
    }

    logger.info(
      { userId: parsed.userId, channel: parsed.channel, text: parsed.text },
      'Received Slack message',
    );

    // Generate a unique workflow ID per message
    const workflowId = `assistant-${parsed.channel}-${parsed.timestamp}`;

    try {
      const handle = await temporalClient.workflow.start(assistantWorkflow, {
        args: [parsed],
        taskQueue: TASK_QUEUE,
        workflowId,
      });

      logger.info(
        { workflowId: handle.workflowId, runId: handle.firstExecutionRunId },
        'Temporal workflow started',
      );
    } catch (err) {
      logger.error({ err, workflowId }, 'Failed to start Temporal workflow');

      // Inform the user something went wrong
      await say({
        text: 'Sorry, I encountered an error processing your message. Please try again.',
        ...(parsed.threadTs ? { thread_ts: parsed.threadTs } : {}),
      });
    }
  });

  logger.info('Slack message handler registered');
}
