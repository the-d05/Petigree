<script lang="ts">
 import {onMount} from 'svelte';
 import {checkFiles,type FileStatus} from '#lib/client/offline-files';
 import {readSnapshot} from '#lib/client/outbox';

 let {expires,offline,forget}:{
  expires:number;offline:boolean;forget:(deadline:number)=>void;
 }=$props();
 let standalone=$state(false);
 let files=$state<FileStatus|'checking'|'repairing'>('checking');
 let copy=$state<'checking'|'present'|'missing'|'failed'>('checking');
 let sequence=0;
 let copyCheck=0;

 // Only compare the existing consent deadline. A storage check must never
 // grant trust, adopt another session's copy or extend an existing session.
 async function inspectCopy(deadline:number){
  const id=++copyCheck;
  if(!deadline){copy='missing';return;}
  copy='checking';
  try{
   const value=await readSnapshot();
   if(id!==copyCheck||expires!==deadline)return;
   if(value?.expires===deadline)copy='present';
   else{copy='missing';forget(deadline);}
  }catch{if(id===copyCheck)copy='failed';}
 }
 $effect(()=>{void inspectCopy(expires);});

 async function check(repair=false){
  const id=++sequence;
  files=repair?'repairing':'checking';
  const result=await checkFiles(repair);
  if(id===sequence)files=result;
 }

 onMount(()=>{
  const mode=matchMedia('(display-mode: standalone)');
  const update=()=>{standalone=mode.matches;};
  const refresh=()=>{void inspectCopy(expires);void check();};
  let workers:ServiceWorkerContainer|undefined;
  try{workers=navigator.serviceWorker;}catch{/* Browser storage policy can deny access. */}
  update();
  mode.addEventListener('change',update);
  workers?.addEventListener('controllerchange',refresh);
  void check();
  return ()=>{
   sequence++;copyCheck++;
   mode.removeEventListener('change',update);
   workers?.removeEventListener('controllerchange',refresh);
  };
 });
</script>

<section aria-label="Device setup">
 <h3>Petigree on this device</h3>
 {#if standalone}
  <p>Running in a standalone app window.</p>
 {:else}
  <details>
   <summary>Open Petigree as an app</summary>
   <p>In Chrome on Android, open the menu and choose the option to install this app. Open Petigree from the new icon and check this screen again.</p>
  </details>
 {/if}
 <div role="status" aria-atomic="true">
  {#if files==='checking'}<p>Checking offline app files…</p>
  {:else if files==='repairing'}<p>Restoring missing app files…</p>
  {:else if files==='present'}<p>Offline app files present.</p>
  {:else if files==='missing'}<p>Offline app files missing. Repair them while connected before closing Petigree.</p>
  {:else if files==='outdated'}<p>The app version changed. Sync pending records, then close all Petigree windows and reopen online.</p>
  {:else if files==='unavailable'}<p>Offline launch unavailable in this window. Reopen online in a supported browser and check again.</p>
  {:else}<p>Could not verify offline app files. Reconnect and try again.</p>{/if}
  {#if copy==='present'&&expires}
   <p>Feeding copy saved. Access ends by <time datetime={new Date(expires).toISOString()}>{new Date(expires).toLocaleString()}</time> on this device or sooner if the session ends.</p>
  {:else if copy==='checking'}<p>Checking the feeding copy…</p>
  {:else if copy==='failed'}<p>Could not verify the feeding copy. Check device storage before closing.</p>
  {:else}<p>No active feeding copy for offline restart.</p>{/if}
 </div>
 <button disabled={files==='checking'||files==='repairing'} onclick={()=>{void inspectCopy(expires);void check();}}>Check offline setup</button>
 {#if files==='missing'||files==='failed'}
  <button disabled={offline} onclick={()=>void check(true)}>Repair app files</button>
 {/if}
</section>

<style>
 section{border-top:1px solid #516574;margin-top:1rem}
 h3{margin-bottom:.25rem}
 summary,button{cursor:pointer;min-height:48px;padding:.75rem 0}
 p{margin:.5rem 0}
 button{font:inherit;color:inherit;padding:12px;background:#384755;border:1px solid #70869a;border-radius:5px;margin:.25rem .25rem .25rem 0}
 button:disabled{cursor:default;color:#b8bec4}
</style>
