import { getTemporalClient } from './client.js';
import {
  createSlackApp,
  registerMessageHandler,
  registerCommandHandlers,
  registerActionHandlers,
} from './slack/index.js';
import { logger } from './lib/logger.js';

async function main() {
  // 1. Initialize Temporal client
  logger.info('Connecting to Temporal server...');
  const temporalClient = await getTemporalClient();
  logger.info('Temporal client connected');

  // 2. Create Slack Bolt App (Socket Mode)
  const app = createSlackApp();

  // 3. Register Slack event handlers — thin layer that starts Temporal workflows
  registerMessageHandler(app, temporalClient);

  // 4. Register slash command handlers — thin layer that signals/start workflows
  registerCommandHandlers(app, temporalClient);

  // 5. Register action handlers — thin layer for interactive button clicks
  registerActionHandlers(app, temporalClient);

  // 6. Start Bolt App (Socket Mode — opens WebSocket to Slack)
  await app.start();
  logger.info('⚡️ Bolt app is running in Socket Mode');
}

main().catch((err) => {
  logger.error(err, 'Failed to start server');
  process.exit(1);
});
