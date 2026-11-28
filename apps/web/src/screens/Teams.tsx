import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api, errorText } from '../lib/api';
import { supabase } from '../lib/supabase';
import { Avatar, Button, Notice, ScreenTitle } from '../components/ui';
import { joinLink } from '@teamforge/shared';
import { postToNative } from '@teamforge/shared/web-bridge';
import { haptic, inNative, TEAM_JOINED_EVENT } from '../lib/native';

type Invite = { id: string; role: string | null; message: string | null; team_id: string; inviter: { full_name: string } | null };
type Team = { id: string; name: string | null; join_code: string | null; myRole: string | null; members: { name: string; role: string | null }[] };
type Msg = { id: string; body: string; created_at: string; sender: { full_name: string } | null };

export function Teams({ userId, onInvitesChange }: { userId: string; onInvitesChange: (n: number) => void }) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [showQr, setShowQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const load = useCallback(async () => {
    const [inv, mem, msg] = await Promise.all([
      supabase
        .from('team_invites')
        .select('id, role, message, team_id, inviter:users!team_invites_inviter_id_fkey(full_name)')
        .eq('invitee_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase.from('team_members').select('role, teams(id, name, join_code)').eq('user_id', userId),
      supabase
        .from('messages')
        .select('id, body, created_at, sender:users!messages_sender_id_fkey(full_name)')
        .eq('receiver_id', userId)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);
    const invList = (inv.data ?? []) as unknown as Invite[];
    setInvites(invList);
    onInvitesChange(invList.length);
    setMessages((msg.data ?? []) as unknown as Msg[]);

    const mine = (mem.data ?? []) as unknown as { role: string | null; teams: { id: string; name: string | null; join_code: string | null } | null }[];
    const ids = mine.flatMap((m) => (m.teams ? [m.teams.id] : []));
    const { data: all } = ids.length
      ? await supabase.from('team_members').select('team_id, role, users(full_name)').in('team_id', ids)
      : { data: [] };
    const rows = (all ?? []) as unknown as { team_id: string; role: string | null; users: { full_name: string } | null }[];
    setTeams(
      mine
        .filter((m) => m.teams)
        .map((m) => ({
          ...m.teams!,
          myRole: m.role,
          members: rows.filter((r) => r.team_id === m.teams!.id).map((r) => ({ name: r.users?.full_name ?? 'Someone', role: r.role })),
        })),
    );
  }, [userId, onInvitesChange]);

  useEffect(() => {
    load();
  }, [load]);

  // The native QR scanner joins the team itself, then tells us to refresh.
  useEffect(() => {
    const onJoined = () => load();
    window.addEventListener(TEAM_JOINED_EVENT, onJoined);
    return () => window.removeEventListener(TEAM_JOINED_EVENT, onJoined);
  }, [load]);

  async function run(key: string, fn: () => Promise<unknown>, success: string) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      haptic('success');
      setNotice({ tone: 'mint', text: success });
      await load();
    } catch (e) {
      haptic('error');
      setNotice({ tone: 'coral', text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <ScreenTitle title="Teams" sub="Invites you received, the teams you are on, and a quick way to join one." />
      {notice && (
        <div className="mb-4">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      {invites.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-[22px] font-bold">Invites for you</h2>
          <div className="flex flex-col gap-3">
            {invites.map((i) => (
              <article key={i.id} className="rounded-2xl border-[1.5px] border-marker/40 bg-card p-4">
                <div className="flex gap-3">
                  <Avatar name={i.inviter?.full_name ?? '?'} size={36} />
                  <div className="min-w-0">
                    <p className="font-bold">
                      {i.inviter?.full_name ?? 'Someone'} invited you{i.role ? ` as ${i.role}` : ''}
                    </p>
                    {i.message && <p className="mt-1 text-[15px] leading-snug text-ink-soft">{i.message}</p>}
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button tone="mint" className="flex-1" busy={busy === `a${i.id}`} disabled={!!busy} onClick={() => run(`a${i.id}`, () => api(`/invites/${i.id}/accept`), 'You joined the team.')}>
                    Join team
                  </Button>
                  <Button tone="coral" busy={busy === `d${i.id}`} disabled={!!busy} onClick={() => run(`d${i.id}`, () => api(`/invites/${i.id}/decline`), 'Invite declined.')}>
                    Decline
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="mb-8">
        <h2 className="mb-3 text-[22px] font-bold">Your teams</h2>
        {teams.length === 0 && <Notice tone="ink">You are not on a team yet. Ask the assistant to build one, or join with a code below.</Notice>}
        <div className="flex flex-col gap-3">
          {teams.map((t) => (
            <article key={t.id} className="rounded-2xl border-[1.5px] border-line bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[19px] font-bold">{t.name ?? 'Untitled team'}</h3>
                  {t.myRole && <p className="text-[15px] text-ink-soft">You are {t.myRole}</p>}
                </div>
                {t.join_code && (
                  <Button tone="ghost" onClick={() => setShowQr(showQr === t.id ? null : t.id)} aria-expanded={showQr === t.id}>
                    {showQr === t.id ? 'Hide QR' : 'Show QR'}
                  </Button>
                )}
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {t.members.map((m) => (
                  <li key={m.name} className="flex items-center gap-2 rounded-full bg-paper py-1 pr-3 pl-1">
                    <Avatar name={m.name} size={26} />
                    <span className="text-[15px]">
                      {m.name}
                      {m.role && <span className="text-ink-soft">, {m.role}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {showQr === t.id && t.join_code && (
                <div className="mt-4 flex flex-col items-center gap-2 rounded-xl bg-paper p-4">
                  <div className="rounded-xl bg-white p-3">
                    <QRCodeSVG value={joinLink(t.join_code)} size={176} fgColor="#0f172a" bgColor="#ffffff" />
                  </div>
                  <p className="text-[15px] text-ink-soft">
                    Or type the code <span className="font-display font-bold tracking-wide text-ink">{t.join_code}</span>
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-[22px] font-bold">Join with a code</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const c = code.trim();
            if (c) run('join', () => api('/teams/join', { code: c }), 'You joined the team.').then(() => setCode(''));
          }}
        >
          <label htmlFor="code" className="sr-only">Join code</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code from a teammate's QR" className="min-w-0 flex-1 rounded-full border-[1.5px] border-line bg-card px-4" />
          <Button type="submit" busy={busy === 'join'} disabled={!code.trim()}>
            Join
          </Button>
        </form>
        {inNative && (
          <Button tone="ghost" className="mt-2" onClick={() => postToNative({ type: 'OPEN_QR_SCAN' })}>
            Scan a teammate's QR
          </Button>
        )}
      </section>

      {messages.length > 0 && (
        <section>
          <h2 className="mb-3 text-[22px] font-bold">Messages</h2>
          <ul className="divide-y divide-line rounded-2xl bg-card px-4">
            {messages.map((m) => (
              <li key={m.id} className="flex gap-3 py-3">
                <Avatar name={m.sender?.full_name ?? '?'} size={32} />
                <div className="min-w-0">
                  <p className="font-bold">{m.sender?.full_name ?? 'Someone'}</p>
                  <p className="text-[15px] leading-snug text-ink-soft">{m.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
