import { Router } from 'express';
import { z } from 'zod';
import { emit } from '../lib/events.js';
import { HttpError } from '../lib/http.js';
import { sendPush } from '../lib/push.js';
import { admin, check } from '../lib/supabase.js';

export const teamsRouter = Router();

const idParam = z.object({ id: z.uuid() });

async function answerInvite(inviteId: string, userId: string, status: 'accepted' | 'declined') {
  const { data: invite } = await admin
    .from('team_invites')
    .update({ status })
    .eq('id', inviteId)
    .eq('invitee_id', userId)
    .eq('status', 'pending')
    .select('team_id, inviter_id, role')
    .maybeSingle();
  if (!invite) throw new HttpError(409, 'Invite not found or already answered');
  return invite;
}

/** POST /invites/:id/accept — the invitee joins the team */
teamsRouter.post('/invites/:id/accept', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const userId = res.locals.userId;
  const invite = await answerInvite(id, userId, 'accepted');
  check(
    await admin.from('team_members').upsert({ team_id: invite.team_id, user_id: userId, role: invite.role }, { ignoreDuplicates: true }),
    'join team',
  );
  await sendPush(invite.inviter_id, 'Invite accepted', 'Someone joined your team', { kind: 'invite_accepted', screen: 'team', teamId: invite.team_id });
  res.json({ success: true, data: { teamId: invite.team_id } });
});

/** POST /invites/:id/decline */
teamsRouter.post('/invites/:id/decline', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const invite = await answerInvite(id, res.locals.userId, 'declined');
  // The follow-up agent proposes a replacement in the background (pending card, never auto-sent)
  void emit('invite.declined', { inviteId: id, teamId: invite.team_id, inviterId: invite.inviter_id, inviteeId: res.locals.userId, role: invite.role });
  res.json({ success: true, data: null });
});

/**
 * POST /teams/join { code } — typing or scanning a team's code.
 * Uses the same join_team() RPC as the mobile QR scanner (case-insensitive, honours expiry).
 */
teamsRouter.post('/teams/join', async (req, res) => {
  const { code } = z.object({ code: z.string().trim().min(6).max(32) }).parse(req.body);
  const { data: teamId, error } = await res.locals.db.rpc('join_team', { p_code: code });
  if (error) throw new HttpError(404, /expired/.test(error.message) ? 'That code has expired. Ask for a new one.' : 'That code does not match any team');
  const { data: team } = await admin.from('teams').select('id, name, created_by').eq('id', teamId).single();
  if (team?.created_by && team.created_by !== res.locals.userId) {
    await sendPush(team.created_by, 'New teammate', `Someone joined ${team.name ?? 'your team'} with the QR code`, { kind: 'team_joined', screen: 'team', teamId });
  }
  res.json({ success: true, data: { id: teamId, name: team?.name ?? null } });
});
