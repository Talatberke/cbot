import { features } from '../src/config/features';
import { describe, it, expect } from 'vitest';
describe('feature defaults', () => {
  it('enables assistance for every opponent type', () => {
    expect(features).toEqual({botMoveAssist:true,humanMoveAssist:true,postGameAnalysis:true,researchMode:true});
    expect(Object.isFrozen(features)).toBe(true);
  });
});

