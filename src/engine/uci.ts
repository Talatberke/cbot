export interface EngineLine { depth: number; multipv: number; score: { cp?: number; mate?: number }; pv: string[] }
export function parseInfo(line: string): EngineLine | null {
  if (!line.startsWith('info ') || !/\bscore (cp|mate) -?\d+/.test(line) || !/\bpv /.test(line)) return null;
  const score=line.match(/\bscore (cp|mate) (-?\d+)/)!;
  const depth=Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0);
  const multipv=Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
  const pv=line.split(' pv ')[1].trim().split(/\s+/).filter(s=>/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s));
  if (!pv.length) return null;
  return {depth,multipv,score:score[1]==='cp'?{cp:Number(score[2])}:{mate:Number(score[2])},pv};
}
export function moveFromBestmove(line: string): string | null {
  return line.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)(?:\s|$)/)?.[1] ?? null;
}
