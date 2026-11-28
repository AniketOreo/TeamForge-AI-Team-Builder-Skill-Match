import { generateText, Output } from 'ai';
import { z } from 'zod';
import { plannerModel } from '../lib/ai.js';
import { admin, must } from '../lib/supabase.js';
import type { TeamPick, TeamPlan } from './types.js';

const draftSchema = z.object({ messages: z.array(z.object({ userId: z.string(), message: z.string() })) });

/** One LLM call drafts every intro; a template takes over if it fails. */
async function draftIntros(requesterName: string, plan: TeamPlan, picks: TeamPick[]): Promise<Map<string, string>> {
  const chosen = picks.filter((p) => p.pick);
  const fallback = new Map(
    chosen.map((p) => [
      p.pick!.user_id,
      `Hi ${p.pick!.full_name.split(' ')[0]}! I'm putting together "${plan.teamName}" and you'd be a great ${p.slot.role} ` +
        `(${p.pick!.why}). Want to join? – ${requesterName}`,
    ]),
  );
  if (chosen.length === 0) return fallback;

  try {
    const { output } = await generateText({
      model: plannerModel,
      maxRetries: 1,
      instructions:
        'Write a short, friendly first message (max 60 words) from the requester to each candidate, ' +
        'inviting them to join the team in the given role. Mention only the facts given. No emoji spam.',
      prompt: JSON.stringify({
        requester: requesterName,
        team: plan.teamName,
        domain: plan.domain,
        candidates: chosen.map((p) => ({ userId: p.pick!.user_id, name: p.pick!.full_name, role: p.slot.role, why: p.pick!.why })),
      }),
      output: Output.object({ schema: draftSchema }),
    });
    for (const m of output.messages) {
      if (fallback.has(m.userId) && m.message.trim()) fallback.set(m.userId, m.message.trim().slice(0, 600));
    }
  } catch (error) {
    console.warn('[proposer] drafting failed, using template', error);
  }
  return fallback;
}

/**
 * Turns the team into PROPOSED actions (status 'pending'). Nothing is sent here.
 * Only POST /actions/:id/approve executes them.
 */
export async function propose(args: {
  userId: string;
  runId: string;
  plan: TeamPlan;
  picks: TeamPick[];
  projectId: string | null;
  teamId: string | null; // set when adding to an existing team
}) {
  const { data: me } = await admin.from('users').select('full_name').eq('id', args.userId).single();
  const intros = await draftIntros(me?.full_name ?? 'A teammate', args.plan, args.picks);

  let parentId: string | null = null;
  const actions: any[] = [];

  if (!args.teamId) {
    const createTeam = must(
      await admin
        .from('agent_actions')
        .insert({
          user_id: args.userId,
          run_id: args.runId,
          type: 'create_team',
          payload: { name: args.plan.teamName, projectId: args.projectId },
          reason: `Team for your request: ${args.plan.slots.map((s) => s.role).join(', ')}`,
        })
        .select()
        .single(),
      'propose create_team',
    );
    parentId = createTeam.id;
    actions.push(createTeam);
  }

  const invites = args.picks
    .filter((p) => p.pick)
    .map((p) => ({
      user_id: args.userId,
      run_id: args.runId,
      type: 'send_invite',
      depends_on: parentId,
      payload: {
        teamId: args.teamId,
        inviteeId: p.pick!.user_id,
        inviteeName: p.pick!.full_name,
        role: p.slot.role,
        message: intros.get(p.pick!.user_id)!,
      },
      reason: p.pick!.why,
    }));

  if (invites.length > 0) {
    actions.push(...must(await admin.from('agent_actions').insert(invites).select(), 'propose invites'));
  }
  return actions;
}
