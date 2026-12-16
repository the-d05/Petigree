<script lang="ts">
 import {onMount} from 'svelte';
 type Item={id:string;at:string;title:string;kind:string;dueAt:string|null};
 type Preview={token:string;records:number;attachments:number;entries:{title:string;kind:string;at:string;reminder:boolean}[];documents:string[];cutoff:string|null};
 let {requestPrivate,zone,afterDelete}:{requestPrivate:typeof fetch;zone:string;afterDelete:()=>void}=$props();
 let items=$state<Item[]>([]);
 let saved=$state<number|null>(null),revision=0;
 let days=$state<number|undefined>();
 let id=$state('');
 let preview=$state<Preview|null>(null);
 let confirmed=$state(false);
 let busy=$state(false);
 let ready=$state(false);
 let message=$state('');
 let error=$state('');
 let changed=$derived((days??null)!==saved);
 function reset(){preview=null;confirmed=false;message='';error='';}
 async function run(method:'GET'|'POST'|'PUT'|'DELETE'){
  if(busy)return;
  busy=true;
  let deleted=false;
  const body=method==='PUT'?{days:days??null,revision}:{revision,...(id?{id}:{}),...(method==='DELETE'?{token:preview?.token,confirm:true}:{})};
  if(method==='DELETE'&&(!preview||!confirmed||!preview.records)){busy=false;return;}
  reset();
  try{
   const response=await requestPrivate('/api/retention',{method,...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
   if(!response.ok)throw Error(response.status===409?'Preview expired or records changed. Reload and review again.':'Request failed. Reload and check saved records.');
   if(method==='POST'){
    preview=await response.json();
    if(!preview?.records)message='No matching care records.';
   }else if(method==='DELETE'){
    deleted=true;
    items=[];
    id='';
    afterDelete();
    message='Care records deleted.';
   }else{
    const policy=await response.json();saved=policy.days;revision=policy.revision;
    days=saved??undefined;
    if(method==='PUT')message='Retention preference saved. No records deleted.';
   }
   if(method==='GET'||deleted){
    const care=await requestPrivate('/api/care');
    if(!care.ok)throw Error('Could not refresh care records.');
    items=await care.json();
    ready=true;
   }
  }catch(e){
   ready=false;
   error=deleted?'Deletion succeeded. Reload to refresh the list.':e instanceof Error?e.message:'Reload to check saved records.';
  }finally{busy=false;}
 }
 onMount(()=>{void run('GET');});
</script>
<section aria-labelledby="retention-heading">
 <h2 id="retention-heading">Private care retention</h2>
 <p>Saving a preference never deletes records automatically. Leave days blank to keep all. Bulk reviews skip records with reminders.</p>
 {#if ready}
 <form onsubmit={e=>{e.preventDefault();void run('PUT');}}>
  <label>Keep care records for at least (days)
   <input disabled={busy} type="number" min="1" max="36500" step="1" bind:value={days} oninput={reset}/>
  </label>
  <button disabled={busy||!changed}>Save retention preference</button>
 </form>
 <label>Records to review
  <select disabled={busy} bind:value={id} onchange={reset}>
   <option value="">Older than saved period</option>
   {#each items as item}
    <option value={item.id}>{new Date(item.at).toLocaleString(undefined,{timeZone:zone})} · {item.kind} · {item.title}{item.dueAt?' (includes reminder)':''}</option>
   {/each}
  </select>
 </label>
 <button disabled={busy||changed||(!id&&!saved)} onclick={()=>run('POST')}>Preview deletion</button>
 {#if preview?.records}
  <div class="warning" role="group" aria-label="Review care record deletion">
   {#if preview.cutoff}<p>Before {new Date(preview.cutoff).toLocaleString(undefined,{timeZone:zone})} ({zone})</p>{/if}
   <p role="status">{preview.records} {preview.records===1?'record':'records'} including correction history. {preview.attachments} linked {preview.attachments===1?'file':'files'}.</p>
   <ul>{#each preview.entries as entry}
    <li>{entry.title} · {entry.kind} · {new Date(entry.at).toLocaleString(undefined,{timeZone:zone})}{entry.reminder?' · Includes reminder':''}</li>
   {/each}
   {#each preview.documents as file}<li>Document · {file}</li>{/each}</ul>
   <p>Deletion removes these care records, their reminders and linked files. Feeding history, previous exports and backups stay unchanged. Restoring a backup may restore deleted records.</p>
   <label><input type="checkbox" bind:checked={confirmed}/> I understand this deletion cannot be undone in the app.</label>
   <button onclick={reset}>Cancel deletion</button>
   <button disabled={!confirmed||busy} onclick={()=>run('DELETE')}>Permanently delete reviewed records</button>
  </div>
 {/if}
 {:else if !busy}<button onclick={()=>run('GET')}>Reload retention controls</button>{/if}
 <p role="status">{busy?'Checking records…':message}</p>
 {#if error}<p role="alert">{error}</p>{/if}
</section>
<style>
 section{background:#2d3945;color:#e8d8bb;border-radius:12px;margin:10px 0;padding:14px;overflow-wrap:anywhere}
 h2{font-size:1.1rem;margin:0}
 label{display:block;margin:.6rem 0}
 button,select,input[type=number]{display:block;max-width:100%;min-height:48px;font:inherit;border:1px solid #8793a0;border-radius:8px;padding:.55rem;color:inherit;background:#384755;margin:.4rem 0}
 button:disabled{opacity:.6}
 :focus-visible{outline:3px solid #ffc393;outline-offset:3px}
 input[type=checkbox]{width:24px;height:24px;vertical-align:middle}
 .warning{border:2px solid #ffc393;padding:.75rem;border-radius:8px}
</style>
