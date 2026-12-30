import { describe, it, expect } from 'vitest';
import { classifySession, mayAssist } from '../src/content/mode-guard';
import { sessionAccess } from '../src/content/human-session';
describe('session guard', () => {
  it.each([
    ['https://www.chess.com/play/computer','bot'],
    ['https://www.chess.com/game/live/123','human'],
    ['https://www.chess.com/game/daily/123','human'],
    ['https://www.chess.com/play/online','human'],
    ['https://www.chess.com/play/online/daily','human'],
    ['https://www.chess.com/game/123456789','human'],
    ['https://www.chess.com/play/live','human'],
    ['https://www.chess.com/analysis/game/live/123','completed'],
    ['https://www.chess.com/play/computer?gameId=123','unknown'],
    ['https://evil.example/play/computer','unknown'],
    ['https://www.chess.com/play','unknown'],
  ])('%s', (url, expected) => expect(classifySession(url)).toBe(expected));
  it('allows assistance in every session', () => {
    for (const k of ['bot','human','completed','unknown','local-test'] as const) expect(mayAssist(k)).toBe(true);
    expect(sessionAccess('human').allowAnalysis).toBe(true);
    expect(sessionAccess('human').allowPostGameReview).toBe(true);
    expect(sessionAccess('completed').allowAnalysis).toBe(true);
    expect(sessionAccess('completed').allowPostGameReview).toBe(true);
    expect(sessionAccess('unknown').allowAnalysis).toBe(true);
    expect(sessionAccess('unknown').allowPostGameReview).toBe(true);
    expect(sessionAccess('bot').allowPostGameReview).toBe(true);
  });
});
