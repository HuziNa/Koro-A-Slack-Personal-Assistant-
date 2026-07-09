import { z } from 'zod';

// Zod schema for validating raw Slack message events
// Only the fields we care about — not the entire Slack payload
export const slackMessageEventSchema = z.object({
  channel: z.string().min(1),
  text: z.string(),
  user: z.string().min(1),
  ts: z.string().min(1),
  thread_ts: z.string().optional(),
  bot_id: z.string().optional(),
  subtype: z.string().optional(),
});

// Internal domain object that represents a user message
// This is what flows from Slack handler → Workflow → Activity
export const internalMessageSchema = z.object({
  channel: z.string().min(1),
  text: z.string(),
  userId: z.string().min(1),
  timestamp: z.string().min(1),
  threadTs: z.string().optional(),
});

export type SlackMessageEvent = z.infer<typeof slackMessageEventSchema>;
export type InternalMessage = z.infer<typeof internalMessageSchema>;

/**
 * Validates a raw Slack event and converts it to an InternalMessage.
 * Rejects bot messages and non-user message subtypes.
 */
export function parseSlackMessage(raw: unknown): InternalMessage | null {
  const result = slackMessageEventSchema.safeParse(raw);
  if (!result.success) return null;

  const event = result.data;

  // Ignore bot messages to avoid infinite loops
  if (event.bot_id) return null;

  // Ignore message subtypes (edits, deletes, etc.)
  if (event.subtype) return null;

  // Ignore empty messages
  if (!event.text.trim()) return null;

  return {
    channel: event.channel,
    text: event.text,
    userId: event.user,
    timestamp: event.ts,
    threadTs: event.thread_ts,
  };
}
