import {observationLines,type Observation} from './observation';
import {localDay} from './calendar';
import {foodLabels,type Ledger,type FoodRecord} from './feeding';

type CareItem={observation?:Observation;at:string;kind:string;title:string;supersedes?:string};
function describe(r:FoodRecord|null){
 if(!r)return 'absent';
 const consumed=r.consumed===null?'unknown':r.consumed+' '+r.confidence;
 return 'offered '+r.offered+', consumed '+consumed+
  (r.discarded?', discarded '+r.discarded:'')+(r.unresolved?', unresolved '+r.unresolved:'')+
  (r.finalizedAt?', finalized':'');
}

export function diary(ledger:Ledger,care:readonly CareItem[],zone:string,day:string){
 const revisions=new Map(ledger.events.map(e=>[e.id,e.revision]));
 const entries=ledger.events.filter(e=>localDay(e.at,zone)===day).map(e=>({
  at:e.at,revision:e.revision,
  title:'Feeding #'+e.revision+(e.reverses?' · reversal of #'+revisions.get(e.reverses):''),
  details:e.changes.map(({before,after})=>{
   const record=(after??before)!;
   return foodLabels[record.food.category]+' · '+record.meal+' · '+describe(before)+' → '+describe(after);
  })
 }));
 for(const item of care)if(localDay(item.at,zone)===day)entries.push({at:item.at,revision:0,title:item.kind+(item.supersedes?' · corrected':''),details:[item.title,...observationLines(item.observation)]});
 return entries
  .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.revision-b.revision);
}
