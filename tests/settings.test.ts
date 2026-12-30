import { describe,it,expect } from 'vitest';
import { defaults,normalizeSettings,ratingDepth } from '../src/config/settings';
describe('settings',()=>{
  it('starts disabled and rejects invalid values',()=>{
    expect(defaults.enabled).toBe(false);
    expect(normalizeSettings({depth:999,arrowStyle:'bad' as 'thin'})).toEqual(defaults);
    expect(normalizeSettings({enabled:true,depth:16,arrowStyle:'thin'})).toMatchObject({enabled:true,depth:16,arrowStyle:'thin'});
  });
  it('uses automatic color detection unless a valid manual color is selected',()=>{
    expect(normalizeSettings({playerColor:'invalid'}).playerColor).toBe('auto');
    expect(normalizeSettings({playerColor:'white'}).playerColor).toBe('white');
    expect(normalizeSettings({playerColor:'black'}).playerColor).toBe('black');
  });
  it('maps each rating band to its configured analysis depth and migrates legacy depth settings',()=>{
    expect(ratingDepth).toEqual({beginner:8,intermediate:10,advanced:12,master:14,grandmaster:16,elite:18});
    expect(normalizeSettings({ratingLevel:'master'})).toMatchObject({ratingLevel:'master',depth:14});
    expect(normalizeSettings({ratingLevel:'invalid',depth:16})).toMatchObject({ratingLevel:'grandmaster',depth:16});
    expect(normalizeSettings({depth:20})).toMatchObject({ratingLevel:'elite',depth:18});
  });
});
