import { z } from 'zod';
import { generateStructured } from '../lib/ai.js';
import { admin, must } from '../lib/supabase.js';
import type { AiSource, Member, TeamPlan } from './types.js';

const draftSchema = z.object({ messages: z.array(z.object({ userId: z.string(), message: z.string() })) });

/** One LLM call drafts every intro; a template takes over if it fails. */
async function draftIntros(requesterName: string, plan: TeamPlan, members: Member[]): Promise<{ intros: Map<string, string>; source: AiSource }> {
  const intros = new Map(
    members.map((m) => [
      m.userId,
      `Hi ${m.name.split(' ')[0]}! I'm putting together "${plan.teamName}" and you'd be a great ${m.role} ` +
        `(${m.why}). Want to join? – ${requesterName}`,
    ]),
  );
  if (members.length === 0) return { intros, source: 'deterministic' };

  const ai = await generateStructured({
    label: 'draft',
    tier: 'fast',
    schema: draftSchema,
    instructions:
      'Write a short, friendly first message (max 60 words) from the requester to each candidate, ' +
      'inviting them to join the team in the given role. Mention only the facts given. No emoji spam.',
    prompt: JSON.stringify({
      requester: requesterName,
      team: plan.teamName,
      domain: plan.domain,
      candidates: members.map((m) => ({ userId: m.userId, name: m.name, role: m.role, why: m.why })),
    }),
  });
  if (!ai) return { intros, source: 'deterministic' };
  for (const m of ai.output.messages) {
    if (intros.has(m.userId) && m.message.trim()) intros.set(m.userId, m.message.trim().slice(0, 600));
  }
  return { intros, source: ai.provider as AiSource };
}

/**
 * Turns the chosen team option into PROPOSED actions (status 'pending'). Nothing is sent here.
 * Only POST /actions/:id/approve executes them.
 */
export async function propose(args: {
  userId: string;
  runId: string;
  plan: TeamPlan;
  members: Member[];
  projectId: string | null;
  teamId: string | null; // set when adding to an existing team
  parentId?: string | null; // reuse an existing "Create team" card (switching options)
}) {
  const { data: me } = await admin.from('users').select('full_name').eq('id', args.userId).single();
  const { intros, source } = await draftIntros(me?.full_name ?? 'A teammate', args.plan, args.members);

  let parentId: string | null = args.parentId ?? null;
  const actions: any[] = [];

  if (!args.teamId && !parentId) {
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

  const invites = args.members.map((m) => ({
    user_id: args.userId,
    run_id: args.runId,
    type: 'send_invite',
    depends_on: parentId,
    payload: { teamId: args.teamId, inviteeId: m.userId, inviteeName: m.name, role: m.role, message: intros.get(m.userId)! },
    reason: m.why,
  }));

  if (invites.length > 0) {
    actions.push(...must(await admin.from('agent_actions').insert(invites).select(), 'propose invites'));
  }
  return { actions, draftSource: source };
}
