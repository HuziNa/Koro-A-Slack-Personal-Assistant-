import { z } from 'zod';

/**
 * Recurrence definition — structured, deterministic.
 * Contains no raw strings or natural language.
 * Workflows use this to calculate the next trigger time.
 */
export const recurrenceDefinitionSchema = z.object({
  type: z.literal('recurrence'),
  /** Recurrence interval in milliseconds */
  intervalMs: z.number().int().positive(),
  /** Human-readable description for display only (e.g., "every 2 hours") */
  description: z.string(),
});

export type RecurrenceDefinition = z.infer<typeof recurrenceDefinitionSchema>;

/**
 * Trigger definition — what the workflow receives.
 * Either an absolute timestamp or a recurrence pattern.
 * No raw natural language input reaches the workflow.
 */
export const reminderTriggerSchema = z.union([
  z.object({
    type: z.literal('absolute'),
    /** ISO 8601 timestamp when the reminder should fire */
    timestamp: z.string().datetime(),
  }),
  recurrenceDefinitionSchema,
]);

export type ReminderTrigger = z.infer<typeof reminderTriggerSchema>;

/**
 * Reminder status — lifecycle states.
 */
export const reminderStatusSchema = z.enum([
  'active',    // Waiting to fire
  'fired',     // Already sent notification
  'cancelled', // User cancelled
  'snoozed',   // Temporarily postponed
]);

export type ReminderStatus = z.infer<typeof reminderStatusSchema>;

/**
 * Reminder record — stored in workflow state.
 * Contains only validated, structured data.
 */
export const reminderSchema = z.object({
  /** Unique identifier */
  id: z.string().min(1),
  /** Reminder text (what to remind about) */
  text: z.string().min(1),
  /** ISO 8601 timestamp of creation */
  createdAt: z.string().datetime(),
  /** When to trigger — absolute or recurrence */
  trigger: reminderTriggerSchema,
  /** Current status */
  status: reminderStatusSchema,
  /** ISO 8601 timestamp of next fire (for recurrence, this is the next scheduled time) */
  nextFireAt: z.string().datetime().optional(),
  /** ISO 8601 timestamp when snoozed until (if status is snoozed) */
  snoozedUntil: z.string().datetime().optional(),
});

export type Reminder = z.infer<typeof reminderSchema>;

/**
 * Input for adding a new reminder.
 * This is what the command handler sends to the workflow.
 * Already validated and parsed — no raw strings.
 */
export const addReminderInputSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  createdAt: z.string().datetime(),
  trigger: reminderTriggerSchema,
});

export type AddReminderInput = z.infer<typeof addReminderInputSchema>;

/**
 * Input for cancelling a reminder.
 */
export const cancelReminderInputSchema = z.object({
  id: z.string().min(1),
});

export type CancelReminderInput = z.infer<typeof cancelReminderInputSchema>;

/**
 * Input for snoozing a reminder.
 */
export const snoozeReminderInputSchema = z.object({
  id: z.string().min(1),
  /** ISO 8601 timestamp when to snooze until */
  snoozeUntil: z.string().datetime(),
  /** Duration label for display (e.g., "1 hour") */
  durationLabel: z.string(),
});

export type SnoozeReminderInput = z.infer<typeof snoozeReminderInputSchema>;
