import type {Ledger} from '../domain/feeding';
import {accessDenied,apiFetch} from './api-fetch';
import {checkHistory,replaceReviewed,SessionExpired,type Pending} from './outbox';
import {withQueueLock} from './replay';

export type PendingReviewState={base:Ledger;entries:Pending[]};

// Review needs a full history even when ordinary sync could use a delta.
// No response received after the local deadline can authorize a discard.
export async function reviewLedger(base:Ledger,active:()=>boolean){
 if(!active())return;
 const response=await apiFetch('/api/ledger');
 if(accessDenied(response))throw new SessionExpired();
 if(!active())return;
 if(!response.ok)throw Error('Server unavailable. Pending records retained.');
 const latest:Ledger=await response.json();
 if(!active())return;
 return checkHistory(base,latest);
}

export function commitReview(current:PendingReviewState,discarded:readonly string[],active:()=>boolean){
 return withQueueLock(async()=>{
  const latest=await reviewLedger(current.base,active);
  if(!latest)return;
  if(latest.generation!==current.base.generation||latest.revision!==current.base.revision)
   throw Error('Server history changed. Review again.');
  await replaceReviewed(current.entries,latest,discarded,active);
  return active()?latest:undefined;
 });
}
