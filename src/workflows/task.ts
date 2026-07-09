import {
  sleep,
  setHandler,
  defineSignal,
  defineQuery,
} from '@temporalio/workflow';

// Signal definitions
export const addTaskSignal = defineSignal<[{
  id: string;
  description: string;
  createdAt: string;
}]>('addTask');

export const completeTaskSignal = defineSignal<[{ id: string }]>('completeTask');

// Query definitions
export const listTasksQuery = defineQuery<Array<{
  id: string;
  description: string;
  status: string;
  createdAt: string;
  completedAt?: string;
}>>('listTasks');

interface Task {
  id: string;
  description: string;
  createdAt: string;
  completedAt?: string;
  status: 'active' | 'completed';
}

/**
 * Task Workflow.
 * Manages all tasks for a single user.
 * Long-running workflow that uses signals and queries.
 */
export async function taskWorkflow(initialTasks: Task[]): Promise<void> {
  const tasks = new Map<string, Task>();

  // Load initial tasks
  for (const t of initialTasks) {
    tasks.set(t.id, t);
  }

  // Register signal handlers
  setHandler(addTaskSignal, (input) => {
    const task: Task = {
      id: input.id,
      description: input.description,
      createdAt: input.createdAt,
      status: 'active',
    };
    tasks.set(task.id, task);
  });

  setHandler(completeTaskSignal, (input) => {
    const task = tasks.get(input.id);
    if (task) {
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
    }
  });

  // Register query handlers
  setHandler(listTasksQuery, () => {
    return Array.from(tasks.values()).map((t) => {
      const result: {
        id: string;
        description: string;
        status: string;
        createdAt: string;
        completedAt?: string;
      } = {
        id: t.id,
        description: t.description,
        status: t.status,
        createdAt: t.createdAt,
      };
      if (t.completedAt) {
        result.completedAt = t.completedAt;
      }
      return result;
    });
  });

  // Wait indefinitely — tasks workflow is purely signal/query driven
  // No timers needed for V1
  await sleep('1 year');
}
