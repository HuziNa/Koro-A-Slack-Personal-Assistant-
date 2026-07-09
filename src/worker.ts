
import { Worker, NativeConnection } from '@temporalio/worker';
import * as activities from './activities/index.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { fileURLToPath } from 'url';

async function run() {
  const connection = await NativeConnection.connect({
    address: env.TEMPORAL_ADDRESS,
  });

  const worker = await Worker.create({
    connection,
    workflowsPath: fileURLToPath(new URL('./workflows/index.ts', import.meta.url)),
    activities,
    taskQueue: 'slack-ai-task-queue',
  });

  logger.info('Starting Temporal Worker...');
  await worker.run();
}

run().catch((err) => {
  logger.error(err, 'Worker failed to start');
  process.exit(1);
});
