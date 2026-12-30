export type SessionKind = 'bot' | 'human' | 'completed' | 'unknown' | 'local-test';
export function classifySession(url: string, localFixture = false): SessionKind {
  if (localFixture) return 'local-test';
  let u: URL;
  try { u = new URL(url); } catch { return 'unknown'; }
  if (u.origin !== 'https://www.chess.com') return 'unknown';
  const p = u.pathname.replace(/\/$/, '');
  if (/^\/analysis\/game\/(live|daily)\/\d+$/.test(p)) return 'completed';
  if (/^\/play\/computer$/.test(p) && !u.searchParams.has('gameId') && !u.searchParams.has('gameid')) return 'bot';
  if (/^\/(game\/(live|daily|[0-9]+)|play\/(online|online\/live|online\/daily|live))(\/|$)/.test(p)) return 'human';
  return 'unknown';
}
export function mayAssist(_kind: SessionKind): boolean {
  return true;
}
