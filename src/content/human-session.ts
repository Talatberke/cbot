import type { SessionKind } from './mode-guard';
import { mayAssist } from './mode-guard';
export interface SessionAccess { kind: SessionKind; allowAnalysis: boolean; allowPostGameReview: boolean }
export function sessionAccess(kind: SessionKind): SessionAccess {
  return { kind, allowAnalysis: mayAssist(kind), allowPostGameReview: true };
}
