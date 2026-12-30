import type { AnalysisOptions, AnalysisResult } from '../engine/worker';
import type { AnalysisService } from '../analysis/session-controller';
export class ExtensionEngine implements AnalysisService {
  private id=0;
  cancel() {
    const id=++this.id;
    void chrome.runtime.sendMessage({target:'background',action:'cancel',id}).catch(()=>{});
  }
  async analyze(fen:string, options:AnalysisOptions):Promise<AnalysisResult> {
    const id=++this.id;
    const response=await chrome.runtime.sendMessage({target:'background',action:'analyze',id,fen,depth:options.depth,multipv:options.multipv});
    if(!response?.ok) throw new Error(response?.error ?? 'Motor kullanılamıyor');
    return response.result as AnalysisResult;
  }
}
