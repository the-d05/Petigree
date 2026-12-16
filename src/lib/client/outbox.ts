import {syncHeaders,type Delta} from '../domain/sync';
import {applyDelta,eventFingerprint} from '../domain/feeding';
import {unaffectedDays} from '../domain/attestations';
import type {Action,Ledger,Change} from '../domain/feeding';
export interface Pending {generation?:string;eventId:string;at:string;expected:number;action?:Action;reverse?:string}
function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('petigree-outbox',2);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('requests'))req.result.createObjectStore('requests',{keyPath:'eventId'});if(!req.result.objectStoreNames.contains('snapshot'))req.result.createObjectStore('snapshot');};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function transact<T>(mode:IDBTransactionMode,fn:(store:IDBObjectStore)=>IDBRequest<T>,storeName='requests'):Promise<T>{
 const db=await openDb();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(storeName,mode,{durability:mode==='readwrite'?'strict':'default'}),request=fn(tx.objectStore(storeName));
  tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function pending(){return (await transact('readonly',s=>s.getAll()) as Pending[]).sort((a,b)=>a.expected-b.expected||a.at.localeCompare(b.at));}
export async function enqueue(request:Pending){await transact('readwrite',s=>s.add(request));}
export class SessionExpired extends Error {}
export class SyncConflict extends Error {}
export async function pullLedger(base:Ledger):Promise<Ledger>{
 const res=await fetch('/api/ledger',{headers:syncHeaders(base)});
 if(res.status===401)throw new SessionExpired();
 if(res.status===204)return base;
 if(!res.ok)throw Error('Connection unavailable');
 return decodeLedger(res,base);
}
async function decodeLedger(res:Response,base?:Ledger):Promise<Ledger>{
 const data=await res.json() as Ledger|Delta;
 if(!('from' in data))return data;
 try{
  if(!base)throw Error('Missing local ledger');
  return applyDelta(base,data);
 }
 catch{
  // A damaged or divergent local snapshot must restart from a full response.
  const full=await fetch('/api/ledger');
  if(full.status===401)throw new SessionExpired();
  if(!full.ok)throw Error('Connection unavailable');
  return await full.json() as Ledger;
 }
}
export async function deliver(request:Pending,base?:Ledger):Promise<Ledger>{
 const res=await fetch('/api/ledger',{method:'POST',headers:{'content-type':'application/json',...syncHeaders(base)},body:JSON.stringify(request)});
 if(res.status===401)throw new SessionExpired();
 if(res.status===409||res.status===400)throw new SyncConflict('Pending feeding record requires reconciliation');
 if(!res.ok)throw Error('Server unavailable');
 const ledger=await decodeLedger(res,base);
 if(ledger.generation!==request.generation)throw new SyncConflict('Feeding history was reset');
 const event=ledger.events?.find(e=>e.id===request.eventId);
 if(!event)throw Error('Server acknowledgment missing');
 if(event.fingerprint!==eventFingerprint(request))throw new SyncConflict('Server acknowledgment payload differs');
 await commitQueue(ledger,s=>s.get(request.eventId),(store,current)=>{
  if(!current)return;
  if(!sameReviewed([current as Pending],[request]))throw new SyncConflict('Pending record changed during delivery');
  store.delete(request.eventId);
 });
 return ledger;
}

export interface OfflineSnapshot<P>{profile:P;ledger:Ledger;completeDays:string[];expires:number}
type TrustedCopy=OfflineSnapshot<{zone:string;revision?:number}>;

// Never create or renew device trust as a side effect of a server response.
// A late acknowledgment from another tab cannot roll back a newer snapshot.
export function advanceCopy(copy:TrustedCopy|undefined,ledger:Ledger):TrustedCopy|undefined{
 if(!copy||copy.expires<=Date.now())return;
 if(copy.ledger.revision>=ledger.revision)return copy;
 if(copy.ledger.generation!==ledger.generation)return;
 return {...copy,ledger,completeDays:unaffectedDays(copy.completeDays,copy.ledger,ledger,copy.profile.zone)};
}

// The queue and offline ledger are one commit. In particular, a quota error
// or tab shutdown while saving the ledger must leave the request retryable.
async function commitQueue(ledger:Ledger,read:(store:IDBObjectStore)=>IDBRequest,
 update:(store:IDBObjectStore,rows:unknown)=>void){
 const db=await openDb();
 try{
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction(['requests','snapshot'],'readwrite',{durability:'strict'});
   const requests=tx.objectStore('requests'),snapshot=tx.objectStore('snapshot');
   const rows=read(requests),saved=snapshot.get('feeding');
   let failure:unknown;
   tx.oncomplete=()=>resolve();
   tx.onabort=()=>reject(failure??tx.error??Error('Offline storage update interrupted'));
   // IndexedDB executes reads in order. Issue both writes synchronously
   // inside the last success handler, while its transaction is active.
   saved.onsuccess=()=>{
    try{
     update(requests,rows.result);
     const copy=saved.result as TrustedCopy|undefined;
     const next=advanceCopy(copy,ledger);
     if(next!==copy){
      if(next)snapshot.put(next,'feeding');
      else snapshot.delete('feeding');
     }
    }catch(error){failure=error;tx.abort();}
   };
  });
 }finally{db.close();}
}
// Read and conditionally modify under one transaction, including across tabs.
async function guarded<T>(name:string,read:(store:IDBObjectStore)=>IDBRequest,apply:(store:IDBObjectStore,value:unknown)=>T){
 const db=await openDb();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(name,'readwrite'),store=tx.objectStore(name),request=read(store);
  let result:T;
  request.onsuccess=()=>{try{result=apply(store,request.result);}catch(e){tx.abort();reject(e);}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export function sameQueue(keys:IDBValidKey[],reviewed:Pending[]){
 const expected=new Set(reviewed.map(entry=>entry.eventId));
 return keys.length===expected.size&&keys.every(key=>typeof key==='string'&&expected.has(key));
}
export function readSnapshot<P>(){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  const value=current as OfflineSnapshot<P>|undefined;
  if(value&&value.expires>Date.now())return value;
  if(value)store.delete('feeding');
  return undefined;
 });
}
export function mayRefresh(current:OfflineSnapshot<unknown>|undefined,next:OfflineSnapshot<unknown>,enable:boolean){
 return next.expires>Date.now()&&(enable||!!current&&current.expires===next.expires&&current.ledger.generation===next.ledger.generation&&current.ledger.revision<=next.ledger.revision);
}
// Ledger and profile can advance independently on different tabs. Protect both
// revision counters, and never carry an attestation across a mismatched pair.
type CachedProfile={revision?:number};
export function mergeSnapshot<P extends CachedProfile>(current:OfflineSnapshot<P>|undefined,next:OfflineSnapshot<P>,enable=false){
 if(!current||enable)return mayRefresh(current,next,enable)?next:undefined;
 if(current.expires!==next.expires||current.expires<=Date.now()||current.ledger.generation!==next.ledger.generation)return;
 const olderLedger=next.ledger.revision<current.ledger.revision;
 const profileDelta=(next.profile.revision??0)-(current.profile.revision??0);
 if(olderLedger)return profileDelta>0?{...current,profile:next.profile,completeDays:[]}:undefined;
 if(profileDelta<0)return next.ledger.revision>current.ledger.revision?{...next,profile:current.profile,completeDays:[]}:undefined;
 return next;
}
export function saveSnapshot<P extends CachedProfile>(value:OfflineSnapshot<P>,enable=false){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  const merged=mergeSnapshot(current as OfflineSnapshot<P>|undefined,value,enable);
  if(merged)store.put(merged,'feeding');
 });
}
export async function clearSnapshot(){await transact('readwrite',s=>s.delete('feeding'),'snapshot');}

// Evaluate in capture order. A failed or explicitly discarded entry does not
// prevent independent later entries from being inspected. No storage is changed.
export interface ReviewRow {
 request:Pending;
 status:'retry'|'conflict'|'discard'|'acknowledged';
 reason?:string;
 changes:readonly Change[];
}
export function reviewPending(base:Ledger,entries:Pending[],discarded:readonly string[],preview:(state:Ledger,entry:Pending)=>Ledger){
 let state=base;
 const rows:ReviewRow[]=[],next:Pending[]=[];
 for(const request of entries){
  if(discarded.includes(request.eventId)){
   rows.push({request,status:'discard',changes:[]});continue;
  }
  try{
   if(request.generation!==base.generation)throw new SyncConflict('Feeding history was reset. This entry cannot be replayed.');
   const staged={...request,expected:state.revision};
   const result=preview(state,staged);
   if(result===state){
    rows.push({request,status:'acknowledged',changes:[]});
   }else{
    rows.push({request,status:'retry',changes:result.events.at(-1)!.changes});
    next.push(staged);
   }
   state=result;
  }catch(e){
   rows.push({request,status:'conflict',reason:e instanceof Error?e.message:String(e),changes:[]});
  }
 }
 return {rows,next,unresolved:rows.some(row=>row.status==='conflict')};
}
export function restage(base:Ledger,entries:Pending[],preview:(state:Ledger,entry:Pending)=>Ledger){
 const review=reviewPending(base,entries,[],preview);
 if(review.unresolved)throw new SyncConflict(review.rows.find(row=>row.status==='conflict')!.reason);
 return review.next;
}
// Compare full payloads, not merely keys or revisions, before removing or
// rebasing anything. A second tab may have delivered/added/reviewed an entry.
export function sameReviewed(actual:Pending[],reviewed:Pending[]){
 const byId=new Map(reviewed.map(row=>[row.eventId,JSON.stringify(row)]));
 return actual.length===reviewed.length&&byId.size===reviewed.length&&
  actual.every(row=>byId.get(row.eventId)===JSON.stringify(row));
}
export function replaceReviewed(reviewed:Pending[],base:Ledger,discarded:readonly string[],preview:(state:Ledger,entry:Pending)=>Ledger){
 const review=reviewPending(base,reviewed,discarded,preview);
 if(review.unresolved)throw new SyncConflict('Resolve each remaining conflict before applying the review.');
 return commitQueue(base,s=>s.getAll(),(store,rows)=>{
  if(!sameReviewed(rows as Pending[],reviewed))throw Error('Pending records changed. Review again.');
  for(const row of review.rows){
   if(row.status==='discard'||row.status==='acknowledged')store.delete(row.request.eventId);
  }
  for(const request of review.next)store.put(request);
 });
}
