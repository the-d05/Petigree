<script lang="ts">
 import FeedingRecap from '#lib/components/FeedingRecap.svelte';
 import {feedingStatus} from '#lib/client/sync-status';
 import {loadHousehold} from '#lib/client/household-load';
 import {replay,withQueueLock} from '#lib/client/replay';
 import {containFocus,revealFocus} from '#lib/client/focus';
 import FeedingRetention from '#lib/components/FeedingRetention.svelte';
 import PendingReview from '#lib/components/PendingReview.svelte';
 import Retention from '#lib/components/Retention.svelte';
 import {localMinute as careMinute,nextReminder,dueInstant} from '#lib/domain/care-time';
 let savingCare=$state(false);
 import {defaultWindows,scheduledMeals,elapsedAt,type MealWindows} from '#lib/domain/meal-windows';
 import {diary} from '#lib/domain/diary';
 import JournalSummary from '#lib/components/JournalSummary.svelte';
 import {servingHistory,historyPage} from '#lib/domain/journal';
 let servingDate=$state(''),requestedPage=$state(0);
 let diaryDate=$state('');
 import {onMount} from 'svelte';
 import {watchConnection} from '#lib/client/connection';
 import {deviceEvents,changeTrust} from '#lib/client/device-events';
 let device:ReturnType<typeof deviceEvents>|undefined;
 let endingSession=false;
 import FoodSprite from '#lib/components/FoodSprite.svelte';
 import CatSprite from '#lib/components/CatSprite.svelte';
 import {enqueue,pending,HistoryDiverged,checkHistory,pullLedger,replaceReviewed,SessionExpired,SyncConflict,readSnapshot,saveSnapshot,clearSnapshot,type Pending} from '#lib/client/outbox';
 import {adjustRing,snapRing} from '#lib/domain/radial';
 import {feedingSequence,emptyLedger,foodLabels,undoTarget,redoTarget,execute,reverseEvent,type Ledger,type FoodRecord,type Action} from '#lib/domain/feeding';
 import {allowedCategories,summarize,type Category,type Meal,type FoodVersion} from '#lib/domain/nutrition';
 import {dryCarryover,dailyHistory,historyTrends,describePeriod} from '#lib/domain/history';
 import {plan} from '#lib/domain/planner';
 import {localDay} from '#lib/domain/calendar';
 import {unaffectedDays} from '#lib/domain/attestations';
 let ledger:Ledger=$state.raw(emptyLedger());
 let tab=$state('Feeding');
 let error=$state('');
 let busy=$state(false);
 let queued=$state(0), blocked=$state(false), recovery=$state(false), reconnecting=$state(false);
 let syncError=$state('');
 let pendingReview=$state.raw<{base:Ledger;entries:Pending[]}|null>(null);
 let confirmed=$state.raw<Ledger>(emptyLedger());
 import {matchesPlan,type RecordedPlan} from '#lib/domain/plan-context';
 let profileRevision=$state(0),draftRevision=$state(0);
 import type {Preference} from '#lib/domain/planner';
 let preference=$state<Preference>({}),draftPreference=$state<Preference>({});
 type OfflineProfile={preference?:Preference;revision?:number;foods:Record<Category,Product>;zone:string;name:string;target:{min:number;max:number;source?:string}|null;treatLimit:number;mealWindows?:MealWindows};
 let trustedDevice=$state(false),offline=$state(false),snapshotExpiry=0;
 async function cacheFeeding(enable=false){if(!trustedDevice||!snapshotExpiry||snapshotExpiry<=Date.now())return;await saveSnapshot({profile:{preference:JSON.parse(JSON.stringify(preference)),revision:profileRevision,foods:JSON.parse(JSON.stringify(foods)),zone,name:petName,target:savedTarget?JSON.parse(JSON.stringify(savedTarget)):null,treatLimit:savedLimit,mealWindows:JSON.parse(JSON.stringify(mealWindows))},ledger:JSON.parse(JSON.stringify(confirmed)),completeDays:[...completeDays],expires:snapshotExpiry},enable);}
 function applyProfile(profile:OfflineProfile){
  savedPlan=null;
  preference=profile.preference??{};profileRevision=profile.revision??0;
  mealWindows=profile.mealWindows??defaultWindows;foods=profile.foods;
  zone=profile.zone;petName=profile.name;savedTarget=profile.target;savedLimit=profile.treatLimit;
 }
 async function enableOffline(){
  if(offline||!ready||blocked||busy||endingSession)return;
  busy=true;
  try{
   await changeTrust(async()=>{
    if(endingSession||!navigator.onLine)return;
    await refresh();
    if(offline||!ready||blocked||endingSession)return;
    trustedDevice=true;snapshotExpiry=Date.now()+12*60*60*1000;
    await cacheFeeding(true);
   });
  }catch(e){trustedDevice=false;snapshotExpiry=0;error=String(e);}
  finally{busy=false;}
 }
 async function disableOffline(){
  await clearSnapshot();
  trustedDevice=false;snapshotExpiry=0;
  device?.notify('offline-removed');
 }
 async function signOut(){
  if(busy||endingSession||queued)return;
  busy=true;
  try{
   if((await pending()).length){error='Sync pending records before signing out.';return;}
   // Clear the offline copy before requesting revocation. A storage failure
   // must not leave a readable copy behind a successful sign-out screen.
   if(!navigator.onLine){error='Reconnect to sign out.';return;}
   await changeTrust(async()=>{
    if(endingSession)return;
    await disableOffline();
    const res=await fetch('/api/session/logout',{method:'POST'});
    if(!res.ok&&res.status!==401)throw Error('Sign-out failed');
    leaveSession(true);
   });
  }catch{error='Sign-out could not be confirmed. Check the connection and browser storage, then try again.';}
  finally{busy=false;}
 }
 function preview(base:Ledger,request:Pending){if(base.generation!==request.generation)throw new SyncConflict('Feeding history was reset');return request.action?execute(base,request.action,request.eventId,request.at,request.expected):reverseEvent(base,request.reverse!,request.eventId,request.at,request.expected);}
 function project(requests:Pending[]){
  queued=requests.length;
  try{
   if(requests.length<2)ledger=requests.reduce(preview,confirmed);
   else{
    const sequence=feedingSequence(confirmed);
    for(const row of requests)sequence.append(row);
    ledger=sequence.finish();
   }
  }
  catch{ledger=confirmed;blocked=true;throw new SyncConflict();}
 }
 function leaveSession(notify:boolean){
  if(endingSession)return;
  endingSession=true;ready=false;held=null;pendingReview=null;clearHold();
  if(notify)device?.notify('signed-out');
  location.replace('/login');
 }
 async function expiredSession(){
  if(endingSession)return;
  ready=false;
  try{await clearSnapshot();}finally{leaveSession(true);}
 }
 let previousAngle:number|null=null, ringPosition=0;
 let day=$state('');
 let completeDays=$state<string[]>([]);
 function acceptLedger(next:Ledger){
  if(next!==confirmed)completeDays=unaffectedDays(completeDays,confirmed,next,zone);
  confirmed=next;
 }
 async function drainQueue(requests:Pending[]){
  if(!requests.length)return;
  const unchanged=await replay(requests,confirmed,(next,left)=>{
   acceptLedger(next);
   queued=left;
  });
  if(!unchanged)await refresh();
  else{ledger=confirmed;syncError='';}
 }
 function requireRecovery(e:HistoryDiverged){
  recovery=true;blocked=true;pendingReview=null;syncError=e.message;
 }
 let historyDay=$state('');
 let zone=$state('America/New_York');
 let visibleDays=$derived(unaffectedDays(completeDays,confirmed,ledger,zone));
 let petName=$state('My pet');
 let minEnergy=$state<number|undefined>(undefined),maxEnergy=$state<number|undefined>(undefined),treatLimit=$state(30);
 let savedTarget=$state<{min:number;max:number;source?:string}|null>(null);
 let targetSource=$state('');
 let savedLimit=$state(30);
 let draftName=$state(''),draftZone=$state('');
 let draftFoods=$state<Record<Category,Product>|null>(null);
 let treatCount=$state(1);
 let treatMeal=$state<Meal|null>(null);
 let dryMeal=$state<Meal|null>(null);
 function serveDry(mode:'top-up'|'replace'){if(dryMeal===null||mode==='replace'&&openDry.length)return;const {id,category,kcalPerServing,adequacy,verified}=foods.dry;void mutate({type:'serve',id:crypto.randomUUID(),petId:'default',meal:dryMeal,food:{id,category,kcalPerServing,adequacy,verified},offered:1,dryMode:mode});dryMeal=null;}
 import ProductDetails from '#lib/components/ProductDetails.svelte';
 import type {LabelDetails} from '#lib/domain/calibration';
 type Product=FoodVersion & LabelDetails & {name:string;source:string;servingUnit:string};
 import {reviewPrompts,options,keys,observationLines,type Observation} from '#lib/domain/observation';
 let observation=$state<Observation>({});
 type Care={observation?:Observation;id:string;kind:string;at:string;title:string;notes:string;weightKg?:number;bcs?:number;dueAt:string|null;repeatDays?:number;supersedes?:string;correctionReason?:string};
 let care=$state<Care[]>([]);
 type Attachment={id:string;careId:string;name:string;size:number};
 let attachments=$state<Attachment[]>([]);
 let careVersion='',careEpoch=0;
 async function applyCare(response:Response,epoch:number){
  if(response.status===401){await expiredSession();return;}
  if(!response.ok)throw Error('Unable to refresh care history');
  const snapshot:{version:string;care:Care[];attachments:Attachment[]}=await response.json();
  if(epoch!==careEpoch)return;
  careVersion=snapshot.version;care=snapshot.care;attachments=snapshot.attachments;
  if(attachmentCare&&!care.some(r=>r.id===attachmentCare)){attachmentCare='';attachmentFiles=undefined;}
  if(deleting&&!attachments.some(a=>a.id===deleting)){deleting=null;deleteReason='';}
 }
 async function syncCare(version:string|null){
  if(!version||version===careVersion||savingCare||uploading)return;
  const epoch=++careEpoch;
  const response=await fetch('/api/care?view=journal');
  await applyCare(response,epoch);
 }

 let deleting=$state<string|null>(null),deleteReason=$state('');
 async function removeDocument(id:string){careEpoch++;try{const res=await fetch('/api/attachments/'+id,{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({reason:deleteReason})});if(!res.ok)throw Error('Deletion rejected');await loadAttachments();deleting=null;deleteReason='';}catch(e){error=String(e);}}
 let attachmentCare=$state(''),attachmentFiles=$state<FileList|undefined>(undefined),uploading=$state(false);
 async function loadAttachments(){const res=await fetch('/api/attachments');if(res.ok){attachments=await res.json();careEpoch++;}}
 async function uploadAttachment(){const file=attachmentFiles?.[0];if(!file||!attachmentCare||uploading)return;uploading=true;careEpoch++;try{const body=new FormData();body.set('careId',attachmentCare);body.set('file',file);const res=await fetch('/api/attachments',{method:'POST',body});if(!res.ok)throw Error('Attachment rejected');attachments=await res.json();attachmentFiles=undefined;}catch(e){error=String(e);}finally{uploading=false;}}

 let correction=$state<Care|null>(null),correctionReason=$state('');
 let staleCorrection=$derived(!!correction&&!care.some(entry=>entry.id===correction?.id));
 function editCare(r:Care){observation={...r.observation};correction=r;correctionReason='';careKind=r.kind;careTitle=r.title;careNotes=r.notes;careValue=String(r.weightKg??r.bcs??'');repeatDays=r.repeatDays;careDue=r.dueAt?careMinute(r.dueAt,zone):'';}
 function clearCare(){observation={};correction=null;correctionReason='';careTitle='';careNotes='';careValue='';careDue='';repeatDays=undefined;}
 let repeatDays=$state<number|undefined>(undefined);
 let careKind=$state('grooming'),careTitle=$state(''),careNotes=$state(''),careValue=$state(''),careDue=$state('');
 const meals:Meal[]=['breakfast','lunch','dinner','fourth','bonus'];
 const names:Record<Meal,string>={breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',fourth:'Fourth Meal',bonus:'Bonus'};
 const categories:Category[]=['pate','dry','chase','lickable'];
 let mealWindows=$state<MealWindows>(JSON.parse(JSON.stringify(defaultWindows))),draftWindows=$state<MealWindows>(JSON.parse(JSON.stringify(defaultWindows)));
 let localMinute=$state(0);
 function updateClock(){const now=new Date();day=localDay(now.toISOString(),zone);const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);localMinute=Number(parts.find(p=>p.type==='hour')?.value)*60+Number(parts.find(p=>p.type==='minute')?.value);}
 let elapsedMeals=$derived(elapsedAt(localMinute,mealWindows));
 let foods:Record<Category,Product>=$state(Object.fromEntries(categories.map(category=>[category,{id:category+'-unconfigured',category,kcalPerServing:null,adequacy:'unknown',verified:false,name:foodLabels[category],source:'',servingUnit:category==='chase'?'piece':category==='dry'?'1/8 cup':'serving'}])) as Record<Category,Product>);
 let records=$derived(Object.values(ledger.records));
 let historyRows=$derived(servingHistory(records,zone,servingDate));
 let visibleHistory=$derived(historyPage(historyRows,requestedPage));
 let openDry=$derived(records.filter(r=>r.food.category==='dry'&&!r.finalizedAt));
 let today=$derived(records.filter(r=>localDay(r.servedAt,zone)===day));
 let totals=$derived(summarize(today));
 let carryover=$derived(day?dryCarryover(records,zone,day):[]);
 let priorDry=$derived(summarize(carryover));
 let savedPlan=$state.raw<RecordedPlan|null>(null);
 let recordedPlan=$derived(savedPlan&&!offline&&!queued&&!blocked&&matchesPlan(savedPlan,{
  day,zone,revision:ledger.revision,profileRevision,elapsedMeals
 })?savedPlan:null);
 async function recordPlan(){
  if(offline||queued||!ready||blocked)return;
  try{
   const res=await fetch('/api/plan',{method:'POST'});
   if(res.status===401){await expiredSession();return;}
   if(!res.ok){savedPlan=null;return;}
   const snapshot:RecordedPlan=await res.json();
   if(snapshot.profileRevision>profileRevision){
    savedPlan=null;
    const response=await fetch('/api/profile');
    if(response.status===401){await expiredSession();return;}
    if(!response.ok)throw Error('Unable to refresh household settings');
    const profile:OfflineProfile=await response.json();
    if((profile.revision??0)>profileRevision){
     // Draft fields are separate. Never replace edits in an open form.
     applyProfile(profile);updateClock();completeDays=[];
     await loadHistory();await cacheFeeding();
    }
   }
   if(snapshot.profileRevision===profileRevision)savedPlan=snapshot;
  }catch{savedPlan=null;error='Unable to refresh the plan. Check the connection and household settings.';}
 }
 let recommendation=$derived(recordedPlan?.result??(day?plan({preference,foods,previous:savedPlan?.day===day&&savedPlan.zone===zone&&savedPlan.result.feasible?savedPlan.result.items:undefined,target:savedTarget?.source?savedTarget:null,history:dailyHistory(records,visibleDays,zone,day,7),day,treatLimit:savedLimit,served:today,carryover,elapsedMeals}):null));
 let held=$state<FoodRecord|null>(null);
 let fraction=$state(0);
 let timer:ReturnType<typeof setTimeout>|undefined;
 let armedPointer:number|undefined;
 function clearHold(){clearTimeout(timer);armedPointer=undefined;}
 let startX=0,startY=0,suppress=false;
 let dial:HTMLElement|undefined=$state(undefined);
 let selected=$state(false);
 let ready=$state(false);
 let syncState=$derived(feedingStatus(ready,blocked,queued,offline,reconnecting));
 let heldCount=$state(0);
 const maxEighths=(r:FoodRecord)=>Math.max(0,Math.min(8,Math.floor(8*(r.offered-r.discarded)/r.offered+1e-9)));
 const initialEighths=(r:FoodRecord)=>Math.min(maxEighths(r),r.consumed===null?8:Math.round(8*r.consumed/r.offered));
 function commitPortion(){if(!held||busy||blocked||!ready||fraction>maxEighths(held))return;const r=held;held=null;void mutate({type:'observe',id:r.id,consumed:fraction*r.offered/8});}
 async function refresh(){
  try{
   const base=confirmed,next=await pullLedger(base);
   if(base!==confirmed)return;
   offline=false;
   recovery=false;
   if(next.generation!==base.generation){
    ledger=next;completeDays=[];savedPlan=null;await disableOffline();
   }
   acceptLedger(next);updateClock();
   if(next!==base)await cacheFeeding();
   project(await pending());
   if(!queued){blocked=false;syncError='';}
  }catch(e){
   if(e instanceof SessionExpired){await expiredSession();return;}
   if(e instanceof HistoryDiverged){requireRecovery(e);return;}
   if(e instanceof SyncConflict){syncError='Pending records require review.';return;}
   offline=true;syncError=String(e);
  }
 }
 let trends=$derived(day?historyTrends(records,visibleDays,zone,day):[]);
 async function updateHistory(res:Response){
  if(res.status===401){await expiredSession();return;}
  if(!res.ok)return;
  const dates=await res.json() as string[];
  if(dates.length!==completeDays.length||dates.some((date,i)=>date!==completeDays[i])){
   completeDays=dates;savedPlan=null;
   if(ready)await cacheFeeding();
  }
 }
 async function loadHistory(){
  const response=await fetch('/api/history');
  await updateHistory(response);
  if(response.ok){
   try{await syncCare(response.headers.get('x-petigree-care-version'));}
   catch{error='Care history may be out of date. Reconnect before relying on reminders.';}
  }
 }
 async function markDay(complete:boolean){try{const res=await fetch('/api/history',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({day:historyDay,complete})});if(!res.ok)throw Error('Cannot mark this day');await updateHistory(res);}catch(e){error=String(e);}}
 async function loadSettings(){
  try{
   const cached=await readSnapshot<OfflineProfile>();
   if(cached){
    trustedDevice=true;snapshotExpiry=cached.expires;
    if(!ready&&confirmed.revision===0)confirmed=cached.ledger;
   }
   const epoch=++careEpoch;
   const [profileResponse,careResponse]=await loadHousehold();
   if(endingSession)return;
   if(!profileResponse.ok||!careResponse.ok)throw Error('Unable to load settings');
   applyProfile(await profileResponse.json());
   await applyCare(careResponse,epoch);
   await loadHistory();
   if(endingSession)return;
   await refresh();
   if(endingSession||recovery)return;
   ready=day!=='';
   await cacheFeeding();
  }catch(e){
   if(e instanceof SessionExpired){await expiredSession();return;}
   if(endingSession||recovery)return;
   const cached=await readSnapshot<OfflineProfile>();
   if(!cached){error=String(e);return;}
   trustedDevice=true;snapshotExpiry=cached.expires;offline=true;
   applyProfile(cached.profile);confirmed=cached.ledger;completeDays=cached.completeDays;
   try{project(await pending());}catch{blocked=true;ledger=confirmed;}
   ready=true;updateClock();
  }
 }
 function resetDraft(){draftPreference={...preference};draftRevision=profileRevision;draftName=petName;draftZone=zone;draftWindows=JSON.parse(JSON.stringify(mealWindows));draftFoods=JSON.parse(JSON.stringify(foods));targetSource=savedTarget?.source??'';minEnergy=savedTarget?.min;maxEnergy=savedTarget?.max;treatLimit=savedLimit;}
 function openTab(name:string){if(name==='Settings'&&tab!=='Settings')resetDraft();tab=name;}
 async function saveSettings(){try{const res=await fetch('/api/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({revision:draftRevision,preference:draftPreference,name:draftName,zone:draftZone,foods:draftFoods,mealWindows:draftWindows,target:minEnergy!==undefined&&maxEnergy!==undefined?{min:minEnergy,max:maxEnergy,source:targetSource}:null,treatLimit})});if(res.status===409){await recordPlan();if(draftRevision===profileRevision)error='Settings changed. Reconnect before saving.';return;}if(!res.ok)throw Error('Invalid profile or product configuration');await loadSettings();tab='Feeding';}catch(e){error=String(e);}}
 async function addCare(){if(savingCare||staleCorrection)return;savingCare=true;careEpoch++;try{const entry={id:crypto.randomUUID(),kind:careKind,...(careKind==='observation'?{observation}:{}),at:correction?.at??new Date().toISOString(),...(correction?{supersedes:correction.id,correctionReason}:{}),title:careTitle,notes:careNotes,dueAt:careDue?(correction?.dueAt&&careDue===careMinute(correction.dueAt,zone)?correction.dueAt:dueInstant(careDue,zone)):null,...(repeatDays!==undefined?{repeatDays}:{}),...(careKind==='weight'?{weightKg:Number(careValue)}:careKind==='bcs'?{bcs:Number(careValue)}:{})};
  const send=(ack='')=>fetch('/api/care',{method:'POST',headers:{'content-type':'application/json',...(ack?{'X-Confirm-Record':ack}:{})},body:JSON.stringify(entry)});
  let res=await send();
  if(res.status===409){
   const prior=await res.json();
   if(!window.confirm('Possible duplicate. '+entry.title+' was also recorded at '+new Date(prior.at).toLocaleString(undefined,{timeZone:zone})+' ('+zone+'). Save this separate record?'))return;
   res=await send(prior.id);
  }
  if(!res.ok)throw Error(res.status===409?'A newer record exists. Review before saving again.':'Invalid care entry');
  care=await res.json();careEpoch++;clearCare();
 }catch(e){error=String(e);}finally{savingCare=false;}}
 function completeRecurring(r:Care){
  if(!r.repeatDays||!r.dueAt)return;
  clearCare();careKind=r.kind;careTitle=r.title;careNotes=r.notes;careValue='';
  repeatDays=r.repeatDays;
  careDue=nextReminder(r.dueAt,r.repeatDays,zone);
 }
 async function deliveryFailure(e:unknown){
  if(e instanceof SessionExpired){await expiredSession();return;}
  if(e instanceof HistoryDiverged){requireRecovery(e);return;}
  if(e instanceof SyncConflict){
   blocked=true;
   syncError='Pending record conflicts with server history. Review individual entries before retrying or discarding.';
   await refresh();
   return;
  }
  offline=true;
  syncError=queued?'Record pending; it has not been confirmed by the server.':String(e);
 }
 async function flush(){
  if(endingSession||busy||held||armedPointer!==undefined||pendingReview||blocked||!navigator.onLine)return;
  busy=true;
  reconnecting=offline||!ready||queued>0;
  try{
   if(!ready||offline){
    await loadSettings();
    if(endingSession||!ready||offline||blocked)return;
   }
   const requests=await pending();
   queued=requests.length;
   await drainQueue(requests);
   await refresh();
   if(!endingSession&&!recovery){await loadHistory();await recordPlan();}
  }catch(e){await deliveryFailure(e);}
  finally{busy=false;reconnecting=false;}
 }
 async function retryReviewed(){
  if(!blocked||recovery||busy||!ready||!navigator.onLine)return;
  busy=true;
  try{
   const response=await fetch('/api/ledger');
   if(response.status===401){await expiredSession();return;}
   if(!response.ok)throw Error('Server unavailable. Pending records retained.');
   const base=checkHistory(confirmed,await response.json() as Ledger);
   pendingReview={base,entries:await pending()};
   error='';
  }catch(e){if(e instanceof HistoryDiverged)requireRecovery(e);else error=String(e);}
  finally{busy=false;}
 }
 async function applyPendingReview(discarded:string[]){
  const current=pendingReview;
  if(!current||busy||!navigator.onLine)return;
  busy=true;
  try{
   await withQueueLock(async()=>{
    if(endingSession)return;
    const response=await fetch('/api/ledger');
    if(response.status===401){await expiredSession();return;}
    if(!response.ok)throw Error('Server unavailable. Pending records retained.');
    const latest=checkHistory(current.base,await response.json() as Ledger);
    if(latest.generation!==current.base.generation||latest.revision!==current.base.revision)
     throw Error('Server history changed. Review again.');
    await replaceReviewed(current.entries,latest,discarded);
    pendingReview=null;
    acceptLedger(latest);blocked=false;error='';syncError='';
    project(await pending());
   });
  }catch(e){
   pendingReview=null;
   if(e instanceof HistoryDiverged)requireRecovery(e);else error=String(e);
   return;
  }
  finally{busy=false;}
  await flush();
 }
 async function refreshBlocked(){
  if(endingSession||busy||held||armedPointer!==undefined||pendingReview||!navigator.onLine)return;
  busy=true;
  try{
   if(!ready)await loadSettings();
   else await refresh();
  }finally{busy=false;}
 }
 onMount(()=>{
  device=deviceEvents(event=>{
   if(event==='signed-out'){leaveSession(false);return;}
   trustedDevice=false;snapshotExpiry=0;
   if(offline||!navigator.onLine){ready=false;location.replace('/offline-shell');}
  });
  busy=true;
  void loadSettings().finally(()=>{busy=false;}).then(flush);
  const sync=()=>{if(blocked)void refreshBlocked();else void flush();};
  const stop=watchConnection({
   tick(){
    if(endingSession)return;
    if(ready)updateClock();
    if(trustedDevice&&snapshotExpiry<=Date.now()){
     trustedDevice=false;snapshotExpiry=0;void readSnapshot();
     if(offline||!navigator.onLine){ready=false;location.replace('/offline-shell');return;}
    }
    sync();
   },
   disconnected(){offline=true;reconnecting=false;},
   reconnected(){offline=true;sync();},
   revision(value){if(value>confirmed.revision)sync();}
  });
  return ()=>{
   stop();clearHold();
   device?.close();device=undefined;
  };
 });
 async function mutate(action:Action|undefined=undefined,reverse:string|undefined=undefined){
  if(!ready||busy||blocked||((offline||!navigator.onLine)&&trustedDevice&&snapshotExpiry<=Date.now()))return;busy=true;error='';
  const request:Pending={generation:ledger.generation,eventId:crypto.randomUUID(),at:new Date().toISOString(),expected:ledger.revision,action,reverse};
  try{
   const next=preview(ledger,request);
   await enqueue(request);
   queued++;ledger=next;
   if(navigator.onLine)await drainQueue(await pending());
   else offline=true;
  }catch(e){
   if(queued)await deliveryFailure(e);
   else error=String(e);
  }
  finally{busy=false;}
 }
 function existing(meal:Meal,category:Category){return today.filter(r=>r.meal===meal&&r.food.category===category).at(-1);}
 function tap(meal:Meal,category:Category,extra=false){
  if(suppress){suppress=false;return;}
  if(category==='chase'){treatMeal=meal;treatCount=1;return;}
  if(category==='dry'){dryMeal=meal;return;}
  const r=existing(meal,category);
  if(r&&!extra&&meal!=='bonus'){if(r.finalizedAt){keyboardAdjust(r);return;}const event=[...ledger.events].reverse().find(e=>e.changes.some(c=>c.id===r.id&&c.before===null));if(event)void mutate(undefined,event.id);return;}
  void mutate({type:'serve',id:crypto.randomUUID(),petId:'default',food:(({id,category,kcalPerServing,adequacy,verified})=>({id,category,kcalPerServing,adequacy,verified}))(foods[category]),meal,offered:1});
 }
 function serveTreats(){if(treatMeal===null||!Number.isInteger(treatCount)||treatCount<1||!Number.isSafeInteger(treatCount))return;const {id,category,kcalPerServing,adequacy,verified}=foods.chase;void mutate({type:'serve',id:crypto.randomUUID(),petId:'default',food:{id,category,kcalPerServing,adequacy,verified},meal:treatMeal,offered:treatCount});treatMeal=null;}
 // Keep native scrolling until the hold opens the dial.
 function retainDrag(node:HTMLElement){
  const preventScroll=(event:TouchEvent)=>{if(held&&suppress&&event.cancelable)event.preventDefault();};
  node.addEventListener('touchmove',preventScroll,{passive:false});
  return {destroy:()=>node.removeEventListener('touchmove',preventScroll)};
 }
 function down(e:PointerEvent,r:FoodRecord|undefined){
  suppress=false;if(!r||busy||blocked||!ready||e.button!==0||!e.isPrimary)return;
  clearHold();armedPointer=e.pointerId;
  startX=e.clientX;startY=e.clientY;selected=false;previousAngle=null;
  const target=e.currentTarget as HTMLElement;
  timer=setTimeout(()=>{if(armedPointer!==e.pointerId||busy||blocked||!target.isConnected){clearHold();return;}try{target.setPointerCapture(e.pointerId);}catch{clearHold();return;}suppress=true;heldCount=r.consumed??r.offered;held=r;fraction=initialEighths(r);},400);
 }
 function move(e:PointerEvent){
  if(e.pointerId!==armedPointer)return;
  if(!held){if(Math.hypot(e.clientX-startX,e.clientY-startY)>12)clearHold();return;}
  if(held.food.category==='chase'){
   const delta=Math.trunc((startY-e.clientY)/12);
   heldCount=Math.max(0,Math.min(held.offered-held.discarded,(held.consumed??held.offered)+delta));
   selected=heldCount!==(held.consumed??held.offered);
   return;
  }
  if(!dial)return;
  const ring=dial.querySelector('svg');if(!ring)return;
  const b=ring.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
  if(Math.hypot(x,y)<25)return;
  const angle=(Math.atan2(x,-y)+2*Math.PI)%(2*Math.PI);
  if(previousAngle===null){ringPosition=angle/(2*Math.PI)*8;if(ringPosition<.5&&fraction>=6)ringPosition=8;}else{ringPosition=adjustRing(ringPosition,previousAngle,angle);}
  previousAngle=angle;fraction=Math.min(maxEighths(held),snapRing(ringPosition));selected=true;
 }
 function up(e:PointerEvent){if(e.pointerId!==armedPointer)return;clearHold();if(held){const r=held;if(r.food.category==='chase'){
   if(selected){held=null;void mutate({type:'observe',id:r.id,consumed:heldCount});}
   return;
  }if(selected)commitPortion();else held=null;}}
 function cancel(){clearHold();held=null;suppress=true;}
 function leave(e:PointerEvent){if(!held&&armedPointer===e.pointerId)clearHold();}
 function focusPanel(node:HTMLElement){
  return containFocus(node,()=>{
   clearHold();dryMeal=null;treatMeal=null;held=null;suppress=false;
  },()=>!!held&&suppress);
 }
 function keyboardAdjust(r:FoodRecord){
  if(busy||blocked||!ready)return;
  clearHold();suppress=false;
  if(r.finalizedAt&&!window.confirm('Correct finalized '+foodLabels[r.food.category]+' from '+new Date(r.servedAt).toLocaleString(undefined,{timeZone:zone})+'? The original record stays in history.'))return;
  heldCount=r.consumed??r.offered;held=r;fraction=initialEighths(r);selected=false;}
</script>
<svelte:head><title>Petigree</title></svelte:head>
<main onfocusin={revealFocus}>
 <p id="adjustment-keyboard-help" class="sr-only">Use Shift+F10 or the Journal to adjust consumption without holding.</p>
 <header><CatSprite/><h1>Petigree <small>{petName}</small></h1><span>{day}</span></header>
 <div class="sync" class:attention={blocked} role="status" aria-atomic="true">Feeding · <b>{syncState}</b></div>
 {#if offline}<p role="status">Offline. Feeding changes are pending until server confirmation. Care documents and settings require a connection.</p>{/if}
 {#if syncError}<p role="alert">{syncError}</p>{/if}
 {#if error}<p role="alert">{error}</p>{/if}
 {#if queued&&!recovery}<section role="status">{queued} pending record(s). {#if blocked}<button disabled={busy||!!pendingReview} onclick={retryReviewed}>Review pending entries</button>{:else}<button onclick={flush} disabled={busy}>Retry sync</button>{/if}</section>{/if}
 {#if pendingReview}<PendingReview base={pendingReview.base} entries={pendingReview.entries} {busy} {zone} onApply={applyPendingReview} onCancel={()=>{pendingReview=null;}}/>{/if}
 {#if tab==='Feeding'}
 {#if ready}<FeedingRecap {records} {day} {zone}/>{/if}
 <section class="summary"><div><small>Observed</small><strong>{totals.observed.toFixed(1)}</strong></div><div><small>Assumed</small><strong>{totals.assumed.toFixed(1)}</strong></div><div><small>Available</small><strong>{(totals.outstanding+priorDry.outstanding).toFixed(1)}</strong></div><p>kcal · {totals.unknownEnergyCount+priorDry.unknownEnergyCount} unknown-energy servings</p>
 {#if carryover.length}<p>Available includes {priorDry.outstanding.toFixed(1)} known kcal of dry food carried over from earlier days.{priorDry.unknownEnergyCount?' Some carryover energy is unknown.':''}</p>{/if}</section>
 {#if recommendation}<section><h2>Remaining-day plan reference</h2><p>{recommendation.kcal===null?'Energy unavailable':recommendation.kcal.toFixed(1)+' kcal'} · {recommendation.feasible?'Within configured objectives':'Review needed'}</p><small>Projected full-day energy including reserved prior servings. Not a prescribed allowance.</small>{#if recordedPlan}<small>Recorded plan: {new Date(recordedPlan.createdAt).toLocaleString()}</small>{:else}<small>Local preview; not yet recorded.</small>{/if}{#each recommendation.reasons as reason}<p>{reason}</p>{/each}</section>{/if}
 {#each meals as meal}
 <section><h2>{names[meal]}</h2>{#if meal!=='bonus'}<small>{mealWindows[meal].start} to {mealWindows[meal].end}</small>{/if}<div class="foods">
 {#each allowedCategories[meal] as category}
 {@const r=existing(meal,category)}
 {@const suggested=recommendation?.items.find(i=>i.meal===meal&&i.category===category)}
 <button class:ghost={!r} class="food" disabled={!ready||busy||blocked} onclick={()=>tap(meal,category)} use:retainDrag onpointerdown={e=>down(e,r)} onpointermove={move} onpointerup={up} onpointercancel={cancel} onpointerleave={leave} oncontextmenu={e=>{e.preventDefault();if(r&&!held)keyboardAdjust(r);}} onkeydown={e=>{if(r&&(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))){e.preventDefault();keyboardAdjust(r);}}} aria-keyshortcuts={r?'Shift+F10':undefined} aria-describedby={r?'adjustment-keyboard-help':undefined} aria-label={foodLabels[category]+(r?' served; hold to adjust':' serve')}>
 <span class="sprite"><FoodSprite {category}/></span><span>{foodLabels[category]}</span>{#if category==='dry'}<small>{foods.dry.servingUnit}</small>{/if}<small>{r?r.consumed===null?'Served':r.confidence==='assumed'?'Assumed full':Math.round(r.consumed/r.offered*100)+'% observed':suggested?'Suggested '+suggested.quantity:'Optional'}</small>
 </button>
 {/each}
 </div>
 {#if meal!=='bonus'&&existing(meal,'pate')}
 <button disabled={!ready||busy||blocked} onclick={()=>{suppress=false;tap(meal,'pate',true);}}>Add another Paté</button>
 {/if}
 </section>
 {/each}
 {#each records.filter(r=>!r.finalizedAt&&localDay(r.servedAt,zone)!==day) as r}
 <section><h2>Outstanding from earlier</h2><button onclick={()=>keyboardAdjust(r)}>{foodLabels[r.food.category]} · {localDay(r.servedAt,zone)}</button></section>
 {/each}
 {:else if tab==='Journal'}
 <section><h2>Daily diary</h2>
 <label>Diary date <input type="date" value={diaryDate||day} onchange={e=>diaryDate=e.currentTarget.value}/></label>
 <small>{zone} · Feeding changes and current care entries{offline?' · Care may be unavailable offline':''}</small>
 {#each diary(ledger,care,zone,diaryDate||day) as entry}
 <p><time datetime={entry.at}>{new Date(entry.at).toLocaleTimeString(undefined,{timeZone:zone})}</time> · {entry.title}
 {#each entry.details as line}<small>{line}</small>{/each}</p>
 {:else}<p>No entries recorded for this date.</p>{/each}
 </section>
 {#each reviewPrompts(care) as prompt}<p>{prompt}</p>{/each}
 <JournalSummary {care} {day} {zone} {offline}/>
 <section><h2>Nutrition trends</h2><label>Past log date<input type="date" bind:value={historyDay}/></label><button disabled={!historyDay||historyDay>=day} onclick={()=>markDay(true)}>Mark complete</button><button disabled={!visibleDays.includes(historyDay)} onclick={()=>markDay(false)}>Clear completeness</button><small>Mark only days with complete feeding records. Unknown or assumed consumption is excluded from reliable trends.</small>{#each trends as t}<p>{describePeriod(t)}</p>{/each}</section>
 <section><h2>Feeding history</h2>
 <label>Serving date <input type="date" value={servingDate} onchange={e=>{servingDate=e.currentTarget.value;requestedPage=0;}}/></label>
 {#if servingDate}<button onclick={()=>{servingDate='';requestedPage=0;}}>Show all dates</button>{/if}
 <small>Serving times use {zone}. Reverse and redo apply to the latest change across all dates.</small>
 <button disabled={busy||blocked||!undoTarget(ledger)} onclick={()=>void mutate(undefined,undoTarget(ledger))}>Reverse latest change</button><button disabled={busy||blocked||!redoTarget(ledger)} onclick={()=>void mutate(undefined,redoTarget(ledger))}>Redo change</button>
 {#if visibleHistory.last>0}
  <div class="history-pages">
   <button disabled={!visibleHistory.index} onclick={()=>requestedPage=visibleHistory.index-1}>Newer</button>
   <span role="status">{visibleHistory.start+1} to {visibleHistory.start+visibleHistory.items.length} of {historyRows.length}</span>
   <button disabled={visibleHistory.index===visibleHistory.last} onclick={()=>requestedPage=visibleHistory.index+1}>Older</button>
  </div>
 {/if}
 {#each visibleHistory.items as r (r.id)}<p><button disabled={!ready||busy||blocked} use:retainDrag onpointerdown={e=>down(e,r)} onpointermove={move} onpointerup={up} onpointercancel={cancel} onpointerleave={leave}
 oncontextmenu={e=>e.preventDefault()} onclick={e=>{if(e.detail&&suppress){suppress=false;return;}keyboardAdjust(r);}}>
 {r.finalizedAt?'Finalized · Hold to correct or activate for options · ':''}{new Date(r.servedAt).toLocaleString(undefined,{timeZone:zone})} · {foodLabels[r.food.category]} · {r.consumed===null?'unknown':r.consumed+' / '+r.offered}</button></p>{:else}<p>No servings recorded for this selection.</p>{/each}</section>
 {:else if tab==='Care'}
 <section><h2>Upcoming care</h2>{#each [...care].filter(r=>r.dueAt&& !care.some(n=>n.id!==r.id&&n.kind===r.kind&&n.title===r.title&&Date.parse(n.at)>Date.parse(r.at))).sort((a,b)=>(a.dueAt??'').localeCompare(b.dueAt??'')) as r}<p><strong>{r.title}</strong><small>{r.dueAt&&Date.parse(r.dueAt)<Date.now()?'Overdue':'Due'} · {r.dueAt?new Date(r.dueAt).toLocaleString(undefined,{timeZone:zone}):''}</small>{#if r.repeatDays}<small>Repeats every {r.repeatDays} days</small><button onclick={()=>completeRecurring(r)}>Prepare next completed occurrence</button>{/if}</p>{:else}<p>No scheduled care entries.</p>{/each}</section>
 <section><h2>Care history</h2>{#each [...care].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)) as r}<p><strong>{r.title}</strong><small>{new Date(r.at).toLocaleString(undefined,{timeZone:zone})} · {r.kind}{r.weightKg?' · '+r.weightKg+' kg':''}{r.bcs?' · BCS '+r.bcs+'/9':''}</small>{r.notes}{#each observationLines(r.observation) as detail}<small>{detail}</small>{/each}{#if r.correctionReason}<small>Corrected: {r.correctionReason}</small>{/if}<button onclick={()=>editCare(r)}>Correct record</button>{#if r.dueAt}<small>Due {new Date(r.dueAt).toLocaleString()}</small>{/if}</p>{/each}</section>
 <section><h2>Private care documents</h2>{#each attachments as a}<p><a href={'/api/attachments/'+a.id}>{a.name}</a><small>{care.find(r=>r.id===a.careId)?.title??'Historical care record'} · {Math.ceil(a.size/1024)} KiB</small><button onclick={()=>{deleting=a.id;deleteReason='';}}>Delete document</button>{#if deleting===a.id}<label>Deletion reason<input bind:value={deleteReason} maxlength="1000"/></label><small>Removes the active copy. Existing backups may retain it.</small><button disabled={!deleteReason.trim()} onclick={()=>void removeDocument(a.id)}>Confirm deletion</button><button onclick={()=>{deleting=null;}}>Cancel</button>{/if}</p>{:else}<p>No documents attached.</p>{/each}<form onsubmit={e=>{e.preventDefault();void uploadAttachment();}}><label>Care record<select required bind:value={attachmentCare}><option value="">Choose record</option>{#each care as r}<option value={r.id}>{r.title} · {new Date(r.at).toLocaleDateString()}</option>{/each}</select></label><label>Document (PDF, PNG, JPEG; up to 5 MiB)<input type="file" accept=".pdf,.png,.jpg,.jpeg" bind:files={attachmentFiles} required/></label><button type="submit" disabled={uploading||!attachmentCare||!attachmentFiles?.length}>Upload document</button></form></section>
 <section><h2>{correction?'Correct care record':'Record care'}</h2>{#if careKind==='medication'}<p>Record only an actual administration. Use the prescribed instructions for reminders. Review the next due date before saving. Corrections change the log only.</p>{/if}<form onsubmit={e=>{e.preventDefault();void addCare();}}><label>Type<select bind:value={careKind} disabled={correction!==null}>{#each ['grooming','weight','bcs','medication','vaccination','vet','observation'] as kind}<option value={kind}>{kind}</option>{/each}</select></label><label>Title<input required bind:value={careTitle}/></label>{#if careKind==='weight'||careKind==='bcs'}<label>{careKind==='weight'?'Weight (kg)':'Body condition (1–9)'}<input required inputmode="decimal" bind:value={careValue}/></label>{/if}{#if careKind==='observation'}
 <fieldset><legend>Optional observations</legend>
 {#each keys as key}
 <label>{key==='participation'?'Meal participation':key[0].toUpperCase()+key.slice(1)}
 <select bind:value={observation[key]}><option value={undefined}>Not recorded</option>
 {#each options[key] as choice}<option value={choice}>{choice}</option>{/each}</select></label>
 {/each}
 <label>Estimated moisture from food (mL, excludes drinking water)<input type="number" min="0" step="any" bind:value={observation.foodWaterMl}/></label>
 </fieldset>{/if}<label>Notes<textarea bind:value={careNotes}></textarea></label><label>Next due in {zone} (optional)<input type="datetime-local" bind:value={careDue}/></label><label>Repeat interval in days (optional)<input type="number" min="1" max="3650" step="1" bind:value={repeatDays}/></label>{#if correction}<label>Correction reason<input required bind:value={correctionReason}/></label><button type="button" onclick={clearCare}>Cancel correction</button>{/if}{#if staleCorrection}<p role="alert">This record was corrected or removed on another device. Cancel this correction and review the latest care history.</p>{/if}<button type="submit" disabled={savingCare||staleCorrection}>{correction?'Save correction':'Record'}</button></form></section>
 {:else if draftFoods}<section><h2>Settings</h2>
 {#if draftRevision!==profileRevision}
  <p role="status">Household settings changed on another device. Your draft is still here. Review your edits before loading the latest settings.</p>
  <button onclick={resetDraft}>Discard draft and load latest settings</button>
 {/if}
 <form onsubmit={e=>{e.preventDefault();void saveSettings();}}><label>Pet name<input required bind:value={draftName}/></label><label>Timezone<input required bind:value={draftZone}/></label><details class="settings-block"><summary>Meal windows</summary><fieldset><legend>Meal windows</legend><small>Informational only; logging is always available.</small>{#each scheduledMeals as meal}<label>{names[meal]} start<input type="time" required bind:value={draftWindows[meal].start}/></label><label>{names[meal]} end<input type="time" required bind:value={draftWindows[meal].end}/></label>{/each}</fieldset></details><details class="settings-block"><summary>Nutrition and planning</summary><fieldset><legend>Owner/veterinarian established daily energy reference</legend><small>Leave blank to disable numerical planning.</small><label>Minimum kcal<input type="number" min="1" bind:value={minEnergy}/></label><label>Maximum kcal<input type="number" min="1" bind:value={maxEnergy}/></label><label>Reference source (owner or veterinarian, date and rationale)<input bind:value={targetSource} maxlength="1000"/></label></fieldset><fieldset><legend>Planning preferences</legend>
 <small>Optional. These choices do not change the reference range. Clear preferred energy when disabling planning.</small>
 <label>Preferred daily kcal<input type="number" step="any" min={minEnergy??1} max={maxEnergy} bind:value={draftPreference.kcal}/></label>
 <label>Preferred food for moisture at equal energy<select bind:value={draftPreference.moistureChoice}><option value={undefined}>No preference</option><option value="pate">Paté</option><option value="lickable">Licky</option></select></label>
 <small>Based on your label review. This does not estimate water intake.</small>
 <label>Daily treat planning limit<input type="number" min="2" max="50" bind:value={treatLimit}/></label></fieldset></details>
 {#each categories as category}
 <details class="settings-block"><summary>{foodLabels[category]} · {draftFoods[category].verified?'Verified':'Review label'}</summary>
 <fieldset><legend>{foodLabels[category]}</legend><label>Product name<input required bind:value={draftFoods[category].name} oninput={()=>{if(draftFoods)draftFoods[category].verified=false;}}/></label><label>Serving unit<input required bind:value={draftFoods[category].servingUnit} oninput={()=>{if(draftFoods)draftFoods[category].verified=false;}}/></label><ProductDetails bind:food={draftFoods[category]}/><label>Energy per unit (kcal)<input readonly={!!draftFoods[category].sampleCount&&!!draftFoods[category].kcalPerKg} type="number" min="0" step="any" value={draftFoods[category].kcalPerServing??''} oninput={e=>{if(!draftFoods)return;draftFoods[category].kcalPerServing=e.currentTarget.value===''?null:Number(e.currentTarget.value);draftFoods[category].verified=false;}}/></label><label>Adequacy<select bind:value={draftFoods[category].adequacy} onchange={()=>{if(draftFoods)draftFoods[category].verified=false;}}><option value="unknown">Unknown</option><option value="complete">Complete</option><option value="supplemental">Supplemental</option></select></label><label>Source<input bind:value={draftFoods[category].source} oninput={()=>{if(draftFoods)draftFoods[category].verified=false;}}/></label><label><input type="checkbox" bind:checked={draftFoods[category].verified}/> Verified against label</label></fieldset></details>{/each}<button disabled={draftRevision!==profileRevision} type="submit">Save settings</button></form><p><a href="/api/export">Export records (JSON)</a> · <a href="/api/export/csv">Export feeding (CSV)</a> · <a href="/report">Printable care report</a> · <a href="/report/emergency">Emergency summary</a></p><button disabled={busy||queued>0} onclick={signOut}>Sign out</button><small>Sync pending entries before signing out.</small><h3>Offline restart on this device</h3><small>Opt in only on a trusted private tablet. A local copy of feeding history and product settings is readable without network authentication for up to 12 hours. Care documents and credentials are not stored.</small>{#if trustedDevice}<button disabled={busy} onclick={()=>void changeTrust(disableOffline)}>Remove local feeding copy</button>{:else}<button disabled={busy||offline||!ready} onclick={()=>void enableOffline()}>Enable offline restart</button>{/if}</section>
 <FeedingRetention unavailable={offline||!ready||queued>0||blocked} afterDelete={async()=>{await disableOffline();savedPlan=null;completeDays=[];await refresh();await loadHistory();}}/>
 <Retention {zone} afterDelete={()=>{clearCare();care=[];attachments=[];attachmentCare='';attachmentFiles=undefined;deleting=null;deleteReason='';void loadSettings();}}/>{/if}
 <nav aria-label="Main navigation">{#each ['Feeding','Journal','Care','Settings'] as name}<button aria-current={tab===name?"page":undefined} class:active={tab===name} onclick={()=>openTab(name)}>{name}</button>{/each}</nav>
</main>
{#if dryMeal!==null}<div class="overlay" role="dialog" aria-modal="true" aria-label="Dry food serving"><div use:focusPanel class="dial" role="group" aria-label="Dry food serving"><h2>Dry food</h2><p>{openDry.length} unreconciled serving(s)</p><button onclick={()=>serveDry('top-up')}>Add top-up</button><button disabled={openDry.length>0} onclick={()=>serveDry('replace')}>Replace reconciled food</button>{#if openDry.length}<p>Reconcile remaining food before replacement.</p>{#each openDry as r}<button onclick={()=>{dryMeal=null;keyboardAdjust(r);}}>Reconcile {new Date(r.servedAt).toLocaleString()}</button>{/each}{/if}<button onclick={()=>dryMeal=null}>Cancel</button></div></div>{/if}
{#if treatMeal!==null}<div class="overlay" role="dialog" aria-modal="true" aria-label="Treat count"><div use:focusPanel class="dial" role="group" aria-label="Treat count"><h2>Record treats</h2><label>Pieces (whole count)<input type="number" min="1" step="1" bind:value={treatCount}/></label><button onclick={serveTreats} disabled={!Number.isInteger(treatCount)||treatCount<1||!Number.isSafeInteger(treatCount)||busy}>Record</button><button onclick={()=>treatMeal=null}>Cancel</button></div></div>{/if}
{#if held}
 <div class="overlay" role="dialog" aria-modal="true" aria-label="Adjust recorded consumption"><div use:focusPanel class="dial" bind:this={dial} role="group" aria-label="Consumption adjustment">
 <h2>{foodLabels[held.food.category]}</h2><small>{held.offered} offered · {held.consumed===null?'Consumption unknown':held.consumed+' previously recorded'}{held.discarded?' · '+held.discarded+' discarded':''}</small>
 {#if held.food.category==='chase'}<small>Drag up or down to adjust by whole pieces.</small><label>Observed pieces<input type="number" min="0" max={held.offered-held.discarded} step="1" bind:value={heldCount}/></label><button disabled={!Number.isInteger(heldCount)||heldCount<0||heldCount>held.offered-held.discarded} onclick={()=>{const r=held;if(r){held=null;void mutate({type:'observe',id:r.id,consumed:heldCount});}}}>Record observed count</button>{:else}<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="82" fill="none" stroke="#43515e" stroke-width="16"/><circle cx="100" cy="100" r="82" fill="none" stroke="#9ebba0" stroke-width="16" pathLength="8" stroke-dasharray={fraction+' 8'} transform="rotate(-90 100 100)"/><text x="100" y="106" text-anchor="middle" fill="#efdfbb" font-size="25">{fraction}/8</text></svg>
 <p id="portion-keyboard-help">Select the observed portion, then activate Record observed portion. Close or Escape cancels.</p><label>Accessible portion adjustment<input type="range" min="0" max={maxEighths(held)} step="1" bind:value={fraction} aria-valuetext={fraction+' of 8 eighths, '+(fraction*12.5)+' percent'} aria-describedby="portion-keyboard-help" /></label><button disabled={busy||blocked||!ready||fraction>maxEighths(held)} onclick={commitPortion}>Record observed portion</button>{/if}<button onclick={cancel}>Close</button>{#if !held.finalizedAt||(held.food.category!=='chase'&&(held.unresolved>0||held.confidence==='assumed'))}<button onclick={()=>{const r=held;if(r){held=null;void mutate({type:'remove',id:r.id,consumed:null});}}}>Remove, consumption unknown</button><button onclick={()=>{const r=held;if(r){held=null;void mutate({type:'remove',id:r.id,consumed:r.offered*fraction/8});}}} disabled={held.food.category==='chase'||held.offered*fraction/8+held.discarded>held.offered}>Remove, record selected portion</button>{/if}
 </div></div>
{/if}
<style>
 .settings-block{border:1px solid #667d89;border-radius:8px;background:#24313f;padding:0 10px}
 .history-pages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:10px 0;flex-wrap:wrap}
 .settings-block>summary{padding:14px 0;cursor:pointer;color:#ffda9a;font-weight:600}
 .settings-block[open]{padding-bottom:10px}

 :global(body){margin:0;background:#202934;color:#e8d8bb;font-family:system-ui,sans-serif}main{max-width:720px;margin:auto;padding:16px 16px 90px}header{display:flex;align-items:center;justify-content:space-between}h1{font-size:1.8rem}h2{font-size:1.1rem;margin:0 0 10px}section{background:#2d3945;border-radius:12px;margin:10px 0;padding:14px}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.summary p{grid-column:1/-1;margin:0}strong,small{display:block}strong{font-size:1.6rem}.foods{display:flex;gap:8px;flex-wrap:wrap}button{font:inherit;color:inherit;background:#384755;border:1px solid #526370;border-radius:10px;padding:12px;min-height:48px;cursor:pointer}.food{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;touch-action:pan-y;user-select:none}.sprite{font-size:2.4rem;color:#c7aa80}.ghost .sprite{opacity:.3}nav{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:center;gap:6px;background:#202934;padding:12px}nav button.active{background:#536b60}.overlay{position:fixed;inset:0;display:grid;place-items:center;background:#0008;pointer-events:auto}.dial{background:#283643;border-radius:24px;padding:16px;width:220px;pointer-events:auto}.dial svg{width:100%}.dial input{width:100%}
form{display:grid;gap:12px}label{display:grid;gap:4px}input,select,textarea{font:inherit;padding:8px;border-radius:6px;border:1px solid #71818d;background:#202934;color:inherit}fieldset{display:grid;gap:8px;border:1px solid #71818d;border-radius:8px}a{color:#b4d4eb}

 :global(html){scroll-padding-bottom:100px;color-scheme:dark}
 :global(body){background:#17222e;color:#f4e8d5;line-height:1.45;overflow-wrap:anywhere}
 main :global(*){box-sizing:border-box;min-width:0}
 header{justify-content:start;gap:12px;padding:4px 0 12px}
 .sync{color:#a5d9c5;font-size:.9rem}
 .sync.attention{color:#ffe194}
 header span{margin-left:auto;font:14px monospace;flex:none;color:#adccce}
 h1,h2,legend,.summary strong{font-family:ui-monospace,monospace;color:#ffd597}
 h1{margin:0;line-height:1.15;letter-spacing:.03em}
 h1 small{font:500 16px system-ui;letter-spacing:normal;color:#cae6dc}
 h2{letter-spacing:.015em}
 section{border:1px solid #415361;border-top:3px solid #516574;box-shadow:0 4px #101a24;background:#263747;margin:14px 0;border-radius:5px}
 section p{margin:.65em 0}
 small{color:#d0dee6;font-size:.9rem}
 .summary{border-color:#628b80;background:#254044}
 .summary strong{font-variant-numeric:tabular-nums}
 .summary p{font-size:.9rem}
 .foods{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
 .food{padding:8px 2px;gap:2px}
 .food small{font-size:.8rem}
 .ghost .sprite{opacity:.68}
 .food:not(.ghost){border-color:#9cd6c0;background:#305156}
 button{border-radius:5px;box-shadow:inset 0 -3px #0003;border-color:#70869a}
 button:hover:not(:disabled):not(.active){background:#485f70}
 button:disabled{cursor:default;color:#b8bec4;background:#303b47}
 button:active:not(:disabled){box-shadow:inset 0 3px #0004}
 nav{gap:5px;background:#17222efc;border-top:2px solid #465b6b;padding:9px 6px calc(9px + env(safe-area-inset-bottom))}
 nav button{flex:1;max-width:176px;padding:6px 1px}
 nav button.active{background:#a5d9c5;color:#142e33;border-color:#bfecd9;font-weight:700}
 :global(html){scroll-padding-bottom:calc(84px + env(safe-area-inset-bottom))}
 main :global(:focus-visible){outline:3px solid #ffe29f;outline-offset:2px}
 main :global(input),main :global(select),main :global(textarea){min-width:0;max-width:100%;min-height:44px;font:inherit;color:inherit;background:#172636;border:1px solid #8293a1;padding:8px;border-radius:4px}
 main :global(input[type=checkbox]){min-height:22px;width:22px;accent-color:#a5d9c5}
 main :global(summary){cursor:pointer;color:#b8e6df;padding:10px 0}
 main :global(fieldset){min-inline-size:0;margin:0;padding:10px}
 .dial{box-sizing:border-box;width:min(340px,calc(100vw - 24px));max-height:calc(100dvh - 32px);overflow:auto;overscroll-behavior:contain}
 .dial svg{display:block;width:clamp(136px,25dvh,190px);max-width:100%;margin:4px auto}
 .dial p{margin:6px 0;font-size:.9rem}
 .dial h2{margin-bottom:4px}
 .dial input{box-sizing:border-box}
 .dial :global(:focus-visible){outline:3px solid #ffe29f;outline-offset:2px}
 .dial button{margin-top:4px;width:100%;padding:8px;min-height:48px}
 .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 @media(max-width:460px){
 main{padding:10px 10px 100px}
 section{padding:10px}
 header{gap:6px}
 h1{font-size:1.4rem}
 .foods{gap:5px}
 nav button,.food{font-size:.9rem}
 .summary small{font-size:.78rem}
 }
</style>
