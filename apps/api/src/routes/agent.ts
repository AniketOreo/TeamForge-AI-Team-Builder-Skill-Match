import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { runConcierge } from '../agent/run.js';

export const agentRouter = Router();

// LLM calls cost money: 5 concierge runs per user per minute
const limiter = rateLimit({
  windowMs: 60_000,
  limit: 5,
  keyGenerator: (_req, res) => res.locals.userId,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests, try again in a minute' },
});

const bodySchema = z.object({
  message: z.string().trim().min(3, 'Tell the concierge what team you need').max(1000),
  projectId: z.uuid().optional(),
  teamId: z.uuid().optional(), // add people to a team you already have
});

/** POST /agent  { message, projectId?, teamId? } → team + pending approval cards */
agentRouter.post('/', limiter, async (req, res) => {
  const body = bodySchema.parse(req.body);
  const data = await runConcierge({ userId: res.locals.userId, db: res.locals.db, ...body });
  res.json({ success: true, data });
});
