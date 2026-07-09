import { App, LogLevel } from '@slack/bolt';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

/**
 * Creates and configures a Slack Bolt App instance in Socket Mode.
 * Socket Mode uses WebSocket — no HTTP server or public URL needed.
 */
export function createSlackApp(): App {
  const app = new App({
    token: env.SLACK_BOT_TOKEN,
    signingSecret: env.SLACK_SIGNING_SECRET,
    appToken: env.SLACK_APP_TOKEN,
    socketMode: true,
    logLevel: LogLevel.WARN,
  });

  logger.info('Slack Bolt App created (Socket Mode)');
  return app;
}
