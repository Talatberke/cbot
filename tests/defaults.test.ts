import { describe,it,expect } from 'vitest';
import { normalizeSettings } from '../src/config/settings';
import { features } from '../src/config/features';
describe('distribution defaults',()=>{
  it('does not expose a settings override for feature flags',()=>{
    const settings=normalizeSettings({enabled:true,humanMoveAssist:true,researchMode:true});
    expect(settings).not.toHaveProperty('humanMoveAssist');
    expect(settings).not.toHaveProperty('researchMode');
    expect(features.humanMoveAssist).toBe(true);
    expect(features.researchMode).toBe(true);
  });
});
