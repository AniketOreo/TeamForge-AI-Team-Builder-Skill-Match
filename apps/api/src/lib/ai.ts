import { createOpenAI } from '@ai-sdk/openai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { EmbeddingModel, LanguageModel } from 'ai';
import { env } from '../env.js';

// The only file that knows which AI provider is used.
// GEMINI_API_KEY set -> Google Gemini (has a free tier), otherwise OpenAI / any OpenAI-compatible API.
export const EMBEDDING_DIM = 1536; // the size of users.embedding / projects.embedding in the database

export const provider = env.GEMINI_API_KEY ? 'gemini' : 'openai';

let planner: LanguageModel;
let scorer: LanguageModel;
let embedder: EmbeddingModel;
/** Extra options passed to every embed call (Gemini must be asked for 1536 dims; its default is 3072). */
export let embedOptions: Record<string, Record<string, any>> | undefined;

if (env.GEMINI_API_KEY) {
  const google = createGoogleGenerativeAI({ apiKey: env.GEMINI_API_KEY });
  planner = google(env.GEMINI_MODEL);
  scorer = google(env.GEMINI_MODEL);
  embedder = google.embeddingModel('gemini-embedding-001');
  embedOptions = { google: { outputDimensionality: EMBEDDING_DIM, taskType: 'SEMANTIC_SIMILARITY' } };
} else {
  const openai = createOpenAI({ apiKey: env.LLM_API_KEY, baseURL: env.LLM_BASE_URL });
  planner = openai(env.PLANNER_MODEL);
  scorer = openai(env.SCORER_MODEL);
  embedder = openai.embeddingModel(env.EMBEDDING_MODEL);
}

export const plannerModel = planner;
export const scorerModel = scorer;
export const embeddingModel = embedder;
