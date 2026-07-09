import { Worker } from '@temporalio/worker';
import * as activities from './activities/index.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { fileURLToPath } from 'url';

async function run() {
  const worker = await Worker.create({
    workflowsPath: fileURLToPath(new URL('./workflows/index.ts', import.meta.url)),
    activities,
    taskQueue: 'slack-ai-task-queue',
    connectionOptions: {
      address: env.TEMPORAL_ADDRESS,
    },
  });

  logger.info('Starting Temporal Worker...');
  await worker.run();
}

run().catch((err) => {
  logger.error(err, 'Worker failed to start');
  process.exit(1);
});
