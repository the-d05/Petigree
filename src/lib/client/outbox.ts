import type {Action,Ledger} from '../domain/feeding';
export interface Pending {eventId:string;at:string;expected:number;action?:Action;reverse?:string}
function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('petigree-outbox',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('requests',{keyPath:'eventId'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function transact<T>(mode:IDBTransactionMode,fn:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await openDb();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('requests',mode),request=fn(tx.objectStore('requests'));
  tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function pending(){return (await transact('readonly',s=>s.getAll()) as Pending[]).sort((a,b)=>a.expected-b.expected||a.at.localeCompare(b.at));}
export async function enqueue(request:Pending){await transact('readwrite',s=>s.add(request));}
export async function removePending(eventId:string){await transact('readwrite',s=>s.delete(eventId));}
export class SyncConflict extends Error {}
export async function deliver(request:Pending):Promise<Ledger>{
 const res=await fetch('/api/ledger',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});
 if(res.status===409||res.status===400)throw new SyncConflict('Pending feeding record requires reconciliation');
 if(!res.ok)throw Error('Server unavailable');
 const ledger=await res.json() as Ledger;
 await removePending(request.eventId);
 return ledger;
}
