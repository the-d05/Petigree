import {markCareChanged} from './care-version';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {database} from './db';
import type {Ledger} from '#lib/domain/feeding';
import {careAudit} from './care';
import {attachmentArchive,attachmentDeletionAudit} from './attachments';

const key=randomBytes(32);
export type Removal={deletedAt:string;ids:string[];attachments:number};
export const removals=()=>database().setting<Removal[]>('care-removals',[]);
export const policy=()=>{const saved=database().setting<{days:number|null;revision?:number}>('care-policy',{days:null});return {days:saved.days,revision:saved.revision??0};};
export function savePolicy(days:number|null,expected:number){const db=database();return db.transaction(()=>{const prior=policy();if(prior.revision!==expected)return null;const next={days,revision:prior.revision+1};db.setSetting('care-policy',next);return next;});}

function selection(id:string|undefined,stamp:number,session:string){
 const {days,revision}=policy();
 const cutoff=!id&&days!==null?new Date(stamp-days*86400000).toISOString():null;
 const care=careAudit(),files=attachmentArchive();
 const byId=new Map(care.map(r=>[r.id,r]));
 const superseded=new Set(care.map(r=>r.supersedes));
 const active=care.filter(r=>!superseded.has(r.id));
 const ids=new Set<string>();
 const entries:{title:string;kind:string;at:string;reminder:boolean}[]=[];
 for(const r of active){
  if(id?r.id!==id:!cutoff||r.dueAt!==null)continue;
  const chain=[r];
  while(chain.at(-1)!.supersedes){
   const parent=byId.get(chain.at(-1)!.supersedes!);
   if(!parent||chain.length>=care.length)throw Error('Invalid correction history');
   chain.push(parent);
  }
  if(cutoff&&!chain.every(item=>Date.parse(item.at)<Date.parse(cutoff)))continue;
  entries.push({title:r.title,kind:r.kind,at:r.at,reminder:r.dueAt!==null});
  for(const item of chain)ids.add(item.id);
 }
 const linked=files.filter(f=>ids.has(f.careId));
 // Bind confirmation to the exact preview and authenticated session. Restarts invalidate it.
 const tag=createHmac('sha256',key).update(JSON.stringify([
  stamp,session,id,days,revision,care,files.map(({data,...metadata})=>metadata)
 ])).digest('hex');
 return {care,files,ids,linked,preview:{token:stamp+'.'+tag,cutoff,records:ids.size,attachments:linked.length,entries,documents:linked.map(f=>f.name)}};
}

export function preview(id:string|undefined,session:string){
 return selection(id,Date.now(),session).preview;
}

export function removeCare(id:string|undefined,token:string,session:string){
 if(!/^\d{13}\.[a-f0-9]{64}$/.test(token))return false;
 const stamp=Number(token.split('.')[0]),now=Date.now();
 if(stamp>now||now-stamp>300000)return false;
 const db=database();
 return db.transaction(()=>{
  const {ids,care,files,linked,preview}=selection(id,stamp,session);
  if(!ids.size||!timingSafeEqual(Buffer.from(token),Buffer.from(preview.token)))return false;
  const deletedAt=new Date(now).toISOString();
  markCareChanged();
  db.setSetting('care',care.filter(r=>!ids.has(r.id)));
  db.setSetting('attachments',files.filter(f=>!ids.has(f.careId)));
  db.setSetting('attachment-deletions',[...attachmentDeletionAudit(),
   ...linked.map(f=>({id:f.id,deletedAt,reason:'Care record removal'}))]);
  db.setSetting('care-removals',[...removals(),{ids:[...ids],deletedAt,attachments:linked.length}]);
  return true;
 });
}

export const feedingRemovals=()=>database().setting<{deletedAt:string;records:number;events:number;plans:number;markedDays:number}[]>('feeding-removals',[]);
function feedingSelection(state:Ledger,stamp:number,session:string){
 const plans=database().setting<{id:string}[]>('plan-snapshots',[]);
 const marks=database().setting<Record<string,unknown>>('complete-days',{});
 const counts={records:Object.keys(state.records).length,events:state.events.length,plans:plans.length,markedDays:Object.keys(marks).length};
 const tag=createHmac('sha256',key).update(JSON.stringify(['feeding-reset',stamp,session,state.generation??null,state.revision,plans.map(p=>p.id),marks])).digest('hex');
 return {...counts,token:stamp+'.'+tag};
}
export function previewFeeding(session:string){return feedingSelection(database().read(),Date.now(),session);}
export function removeFeeding(token:string,session:string){
 if(!/^\d{13}\.[a-f0-9]{64}$/.test(token))return false;
 const stamp=Number(token.split('.')[0]),now=Date.now();
 if(stamp>now||now-stamp>300000)return false;
 return database().eraseFeedingHistory(state=>{
  const current=feedingSelection(state,stamp,session);
  return (current.records+current.events+current.plans+current.markedDays)>0&&timingSafeEqual(Buffer.from(token),Buffer.from(current.token));
 });
}
