import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { HttpError } from '../lib/http.js';
import { sendPush } from '../lib/push.js';
import { admin, check, must } from '../lib/supabase.js';

/** 8 characters the mobile QR scanner accepts (A-Z, 0-9), without look-alikes such as 0/O and 1/I. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const joinCode = () => Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

export type ActionRow = {
  id: string;
  user_id: string;
  type: 'create_team' | 'send_invite' | 'send_message';
  payload: Record<string, unknown>;
  edited_payload: Record<string, unknown> | null;
  depends_on: string | null;
  status: string;
};

// What the user may change on an approval card before approving
export const editsSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    role: z.string().trim().max(60),
    message: z.string().trim().min(1).max(1000),
    body: z.string().trim().min(1).max(2000),
  })
  .partial()
  .strict();

const payloads = {
  create_team: z.object({ name: z.string().min(1).max(80), projectId: z.uuid().nullable().optional() }),
  send_invite: z.object({
    teamId: z.uuid().nullable().optional(),
    inviteeId: z.uuid(),
    inviteeName: z.string().optional(),
    role: z.string().max(60).nullable().optional(),
    message: z.string().min(1).max(1000),
  }),
  send_message: z.object({ receiverId: z.uuid(), body: z.string().min(1).max(2000) }),
};

async function isMember(teamId: string, userId: string) {
  const { data } = await admin.from('team_members').select('user_id').eq('team_id', teamId).eq('user_id', userId).maybeSingle();
  return !!data;
}

/**
 * Hand-written code per action type. The payload came from the LLM, so it is
 * re-validated and re-authorised here; nothing generated is ever executed directly.
 */
export async function execute(action: ActionRow, parentResult: Record<string, unknown> | null) {
  const userId = action.user_id;
  const merged = { ...action.payload, ...(action.edited_payload ?? {}) };

  switch (action.type) {
    case 'create_team': {
      const p = payloads.create_team.parse(merged);
      if (p.projectId) {
        const { data: project } = await admin.from('projects').select('id').eq('id', p.projectId).maybeSingle();
        if (!project) throw new HttpError(404, 'Project no longer exists');
      }
      const team = must(
        await admin
          .from('teams')
          .insert({ name: p.name, project_id: p.projectId ?? null, created_by: userId, join_code: joinCode() })
          .select('id, join_code')
          .single(),
        'create team',
      );
      check(await admin.from('team_members').insert({ team_id: team.id, user_id: userId, role: 'Lead' }), 'add lead');
      return { teamId: team.id, joinCode: team.join_code };
    }

    case 'send_invite': {
      const p = payloads.send_invite.parse(merged);
      const teamId = p.teamId ?? (parentResult?.teamId as string | undefined);
      if (!teamId) throw new HttpError(409, 'Approve "Create team" first');
      if (!(await isMember(teamId, userId))) throw new HttpError(403, 'You are not on that team');
      if (p.inviteeId === userId) throw new HttpError(400, 'You cannot invite yourself');

      const invite = await admin
        .from('team_invites')
        .insert({ team_id: teamId, inviter_id: userId, invitee_id: p.inviteeId, role: p.role ?? null, message: p.message })
        .select('id')
        .single();
      if (invite.error?.code === '23505') throw new HttpError(409, 'This person is already invited to the team');
      const inviteId = must(invite, 'create invite').id;

      check(await admin.from('messages').insert({ sender_id: userId, receiver_id: p.inviteeId, body: p.message }), 'send intro');
      await sendPush(p.inviteeId, 'New team invite', p.message.slice(0, 120), { kind: 'invite', path: '/teams', inviteId, teamId });
      return { inviteId, teamId };
    }

    case 'send_message': {
      const p = payloads.send_message.parse(merged);
      const msg = must(
        await admin.from('messages').insert({ sender_id: userId, receiver_id: p.receiverId, body: p.body }).select('id').single(),
        'send message',
      );
      await sendPush(p.receiverId, 'New message', p.body.slice(0, 120), { kind: 'invite', path: '/teams', messageId: msg.id });
      return { messageId: msg.id };
    }
  }
}
