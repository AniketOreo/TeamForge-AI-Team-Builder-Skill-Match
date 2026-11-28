import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(8080),
  WEB_ORIGINS: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // Set ONE of these. GEMINI_API_KEY wins if both are set.
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  LLM_API_KEY: z.string().min(1).optional(),
  LLM_BASE_URL: z.url().optional(),
  PLANNER_MODEL: z.string().default('gpt-4.1-mini'),
  SCORER_MODEL: z.string().default('gpt-4.1-mini'),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EXPO_ACCESS_TOKEN: z.string().optional(),
});

const parsed = schema
  .refine((e) => e.GEMINI_API_KEY || e.LLM_API_KEY, { path: ['GEMINI_API_KEY or LLM_API_KEY'], message: 'required' })
  .safeParse(process.env);
if (!parsed.success) {
  const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Invalid or missing environment variables: ${missing}. Copy .env.example to .env.`);
}

export const env = parsed.data;
export const webOrigins = env.WEB_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
