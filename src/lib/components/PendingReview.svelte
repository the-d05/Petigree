<script lang="ts">
 import {reviewPending,type Pending} from '#lib/client/outbox';
 import {foodLabels,type Ledger,type FoodRecord} from '#lib/domain/feeding';
 let {base,entries,busy,zone,onApply,onCancel}:{base:Ledger;entries:Pending[];busy:boolean;zone:string;onApply:(discarded:string[])=>void;onCancel:()=>void}=$props();
 let discarded=$state<string[]>([]);
 let review=$derived(reviewPending(base,entries,discarded));
 function time(at:string){return new Date(at).toLocaleString(undefined,{timeZone:zone});}
 function description(request:Pending){
  const a=request.action;
  if(!a)return 'Reverse event '+request.reverse;
  if(a.type==='serve')return 'Offer '+a.offered+' '+foodLabels[a.food.category]+' at '+a.meal;
  const r=base.records[a.id]??entries.find(e=>e.action?.type==='serve'&&e.action.id===a.id)?.action;
  const label=r&&'food' in r?foodLabels[r.food.category]+' at '+r.meal:'Serving '+a.id;
  if(a.type==='observe'||a.type==='remove')return a.type+' '+label+', consumed '+(a.consumed??'unknown');
  if(a.type==='discard')return 'Discard '+a.amount+' from '+label;
  return 'Finalize '+label;
 }
 function record(r:FoodRecord|null){return r ? foodLabels[r.food.category]+' at '+r.meal+': offered '+r.offered+', consumed '+(r.consumed??'unknown')+', discarded '+r.discarded+', '+r.confidence+(r.finalizedAt?', finalized':''):'No record';}
 function select(id:string,checked:boolean){discarded=checked?[...discarded,id]:discarded.filter(x=>x!==id);}
</script>
<section aria-labelledby="pending-review-heading">
 <h2 id="pending-review-heading">Review pending feeding records</h2>
 <p>Review each entry against the current server history. Select only local entries you intend to discard. Retrying can change the server records shown below. Discarding never reverses an entry already received by the server.</p>
 {#if entries.some(entry=>entry.anchor===undefined)}
  <p role="alert">Some entries were saved by an older version without a history check. Verify the server history before retrying them.</p>
 {/if}
 {#each review.rows as row (row.request.eventId)}
  <fieldset>
   <legend>{description(row.request)}</legend>
   <p>{time(row.request.at)}</p>
   {#if row.request.anchor===undefined}<p>Original history unverified</p>{/if}
   {#if row.status==='conflict'}<p role="alert">Conflict: {row.reason}</p>
   {:else if row.status==='acknowledged'}<p>Already received by server; local copy will be removed.</p>
   {:else if row.status==='discard'}<p>Selected for local discard.</p>
   {:else}<p>Ready to retry. Proposed changes:</p>
    <ul>{#each row.changes as change}<li>{record(change.before)} → {record(change.after)}</li>{/each}</ul>
   {/if}
   {#if row.status!=='acknowledged'}
    <label><input type="checkbox" checked={discarded.includes(row.request.eventId)} disabled={busy} onchange={e=>select(row.request.eventId,e.currentTarget.checked)}/> Discard this pending entry</label>
   {/if}
  </fieldset>
 {/each}
 {#if review.unresolved}<p>Select conflicting entries for local discard or cancel to retain everything. Dependent entries must also be resolved individually.</p>{/if}
 <button disabled={busy||review.unresolved} onclick={()=>{if(window.confirm('Apply this review? '+discarded.length+' selected local entries will be permanently discarded; '+review.next.length+' entries will be retried.'))onApply([...discarded]);}}>Apply reviewed entries</button>
 <button disabled={busy} onclick={onCancel}>Cancel review</button>
</section>
<style>
 section{border:1px solid #a5d9c5;background:#263747;padding:12px;margin:14px 0;border-radius:5px;overflow-wrap:anywhere}
 fieldset{margin:10px 0!important;border:1px solid #70869a}
 legend{font-weight:bold}
 label{display:flex;align-items:center;gap:.5rem;min-height:44px}
 button{font:inherit;color:inherit;background:#305156;border:1px solid #9cd6c0;border-radius:5px;min-height:48px;padding:8px;margin:4px}
 button:disabled{opacity:.55}
</style>
