import { z } from 'zod';

/**
 * Base schema for all Slack slash command payloads.
 * Bolt provides these fields for every /command invocation.
 */
export const baseCommandPayloadSchema = z.object({
  command: z.string(),
  text: z.string(),
  user_id: z.string(),
  user_name: z.string(),
  channel_id: z.string(),
  channel_name: z.string(),
  team_id: z.string(),
  team_domain: z.string(),
  response_url: z.string().url(),
  trigger_id: z.string(),
});

export type BaseCommandPayload = z.infer<typeof baseCommandPayloadSchema>;

/**
 * /remindlater command payload.
 * Example: /remindlater Check server at 3pm
 * Parsed: { command: '/remindlater', text: 'Check server at 3pm' }
 */
export const remindCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/remindlater'),
});

export type RemindCommandPayload = z.infer<typeof remindCommandPayloadSchema>;

/**
 * Parsed /remind command — what the handler produces after parsing.
 * This is what gets sent to the workflow.
 */
export const parsedRemindCommandSchema = z.object({
  /** The reminder text (everything before the time expression) */
  text: z.string().min(1),
  /** The raw time expression (for logging) */
  rawTime: z.string().min(1),
  /** Parsed trigger — absolute timestamp or recurrence */
  trigger: z.union([
    z.object({
      type: z.literal('absolute'),
      timestamp: z.string().datetime(),
      secondsFromNow: z.number(),
    }),
    z.object({
      type: z.literal('recurrence'),
      intervalMs: z.number().int().positive(),
      description: z.string(),
    }),
  ]),
});

export type ParsedRemindCommand = z.infer<typeof parsedRemindCommandSchema>;

/**
 * /snoozenow command payload.
 * Example: /snoozenow abc123 30m
 */
export const snoozeCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/snoozenow'),
});

export type SnoozeCommandPayload = z.infer<typeof snoozeCommandPayloadSchema>;

/**
 * Parsed /snooze command.
 */
export const parsedSnoozeCommandSchema = z.object({
  /** Reminder ID to snooze */
  reminderId: z.string().min(1),
  /** Duration in milliseconds */
  durationMs: z.number().int().positive(),
  /** Human-readable duration (for display) */
  durationLabel: z.string(),
});

export type ParsedSnoozeCommand = z.infer<typeof parsedSnoozeCommandSchema>;

/**
 * /cancel command payload.
 * Example: /cancel abc123
 */
export const cancelCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/cancel'),
});

export type CancelCommandPayload = z.infer<typeof cancelCommandPayloadSchema>;

/**
 * /task command payload.
 * Example: /task Review pull requests
 */
export const taskCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/task'),
});

export type TaskCommandPayload = z.infer<typeof taskCommandPayloadSchema>;

/**
 * /done command payload.
 * Example: /done t1
 */
export const doneCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/done'),
});

export type DoneCommandPayload = z.infer<typeof doneCommandPayloadSchema>;

/**
 * /reminders command payload (no arguments).
 */
export const remindersCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/reminders'),
});

export type RemindersCommandPayload = z.infer<typeof remindersCommandPayloadSchema>;

/**
 * /tasks command payload (no arguments).
 */
export const tasksCommandPayloadSchema = baseCommandPayloadSchema.extend({
  command: z.literal('/tasks'),
});

export type TasksCommandPayload = z.infer<typeof tasksCommandPayloadSchema>;
