import { Router } from 'express';
import { z } from 'zod';
import { updateProjectEmbedding, updateUserEmbedding } from '../lib/embeddings.js';
import { HttpError } from '../lib/http.js';

export const profileRouter = Router();

/** POST /profile/embed — call after the user saves skills, availability or bio */
profileRouter.post('/profile/embed', async (_req, res) => {
  await updateUserEmbedding(res.locals.userId);
  res.json({ success: true, data: null });
});

/** POST /projects/:id/embed — call after a project is created or edited (owner only) */
profileRouter.post('/projects/:id/embed', async (req, res) => {
  const { id } = z.object({ id: z.uuid() }).parse(req.params);
  const { data: project } = await res.locals.db.from('projects').select('owner_id').eq('id', id).maybeSingle();
  if (!project) throw new HttpError(404, 'Project not found');
  if (project.owner_id !== res.locals.userId) throw new HttpError(403, 'Only the owner can do this');
  await updateProjectEmbedding(id);
  res.json({ success: true, data: null });
});
