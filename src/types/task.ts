import { z } from 'zod';

/**
 * Task status — lifecycle states.
 */
export const taskStatusSchema = z.enum([
  'active',     // Not yet completed
  'completed',  // Marked as done
]);

export type TaskStatus = z.infer<typeof taskStatusSchema>;

/**
 * Task record — stored in workflow state.
 */
export const taskSchema = z.object({
  /** Unique identifier */
  id: z.string().min(1),
  /** Task description */
  description: z.string().min(1),
  /** ISO 8601 timestamp of creation */
  createdAt: z.string().datetime(),
  /** ISO 8601 timestamp of completion (if completed) */
  completedAt: z.string().datetime().optional(),
  /** Current status */
  status: taskStatusSchema,
});

export type Task = z.infer<typeof taskSchema>;

/**
 * Input for adding a new task.
 */
export const addTaskInputSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  createdAt: z.string().datetime(),
});

export type AddTaskInput = z.infer<typeof addTaskInputSchema>;

/**
 * Input for completing a task.
 */
export const completeTaskInputSchema = z.object({
  id: z.string().min(1),
});

export type CompleteTaskInput = z.infer<typeof completeTaskInputSchema>;
