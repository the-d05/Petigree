import type {Action,Ledger} from '../domain/feeding';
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
  const tx=db.transaction(storeName,mode),request=fn(tx.objectStore(storeName));
  tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function pending(){return (await transact('readonly',s=>s.getAll()) as Pending[]).sort((a,b)=>a.expected-b.expected||a.at.localeCompare(b.at));}
export async function enqueue(request:Pending){await transact('readwrite',s=>s.add(request));}
export async function removePending(eventId:string){await transact('readwrite',s=>s.delete(eventId));}
export class SessionExpired extends Error {}
export class SyncConflict extends Error {}
export async function deliver(request:Pending):Promise<Ledger>{
 const res=await fetch('/api/ledger',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});
 if(res.status===401)throw new SessionExpired();
 if(res.status===409||res.status===400)throw new SyncConflict('Pending feeding record requires reconciliation');
 if(!res.ok)throw Error('Server unavailable');
 const ledger=await res.json() as Ledger;
 if(ledger.generation!==request.generation)throw new SyncConflict('Feeding history was reset');
 if(!ledger.events?.some(e=>e.id===request.eventId))throw Error('Server acknowledgment missing');
 await removePending(request.eventId);
 return ledger;
}

export interface OfflineSnapshot<P>{profile:P;ledger:Ledger;completeDays:string[];expires:number}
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
export function discardReviewed(reviewed:Pending[]){
 return guarded('requests',s=>s.getAllKeys(),(store,keys)=>{
  if(!sameQueue(keys as IDBValidKey[],reviewed))throw Error('Pending records changed. Review again.');
  for(const entry of reviewed)store.delete(entry.eventId);
 });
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
export function saveSnapshot<P>(value:OfflineSnapshot<P>,enable=false){
 return guarded('snapshot',s=>s.get('feeding'),(store,current)=>{
  if(mayRefresh(current as OfflineSnapshot<P>|undefined,value,enable))store.put(value,'feeding');
 });
}
export async function clearSnapshot(){await transact('readwrite',s=>s.delete('feeding'),'snapshot');}

// Stage every entry against the latest server state before replacing any queue item.
export function restage(base:Ledger,entries:Pending[],preview:(state:Ledger,entry:Pending)=>Ledger){
 if(entries.some(entry=>entry.generation!==base.generation))throw new SyncConflict('Feeding history was reset. Discard entries from the previous history.');
 let state=base;
 return entries.map(entry=>{
  const next={...entry,expected:state.revision};
  state=preview(state,next);
  return next;
 });
}
export function replaceReviewed(reviewed:Pending[],next:Pending[]){
 return guarded('requests',s=>s.getAll(),(store,rows)=>{
  const actual=rows as Pending[];
  if(!sameQueue(actual.map(r=>r.eventId),reviewed)||actual.some(r=>(r.expected!==reviewed.find(i=>i.eventId===r.eventId)?.expected||r.generation!==reviewed.find(i=>i.eventId===r.eventId)?.generation)))
   throw Error('Pending records changed. Review again.');
  for(const request of next)store.put(request);
 });
}
