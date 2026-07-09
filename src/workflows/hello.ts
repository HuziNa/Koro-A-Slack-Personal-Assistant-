import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities/index.js';

// Setup Activity proxies with standard timeouts
const { greet } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

/**
 * A simple Hello World workflow.
 */
export async function helloWorldWorkflow(name: string): Promise<string> {
  const greeting = await greet(name);
  return greeting;
}
