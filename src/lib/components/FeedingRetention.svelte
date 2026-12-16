<script lang="ts">
 type Preview={token:string;records:number;events:number;plans:number;markedDays:number};
 let {requestPrivate,unavailable,afterDelete}:{requestPrivate:typeof fetch;unavailable:boolean;afterDelete:()=>Promise<void>}=$props();
 let preview=$state<Preview|null>(null),confirmed=$state(false),busy=$state(false),message=$state(''),error=$state('');
 function cancel(){preview=null;confirmed=false;}
 let count=$derived(preview?preview.records+preview.events+preview.plans+preview.markedDays:0);
 async function review(){
  if(unavailable||busy)return;busy=true;cancel();error='';message='';
  try{const res=await requestPrivate('/api/feeding-retention',{method:'POST'});if(!res.ok)throw Error('Preview unavailable');preview=await res.json();if(!count)message='No feeding history to delete.';}catch{error='Could not preview feeding history. Try again online.';}finally{busy=false;}
 }
 async function erase(){
  if(!preview||!confirmed||!count||unavailable||busy)return;
  const token=preview.token;busy=true;cancel();error='';message='';let deleted=false;
  try{const res=await requestPrivate('/api/feeding-retention',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({token,confirm:true})});if(!res.ok)throw Error(res.status===409?'Records or plans changed. Review again.':'Request failed. Check records before retrying.');deleted=true;await afterDelete();message='Feeding history deleted.';}catch(e){error=deleted?'Deletion succeeded. Reload to refresh this device.':String(e);}finally{busy=false;}
 }
</script>
<section aria-labelledby="feeding-retention-heading">
 <h2 id="feeding-retention-heading">Feeding history privacy</h2>
 <p>Keep all feeding history by default. To preserve linked reversals and calculations, deletion removes the entire feeding ledger, its event history, completeness marks and saved plans. Care records, documents, settings and product versions stay unchanged.</p>
 <p>Synchronize all devices before deletion. Older queued feeding changes cannot be applied afterward. Other offline devices may retain local copies until they reconnect or their browser data is cleared. Backups and downloaded exports require separate handling.</p>
 <button disabled={unavailable||busy} onclick={review}>Preview feeding history deletion</button>
 {#if preview&&count}
 <div class="warning" role="group" aria-label="Review feeding history deletion">
  <p>{preview.records} serving records, {preview.events} audit events, {preview.plans} saved plans, {preview.markedDays} completeness marks.</p>
  <label><input type="checkbox" bind:checked={confirmed}/> I understand the entire feeding history will be deleted and cannot be undone in the app.</label>
  <button disabled={busy} onclick={cancel}>Cancel feeding deletion</button>
  <button disabled={!confirmed||unavailable||busy} onclick={erase}>Permanently delete feeding history</button>
 </div>
 {/if}
 <p role="status">{busy?'Checking feeding history…':message}</p>
 {#if error}<p role="alert">{error}</p>{/if}
</section>
<style>
 section{background:#2d3945;color:#e8d8bb;border-radius:12px;margin:10px 0;padding:14px;overflow-wrap:anywhere}
 h2{font-size:1.1rem;margin:0}
 label{display:block;margin:.6rem 0}
 button{display:block;max-width:100%;min-height:48px;font:inherit;border:1px solid #8793a0;border-radius:8px;padding:.55rem;color:inherit;background:#384755;margin:.4rem 0}
 button:disabled{opacity:.6}
 :focus-visible{outline:3px solid #ffc393;outline-offset:3px}
 input{width:24px;height:24px;vertical-align:middle}
 .warning{border:2px solid #ffc393;padding:.75rem;border-radius:8px}
</style>
