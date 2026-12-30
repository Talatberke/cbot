export type RatingLevel='beginner'|'intermediate'|'advanced'|'master'|'grandmaster'|'elite';
export const ratingLevels:readonly RatingLevel[]=['beginner','intermediate','advanced','master','grandmaster','elite'];
export const ratingDepth:Readonly<Record<RatingLevel,number>>=Object.freeze({
  beginner:8,intermediate:10,advanced:12,master:14,grandmaster:16,elite:18
});
const legacyLevelByDepth:Readonly<Record<number,RatingLevel>>=Object.freeze({
  8:'beginner',12:'advanced',16:'grandmaster',20:'elite'
});
export interface Settings { enabled:boolean; depth:number; ratingLevel:RatingLevel; arrowStyle:'solid'|'thin'; alternatives:boolean; console:boolean; playerColor:'auto'|'white'|'black' }
export const defaults:Readonly<Settings>=Object.freeze({enabled:false,depth:8,ratingLevel:'beginner',arrowStyle:'solid',alternatives:true,console:false,playerColor:'auto'});
export function normalizeSettings(value:unknown):Settings {
  const raw=(value && typeof value==='object'?value:{}) as Partial<Settings>;
  const legacyDepth=typeof raw.depth==='number'?legacyLevelByDepth[raw.depth]:undefined;
  const ratingLevel=ratingLevels.includes(raw.ratingLevel as RatingLevel)?raw.ratingLevel as RatingLevel:legacyDepth ?? defaults.ratingLevel;
  return {enabled:raw.enabled===true,depth:ratingDepth[ratingLevel],ratingLevel,
    arrowStyle:raw.arrowStyle==='thin'?'thin':'solid',alternatives:typeof raw.alternatives==='boolean'?raw.alternatives:true,
    console:raw.console===true,playerColor:raw.playerColor==='white'||raw.playerColor==='black'?raw.playerColor:'auto'};
}
export async function loadSettings():Promise<Settings> {
  const data=await chrome.storage.local.get('settings'); return normalizeSettings(data.settings);
}
