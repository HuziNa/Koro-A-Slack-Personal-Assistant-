import { logger } from '../lib/logger.js';

export async function greet(name: string): Promise<string> {
  logger.info({ name }, 'Greeting user inside activity');
  return `Hello, ${name}! Welcome to Temporal.`;
}
