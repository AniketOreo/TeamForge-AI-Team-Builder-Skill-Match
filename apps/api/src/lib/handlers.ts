import { onInviteDeclined } from '../agent/followup.js';
import { on } from './events.js';

/** Wire event → handler once at startup (imported by app.ts). */
on('invite.declined', onInviteDeclined);
