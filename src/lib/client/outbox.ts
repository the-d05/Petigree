import {accessDenied,apiFetch} from './api-fetch';
import {validTrust} from '../domain/session-policy';
import {cursorFor,includesCursor,syncHeaders,type Delta} from '../domain/sync';
import {feedingSequence,applyDelta,eventFingerprint} from '../domain/feeding';
import {unaffectedDays} from '../domain/attestations';
import type {Ledger,Change} from '../domain/feeding';
import {anchored,checkQueueHistory,requireReplayHistory,wireRequest,HistoryDiverged,SyncConflict,type Pending} from './queue-history';
export {HistoryDiverged,SyncConflict,type Pending};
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
export async function enqueue(request:Pending,confirmed:Ledger){
 await transact('readwrite',s=>s.add(anchored(request,confirmed)));
}
export class SessionExpired extends Error {}
export function checkHistory(base:Ledger,next:Ledger){
 const anchor=cursorFor(base);
 const reset=next.generation!==base.generation;
 if(next.revision<base.revision||(reset
  ? !next.generation||next.revision-next.events.length<=base.revision
  : anchor&&!includesCursor(next,anchor)))
  throw new HistoryDiverged('Server history differs from this device. Review recovery before recording.');
 return next;
}
export async function pullLedger(base:Ledger):Promise<Ledger>{
 const res=await apiFetch('/api/ledger',{headers:syncHeaders(base)});
 if(accessDenied(res))throw new SessionExpired();
 if(res.status===204)return base;
 if(!res.ok)throw Error('Connection unavailable');
 return decodeLedger(res,base);
}
async function decodeLedger(res:Response,base?:Ledger):Promise<Ledger>{
 const data=await res.json() as Ledger|Delta;
 if(!('from' in data))return base?checkHistory(base,data):data;
 try{
  if(!base)throw Error('Missing local ledger');
  return applyDelta(base,data);
 }
 catch{
  // A damaged or divergent local snapshot must restart from a full response.
  const full=await apiFetch('/api/ledger');
  if(accessDenied(full))throw new SessionExpired();
  if(!full.ok)throw Error('Connection unavailable');
  const ledger=await full.json() as Ledger;
  return base?checkHistory(base,ledger):ledger;
 }
}
export function deliver(request:Pending,base?:Ledger){
 return deliverBatch([request],base);
}
export async function deliverBatch(batch:Pending[],base?:Ledger,successors:Pending[]=[]):Promise<Ledger>{
 if(base)requireReplayHistory(base,[...batch,...successors]);
 else if(batch.some(r=>r.anchor!==undefined))throw new HistoryDiverged('Confirmed history required for replay.');
 const body=batch.map(wireRequest);
 const res=await apiFetch('/api/ledger',{method:'POST',headers:{'content-type':'application/json',...syncHeaders(base)},body:JSON.stringify(body.length===1?body[0]:body)});
 if(accessDenied(res))throw new SessionExpired();
 if(res.status===409||res.status===400)throw new SyncConflict('Pending feeding record requires reconciliation');
 if(!res.ok)throw Error('Server unavailable');
 const ledger=await decodeLedger(res,base);
 const ids=new Set(batch.map(r=>r.eventId));
 const received=new Map(ledger.events.filter(e=>ids.has(e.id)).map(e=>[e.id,e.fingerprint]));
 for(const request of batch){
  if(ledger.generation!==request.generation)throw new SyncConflict('Feeding history was reset');
  if(!received.has(request.eventId))throw Error('Server acknowledgment missing');
  if(received.get(request.eventId)!==eventFingerprint(request))throw new SyncConflict('Server acknowledgment payload differs');
 }
 await commitQueue(ledger,s=>s.getAll(),(store,rows)=>{
  const current=(rows as Pending[]).filter(row=>ids.has(row.eventId));
  if(!sameReviewed(current,batch))throw new SyncConflict('Pending records changed during delivery');
  // A crash after the first group must not leave the next group tied
  // only to the original, older history. Never overwrite another tab's edit.
  if(successors.length){
   const stored=new Map((rows as Pending[]).map(row=>[row.eventId,row]));
   for(const entry of successors){
    const saved=stored.get(entry.eventId);
    if(!saved||!sameReviewed([saved],[entry]))throw new SyncConflict('Pending records changed during delivery');
    store.put(anchored(entry,ledger));
   }
  }
  for(const id of ids)store.delete(id);
 });
 return ledger;
}

export interface OfflineSnapshot<P>{sessionBound?:true;historySequence?:number;profile:P;ledger:Ledger;completeDays:string[];expires:number}
type TrustedCopy=OfflineSnapshot<{zone:string;revision?:number}>;

// Never create or renew device trust as a side effect of a server response.
// A late acknowledgment from another tab cannot roll back a newer snapshot.
export function advanceCopy(copy:TrustedCopy|undefined,ledger:Ledger):TrustedCopy|undefined{
 if(!copy||!validTrust(copy.expires))return;
 if(copy.ledger.generation===ledger.generation){
  if(copy.ledger.revision>ledger.revision)checkHistory(ledger,copy.ledger);
  else checkHistory(copy.ledger,ledger);
 }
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
  const tx=db.transaction(name,'readwrite',{durability:'strict'}),store=tx.objectStore(name),request=read(store);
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
export function usableSnapshot(value:OfflineSnapshot<unknown>|undefined){
 return value?.sessionBound===true&&validTrust(value.expires);
}
export function readSnapshot<P>(){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  const value=current as OfflineSnapshot<P>|undefined;
  // Older builds started a fresh 12 hours at opt-in. Their copies have
  // no verifiable session limit. Retire only the copy, never pending writes.
  if(usableSnapshot(value))return value;
  if(value)store.delete('feeding');
  return undefined;
 });
}
export function mayRefresh(current:OfflineSnapshot<unknown>|undefined,next:OfflineSnapshot<unknown>,enable:boolean){
 return validTrust(next.expires)&&(enable||!!current&&current.expires===next.expires&&current.ledger.generation===next.ledger.generation&&current.ledger.revision<=next.ledger.revision);
}
// Ledger and profile can advance independently on different tabs. Protect both
// revision counters, and never carry an attestation across a mismatched pair.
type CachedProfile={revision?:number;zone?:string};
export function mergeSnapshot<P extends CachedProfile>(current:OfflineSnapshot<P>|undefined,next:OfflineSnapshot<P>,enable=false){
 const order=(next.historySequence??-1)-(current?.historySequence??-1);
 if(enable){
  if(!mayRefresh(current,next,true))return;
  // Another tab may have opted in or acknowledged a write after this tab's
  // refresh. Even explicit consent cannot replace newer or divergent data.
  if(current&&usableSnapshot(current)){
   if(order<0||current.ledger.revision>next.ledger.revision||
      (current.profile.revision??0)>(next.profile.revision??0))return;
   checkHistory(current.ledger,next.ledger);
  }
  return next;
 }
 if(!current)return;
 if(current.expires!==next.expires||!validTrust(current.expires)||current.ledger.generation!==next.ledger.generation)return;
 const olderLedger=next.ledger.revision<current.ledger.revision;
 if(olderLedger)checkHistory(next.ledger,current.ledger);
 else checkHistory(current.ledger,next.ledger);
 const profileDelta=(next.profile.revision??0)-(current.profile.revision??0);
 // Pick the latest ledger and profile independently. Keep the journal
 // watermark even when the corresponding dates must be invalidated.
 const ledgerDelta=next.ledger.revision-current.ledger.revision;
 if(ledgerDelta>=0&&profileDelta>=0&&order>=0)return next;
 if(ledgerDelta<=0&&profileDelta<=0&&order<=0)return;
 const ledger=olderLedger?current.ledger:next.ledger;
 const profile=profileDelta<0?current.profile:next.profile;
 const journal=order<0?current:next;
 const sameProfile=(journal.profile.revision??0)===(profile.revision??0);
 const completeDays=sameProfile&&profile.zone
  ?unaffectedDays(journal.completeDays,journal.ledger,ledger,profile.zone):[];
 return {...journal,ledger,profile,completeDays};
}
export function saveSnapshot<P extends CachedProfile>(value:OfflineSnapshot<P>,enable=false){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  const saved=current as OfflineSnapshot<P>|undefined;
  if(!enable&&!usableSnapshot(saved))return;
  const merged=mergeSnapshot(saved,value,enable);
  if(merged)store.put({...merged,sessionBound:true},'feeding');
  return !!merged;
 });
}
// A suspended tab must not remove a fresh opt-in from another sign-in.
export function retireSnapshot(expires:number){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  if((current as TrustedCopy|undefined)?.expires===expires)store.delete('feeding');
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
export function reviewPending(base:Ledger,entries:Pending[],discarded:readonly string[]){
 checkQueueHistory(base,entries);
 const sequence=feedingSequence(base);
 const rows:ReviewRow[]=[],next:Pending[]=[];
 for(const request of entries){
  if(discarded.includes(request.eventId)){
   rows.push({request,status:'discard',changes:[]});continue;
  }
  try{
   if(request.generation!==base.generation)throw new SyncConflict('Feeding history was reset. This entry cannot be replayed.');
   const staged={...request,expected:sequence.revision};
   const event=sequence.append(staged);
   if(!event){
    rows.push({request,status:'acknowledged',changes:[]});
   }else{
    rows.push({request,status:'retry',changes:event.changes});
    next.push(staged);
   }
  }catch(e){
   rows.push({request,status:'conflict',reason:e instanceof Error?e.message:String(e),changes:[]});
  }
 }
 return {rows,next,unresolved:rows.some(row=>row.status==='conflict')};
}
export function restage(base:Ledger,entries:Pending[]){
 const review=reviewPending(base,entries,[]);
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
export function replaceReviewed(reviewed:Pending[],base:Ledger,discarded:readonly string[],active:()=>boolean){
 const review=reviewPending(base,reviewed,discarded);
 if(review.unresolved)throw new SyncConflict('Resolve each remaining conflict before applying the review.');
 return commitQueue(base,s=>s.getAll(),(store,rows)=>{
  if(!sameReviewed(rows as Pending[],reviewed))throw Error('Pending records changed. Review again.');
  // The session may end while opening IndexedDB or waiting for another
  // transaction. Abort both stores before issuing any destructive request.
  if(!active())throw new SessionExpired();
  for(const row of review.rows){
   if(row.status==='discard'||row.status==='acknowledged')store.delete(row.request.eventId);
  }
  for(const request of review.next)store.put(anchored(request,base));
 });
}
