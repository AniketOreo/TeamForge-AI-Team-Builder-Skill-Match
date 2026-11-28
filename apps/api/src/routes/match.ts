import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../lib/http.js';
import { ruleScore, searchCandidates, whyLine } from '../lib/matching.js';

export const matchRouter = Router();

const bodySchema = z.object({
  projectId: z.uuid(),
  days: z.array(z.number().int().min(0).max(6)).optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

/**
 * POST /match { projectId, days?, limit? } → students ranked for a project.
 * No LLM at all: fast, free, explainable, and the demo still works if the LLM is down.
 */
matchRouter.post('/', async (req, res) => {
  const { projectId, days, limit } = bodySchema.parse(req.body);
  const db = res.locals.db;

  const { data: project } = await db
    .from('projects')
    .select('id, owner_id, domain, required_skills, embedding')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) throw new HttpError(404, 'Project not found');

  const ctx = { domain: project.domain, days: days ?? null };
  const found = await searchCandidates(db, {
    embedding: project.embedding,
    skillIds: project.required_skills ?? [],
    days: ctx.days,
    exclude: [res.locals.userId, project.owner_id],
    want: limit,
  });

  const ranked = found
    .map((c) => ({
      userId: c.user_id,
      name: c.full_name,
      avatarUrl: c.avatar_url,
      score: ruleScore(c, ctx),
      why: whyLine(c, ctx),
      foundBy: c.pass,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  res.json({ success: true, data: ranked });
});
