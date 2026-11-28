import { Router } from 'express';
import { z } from 'zod';
import { editsSchema, execute, type ActionRow } from '../actions/executors.js';
import { HttpError } from '../lib/http.js';
import { admin } from '../lib/supabase.js';

export const actionsRouter = Router();

const idParam = z.object({ id: z.uuid() });

async function loadOwn(id: string, userId: string): Promise<ActionRow & { result: any }> {
  const { data } = await admin.from('agent_actions').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!data) throw new HttpError(404, 'Action not found');
  return data;
}

/**
 * POST /actions/:id/approve  { edits?: { message?, role?, name?, body? } }
 * The ONLY place an agent proposal turns into a real effect.
 */
actionsRouter.post('/:id/approve', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const edits = z.object({ edits: editsSchema.optional() }).parse(req.body ?? {}).edits ?? null;
  const userId = res.locals.userId;

  const action = await loadOwn(id, userId);
  if (action.status !== 'pending') throw new HttpError(409, `Already ${action.status}`);

  // An invite needs its team to exist first. Checked BEFORE claiming, so the card stays pending.
  let parentResult: Record<string, unknown> | null = null;
  if (action.depends_on) {
    const parent = await loadOwn(action.depends_on, userId);
    if (parent.status !== 'executed') throw new HttpError(409, 'Approve "Create team" first');
    parentResult = parent.result;
  }

  // Atomic claim: only one request can move it out of 'pending' (double taps do nothing).
  const { data: claimed } = await admin
    .from('agent_actions')
    .update({ status: 'approved', decided_at: new Date().toISOString(), edited_payload: edits })
    .eq('id', id)
    .eq('user_id', userId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();
  if (!claimed) throw new HttpError(409, 'Already handled');

  try {
    const result = await execute(claimed as ActionRow, parentResult);
    const { data: done } = await admin
      .from('agent_actions')
      .update({ status: 'executed', result, executed_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();
    res.json({ success: true, data: done });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed';
    await admin.from('agent_actions').update({ status: 'failed', error: message }).eq('id', id);
    if (error instanceof HttpError || error instanceof z.ZodError) throw error;
    throw new HttpError(502, `Could not complete the action: ${message}`);
  }
});

/** POST /actions/:id/reject */
actionsRouter.post('/:id/reject', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { data } = await admin
    .from('agent_actions')
    .update({ status: 'rejected', decided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', res.locals.userId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();
  if (!data) throw new HttpError(409, 'Already handled or not found');
  res.json({ success: true, data });
});
