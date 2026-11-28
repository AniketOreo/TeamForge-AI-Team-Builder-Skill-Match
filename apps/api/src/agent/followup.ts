import { z } from 'zod';
import { generateStructured } from '../lib/ai.js';
import type { Events } from '../lib/events.js';
import { sendPush } from '../lib/push.js';
import { admin, must } from '../lib/supabase.js';

import { MAX_FOLLOWUPS_PER_ROLE, pickReplacement, type StoredRun } from './replacement.js';

const draftSchema = z.object({ message: z.string().min(1).max(600) });

/**
 * Follow-up agent: an invite was declined → propose ONE pending send_invite for the next
 * best person in that role. It never sends anything itself; the requester approves the card.
 * Idempotent per declined invite; at most MAX_FOLLOWUPS_PER_ROLE per team and role.
 */
export async function onInviteDeclined(e: Events['invite.declined']) {
  const { data: original } = await admin
    .from('agent_actions')
    .select('run_id')
    .eq('type', 'send_invite')
    .eq('result->>inviteId', e.inviteId)
    .maybeSingle();
  if (!original?.run_id) return { skipped: 'invite was not made by the concierge' };

  const { data: done } = await admin
    .from('agent_runs')
    .select('id')
    .eq('user_id', e.inviterId)
    .eq('result->>sourceInviteId', e.inviteId)
    .limit(1);
  if (done?.length) return { skipped: 'follow-up already proposed' };

  const { count } = await admin
    .from('agent_runs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', e.inviterId)
    .eq('result->>kind', 'follow_up')
    .eq('result->>teamId', e.teamId)
    .eq('result->>role', e.role ?? '');
  if ((count ?? 0) >= MAX_FOLLOWUPS_PER_ROLE) return { skipped: 'follow-up limit reached for this role' };

  const { data: run } = await admin.from('agent_runs').select('result').eq('id', original.run_id).maybeSingle();
  const [members, invited] = await Promise.all([
    admin.from('team_members').select('user_id').eq('team_id', e.teamId),
    admin.from('team_invites').select('invitee_id').eq('team_id', e.teamId),
  ]);
  const exclude = new Set<string>([
    e.inviterId,
    e.inviteeId,
    ...(members.data ?? []).map((m: any) => m.user_id),
    ...(invited.data ?? []).map((i: any) => i.invitee_id),
  ]);
  const next = pickReplacement((run?.result ?? {}) as StoredRun, e.role, exclude);
  if (!next) return { skipped: 'no other candidate for this role' };

  const role = e.role ?? 'teammate';
  const drafted = await generateStructured({
    label: 'followup.draft',
    tier: 'fast',
    schema: draftSchema,
    instructions: 'Write a short, friendly team invite (2 sentences). Use only the facts given. Do not invent details.',
    prompt: `Invitee: ${next.name}\nRole: ${role}\nWhy they fit: ${next.why ?? 'good match for the role'}`,
  });
  const message = drafted?.output.message ?? `Hi ${next.name.split(' ')[0]}, we're looking for a ${role} and your profile is a great fit. Want to join our team?`;

  const followRun = must(
    await admin
      .from('agent_runs')
      .insert({
        user_id: e.inviterId,
        query: `Follow-up: the ${role} invite was declined`,
        status: 'done',
        result: { kind: 'follow_up', sourceInviteId: e.inviteId, sourceRunId: original.run_id, teamId: e.teamId, role: e.role ?? '', replacement: next, draftSource: drafted?.provider ?? 'template' },
      })
      .select('id')
      .single(),
    'start follow-up run',
  );
  const action = must(
    await admin
      .from('agent_actions')
      .insert({
        user_id: e.inviterId,
        run_id: followRun.id,
        type: 'send_invite',
        status: 'pending',
        reason: `Your ${role} invite was declined. ${next.name} is the next best fit.`,
        payload: { teamId: e.teamId, inviteeId: next.userId, inviteeName: next.name, role: e.role, message },
      })
      .select('id')
      .single(),
    'propose follow-up invite',
  );
  await sendPush(e.inviterId, 'Invite declined', `Suggested ${next.name} instead. Approve to invite.`, { kind: 'follow_up', path: '/concierge', actionId: action.id });
  return { runId: followRun.id, actionId: action.id };
}
