import type { Profile, Team } from '@teamforge/shared';

/**
 * Everything the NATIVE screens need from the backend.
 * (Feed, concierge and matching live in the web app and talk to the API themselves.)
 *
 * Two implementations: ./supabase.ts (real) and ./mock.ts (demo data).
 */
export interface MobileApi {
  getMyProfile(): Promise<Profile>;
  /** The team the user is working in right now, or null. */
  getMyTeam(): Promise<Team | null>;
  /** Issues a fresh code valid for 15 minutes. */
  refreshJoinCode(teamId: string): Promise<{ code: string; expiresAt: string }>;
  /** Scanning a QR code. Returns the team id. */
  joinTeam(code: string): Promise<string>;
  savePushToken(token: string): Promise<void>;
}
