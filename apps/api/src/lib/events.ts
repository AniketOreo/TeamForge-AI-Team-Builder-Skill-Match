/**
 * In-process event bus. Routes emit facts ("invite.declined"); handlers react after the
 * response is sent, so a slow or failing handler never breaks the request that caused it.
 * No new table needed: every handler writes its own idempotency marker (see agent/followup.ts).
 */
export type Events = {
  'invite.declined': { inviteId: string; teamId: string; inviterId: string; inviteeId: string; role: string | null };
  'invite.accepted': { inviteId: string; teamId: string; inviterId: string; inviteeId: string; role: string | null };
};
type Name = keyof Events;
type Handler<K extends Name> = (payload: Events[K]) => Promise<unknown>;

const handlers: { [K in Name]?: Handler<K>[] } = {};
export const eventStats = { emitted: 0, handled: 0, failed: 0, lastError: null as string | null };

export function on<K extends Name>(name: K, handler: Handler<K>) {
  (handlers[name] ??= [] as any).push(handler);
}

/** Fire and forget. Returns a promise only so tests can await the handlers. */
export function emit<K extends Name>(name: K, payload: Events[K]): Promise<void> {
  eventStats.emitted++;
  const list = (handlers[name] ?? []) as Handler<K>[];
  return new Promise((resolve) =>
    setImmediate(async () => {
      for (const h of list) {
        try {
          await h(payload);
          eventStats.handled++;
        } catch (error) {
          eventStats.failed++;
          eventStats.lastError = `${name}: ${error instanceof Error ? error.message : String(error)}`;
          console.warn(`[events] ${eventStats.lastError}`);
        }
      }
      resolve();
    }),
  );
}
