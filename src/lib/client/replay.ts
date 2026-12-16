import type { Ledger } from '../domain/feeding';
import { anchored } from './queue-history';
import { maxBatch } from '../domain/sync';
import { deliverBatch, pending, sameReviewed, type Pending } from './outbox';

// Never hold a Web Lock while waiting for a user decision. One bounded
// transaction at a time allows an already queued review to take priority.
export function withQueueLock<T>(work:()=>Promise<T>):Promise<T>{
 return navigator.locks?navigator.locks.request('petigree-replay',work):work();
}

export async function replay(entries:Pending[],base:Ledger,accepted:(ledger:Ledger,left:number)=>void,active:()=>boolean=()=>true){
 let remaining=entries;
 while(remaining.length){
  const chunk=remaining.slice(0,maxBatch);
  const next=await withQueueLock(async()=>{
   // An earlier response may have been delayed while another tab resolved
   // the rest. Never send a successor based only on the original list.
   if(!active())return;
   const stored=await pending();
   if(!active()||!sameReviewed(stored,remaining))return;
   return deliverBatch(chunk,base,remaining.slice(chunk.length));
  });
  if(!next)break;
  remaining=remaining.slice(chunk.length).map(entry=>anchored(entry,next));
  base=next;
  accepted(base,remaining.length);
 }
 // Avoid constructing all remaining projected ledgers after every write.
 // Refresh from the server first if another writer changed the local queue.
 return sameReviewed(await pending(),remaining);
}
