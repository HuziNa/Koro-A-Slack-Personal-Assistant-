// basically checks if all the env vars are ok
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  TEMPORAL_ADDRESS: z.string().default('localhost:7233'),
  // We'll require other variables as we progress through the milestones
  // SLACK_BOT_TOKEN: z.string().optional(),
  // GEMINI_API_KEY: z.string().optional(),
});

export const env = envSchema.parse(process.env);
