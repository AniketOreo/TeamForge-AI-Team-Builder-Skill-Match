import { DEEP_LINK_SCHEME } from '@teamforge/shared';

/**
 * Accepts what a QR code / link may contain and returns the join code:
 *   teamforge://join?code=ABCD1234   (our QR)
 *   https://<web>/join?code=ABCD1234 (shared link)
 *   ABCD1234                         (typed code)
 */
export function parseJoinCode(raw: string): string | null {
  const s = raw.trim();
  const m = s.match(/[?&]code=([A-Za-z0-9-]+)/);
  if (m && (s.startsWith(`${DEEP_LINK_SCHEME}://`) || /^https?:\/\//.test(s))) return m[1].toUpperCase();
  if (/^[A-Za-z0-9]{6,12}$/.test(s)) return s.toUpperCase();
  return null;
}
