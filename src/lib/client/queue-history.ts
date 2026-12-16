import type {FeedingRequest, Ledger} from '../domain/feeding';
import {cursorFor, includesCursor, type Cursor} from '../domain/sync';

// Keep only a confirmed event identity with the pending request. A projected
// event can disappear in review, and the trusted snapshot can expire first.
type Anchor = Cursor | {revision:number;id:null;generation?:string};
export type Pending = FeedingRequest & {anchor?:Anchor};
export class HistoryDiverged extends Error {}
export class SyncConflict extends Error {}

export function anchored(request:Pending,confirmed:Ledger):Pending {
 const anchor=cursorFor(confirmed)??{revision:confirmed.revision,id:null,generation:confirmed.generation};
 return {...request,anchor};
}

export function checkQueueHistory(confirmed:Ledger,entries:readonly Pending[]){
 for(const {anchor,generation} of entries){
  // Legacy entries require explicit review. A generation reset is separately
  // handled by the discard-only review path, never by crossing generations.
  if(anchor===undefined)continue;
  const start=confirmed.revision-confirmed.events.length;
  // A legitimate deletion increments the previous revision and clears all
  // events. A server restored from before that deletion must stay blocked.
  const reset=generation!==confirmed.generation;
  if(!anchor||anchor.generation!==generation||!Number.isSafeInteger(anchor.revision)||
    (reset ? !confirmed.generation||start<=anchor.revision :
     anchor.id===null ? anchor.revision!==start : !includesCursor(confirmed,anchor))){
   throw new HistoryDiverged('Server history differs from the history used for pending records. Pending records retained. Reconnect to the original history before recording.');
  }
 }
}

export function requireReplayHistory(confirmed:Ledger,entries:readonly Pending[]){
 checkQueueHistory(confirmed,entries);
 if(entries.some(row=>row.generation!==confirmed.generation||row.anchor===undefined))
  throw new SyncConflict('Review pending entries before retrying.');
}

export function wireRequest({anchor,...request}:Pending):FeedingRequest{
 return request;
}
