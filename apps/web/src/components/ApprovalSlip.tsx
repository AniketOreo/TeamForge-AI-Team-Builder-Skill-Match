import { useState } from 'react';
import { api, errorText } from '../lib/api';
import type { AgentAction } from '../lib/types';
import { Avatar, Button } from './ui';
import { postToNative } from '@teamforge/shared/web-bridge';
import { haptic, inNative } from '../lib/native';

function title(a: AgentAction) {
  const p = a.payload;
  if (a.type === 'create_team') return `Create the team “${p.name}”`;
  if (a.type === 'send_invite') return `Invite ${p.inviteeName ?? 'a teammate'}${p.role ? ` as ${p.role}` : ''}`;
  return `Message ${p.receiverName ?? 'a teammate'}`;
}

const done: Record<string, string> = {
  executed: 'Done',
  rejected: 'Rejected',
  failed: 'Failed',
  approved: 'Running…',
};

/**
 * One action the AI wants to take. Nothing happens until the user approves it here;
 * the API then re-checks everything and runs it exactly once.
 */
export function ApprovalSlip({ action, blockedBy, isNew, onChange }: { action: AgentAction; blockedBy?: string; isNew?: boolean; onChange: (a: AgentAction) => void }) {
  const editable = action.type === 'create_team' ? 'name' : 'message';
  const original = String(action.payload[editable] ?? '');
  const [text, setText] = useState(original);
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = action.status === 'pending';

  async function decide(kind: 'approve' | 'reject') {
    setBusy(kind);
    setError(null);
    try {
      const edits = kind === 'approve' && text.trim() && text !== original ? { [editable]: text.trim() } : undefined;
      const row = await api<AgentAction>(`/actions/${action.id}/${kind}`, edits ? { edits } : {});
      onChange({ ...action, ...row });
      if (kind === 'approve' && row.status === 'executed') {
        haptic('success');
        if (inNative) postToNative({ type: 'ACTION_APPROVED', actionId: action.id });
      } else if (kind === 'approve') haptic('warning');
    } catch (e) {
      haptic('error');
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className={`slip ${isNew ? 'slip-new' : ''} ${pending ? '' : 'opacity-80'}`}>
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start gap-3">
          {action.type === 'send_invite' && action.payload.inviteeName ? <Avatar name={action.payload.inviteeName} size={36} /> : null}
          <div className="min-w-0 flex-1">
            <h3 className="text-[18px] leading-snug font-bold">{title(action)}</h3>
            {action.reason && (
              <p className="mt-1 text-[15px] leading-relaxed">
                <span className="text-ink-soft">Why: </span>
                <span className="hl">{action.reason}</span>
              </p>
            )}
          </div>
          {!pending && (
            <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${action.status === 'executed' ? 'bg-mint/12 text-mint-text' : 'bg-ink/6 text-ink-soft'}`}>
              {done[action.status] ?? action.status}
            </span>
          )}
        </div>

        {pending && (
          <label className="mt-3 block">
            <span className="text-sm text-ink-soft">{editable === 'name' ? 'Team name' : 'Message they will receive'} (you can edit it)</span>
            {editable === 'name' ? (
              <input value={text} onChange={(e) => setText(e.target.value)} className="mt-1 w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-2" />
            ) : (
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="mt-1 w-full resize-y rounded-lg border-[1.5px] border-line bg-paper px-3 py-2 leading-snug" />
            )}
          </label>
        )}

        {action.status === 'executed' && action.type === 'create_team' && action.result?.joinCode && (
          <p className="mt-2 text-[15px] text-ink-soft">
            Join code <span className="font-display font-bold tracking-wide text-ink">{action.result.joinCode}</span>. Find the QR code under Teams.
          </p>
        )}
        {action.status === 'failed' && action.error && <p className="mt-2 text-[15px] text-coral">{action.error}</p>}
        {error && <p className="mt-2 text-[15px] text-coral" role="alert">{error}</p>}
      </div>

      {pending && (
        <>
          <div className="slip-tear" />
          <div className="flex items-center gap-2 px-4 py-3">
            <Button tone="mint" busy={busy === 'approve'} disabled={!!blockedBy || busy !== null} onClick={() => decide('approve')} className="flex-1">
              Approve
            </Button>
            <Button tone="coral" busy={busy === 'reject'} disabled={busy !== null} onClick={() => decide('reject')}>
              Reject
            </Button>
          </div>
          {blockedBy && <p className="px-4 pb-3 -mt-1 text-sm text-ink-soft">Approve “{blockedBy}” first. This invite needs the team to exist.</p>}
        </>
      )}
    </article>
  );
}
