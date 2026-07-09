import { getTemporalClient } from './client.js';
import { helloWorldWorkflow } from './workflows/index.js';
import { logger } from './lib/logger.js';

async function runTest() {
  logger.info('Initializing Temporal client...');
  const client = await getTemporalClient();

  logger.info('Starting Hello World Workflow...');
  const handle = await client.workflow.start(helloWorldWorkflow, {
    args: ['Slack User'],
    taskQueue: 'slack-ai-task-queue',
    workflowId: 'hello-world-test-1',
  });

  logger.info(`Workflow started with ID: ${handle.workflowId}`);
  logger.info('Waiting for workflow to complete...');

  const result = await handle.result();
  logger.info(`Workflow result: ${result}`);
}

runTest().catch((err) => {
  logger.error(err, 'Failed to run test');
  process.exit(1);
});
