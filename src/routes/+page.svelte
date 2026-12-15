<script lang="ts">
 import {onMount} from 'svelte';
 import {emptyLedger,foodLabels,type Ledger,type FoodRecord,type Action} from '$lib/domain/feeding';
 import {allowedCategories,summarize,type Category,type Meal,type FoodVersion} from '$lib/domain/nutrition';
 import {localDay} from '$lib/domain/calendar';
 let ledger:Ledger=$state(emptyLedger());
 let tab=$state('Feeding');
 let error=$state('');
 let busy=$state(false);
 let day=$state('');
 const zone='America/New_York';
 const meals:Meal[]=['breakfast','lunch','dinner','fourth','bonus'];
 const names:Record<Meal,string>={breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',fourth:'Fourth Meal',bonus:'Bonus'};
 const categories:Category[]=['pate','dry','chase','lickable'];
 const glyph:Record<Category,string>={pate:'▤',dry:'◒',chase:'✦',lickable:'▯'};
 let foods:Record<Category,FoodVersion>=$state(Object.fromEntries(categories.map(category=>[category,{id:category+'-unconfigured',category,kcalPerServing:null,adequacy:'unknown',verified:false}])) as Record<Category,FoodVersion>);
 let records=$derived(Object.values(ledger.records));
 let today=$derived(records.filter(r=>localDay(r.servedAt,zone)===day));
 let totals=$derived(summarize(today));
 let held=$state<FoodRecord|null>(null);
 let fraction=$state(0);
 let timer:ReturnType<typeof setTimeout>|undefined;
 let startX=0,startY=0,suppress=false;
 let dial:HTMLElement;
 let selected=$state(false);
 async function refresh(){try{const res=await fetch('/api/ledger');if(!res.ok)throw Error('Connection unavailable');const next=await res.json() as Ledger;if(next.revision>=ledger.revision)ledger=next;day=localDay(new Date().toISOString(),zone);}catch(e){error=String(e);}}
 onMount(()=>{void refresh();const t=setInterval(()=>{if(!busy&&!held)void refresh();},5000);return()=>{clearInterval(t);clearTimeout(timer);};});
 async function mutate(action?:Action,reverse?:string){
  if(busy)return;busy=true;error='';
  const request={eventId:crypto.randomUUID(),at:new Date().toISOString(),expected:ledger.revision,action,reverse};
  try{const res=await fetch('/api/ledger',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});const body=await res.json();if(!res.ok)throw Error(body.error||'Request failed');ledger=body;}
  catch(e){error=String(e);await refresh();}finally{busy=false;}
 }
 function existing(meal:Meal,category:Category){return today.filter(r=>r.meal===meal&&r.food.category===category).at(-1);}
 function tap(meal:Meal,category:Category){
  if(suppress){suppress=false;return;}
  const r=existing(meal,category);
  if(r&&meal!=='bonus'&&category!=='chase'){const event=[...ledger.events].reverse().find(e=>e.changes.some(c=>c.id===r.id&&c.before===null));if(event)void mutate(undefined,event.id);return;}
  void mutate({type:'serve',id:crypto.randomUUID(),petId:'default',food:{...foods[category]},meal,offered:1,...(category==='dry'?{dryMode:'top-up' as const}:{})});
 }
 function down(e:PointerEvent,r:FoodRecord|undefined){
  suppress=false;if(!r||busy||e.button!==0)return;
  startX=e.clientX;startY=e.clientY;selected=false;
  const target=e.currentTarget as HTMLElement;
  timer=setTimeout(()=>{suppress=true;held=r;fraction=r.consumed===null?8:Math.round(8*r.consumed/r.offered);target.setPointerCapture(e.pointerId);},400);
 }
 function move(e:PointerEvent){
  if(!held){if(Math.hypot(e.clientX-startX,e.clientY-startY)>12)clearTimeout(timer);return;}
  if(!dial)return;
  const b=dial.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
  if(Math.hypot(x,y)<25)return;
  const angle=(Math.atan2(x,-y)+2*Math.PI)%(2*Math.PI);
  const candidate=Math.round(angle/(2*Math.PI)*8);
  fraction=candidate===0&&fraction>=6?8:candidate;selected=true;
 }
 function up(){clearTimeout(timer);if(held){const r=held;held=null;if(selected)void mutate({type:'observe',id:r.id,consumed:r.food.category==='chase'?Math.round(fraction*r.offered/8):fraction*r.offered/8});}}
 function cancel(){clearTimeout(timer);held=null;suppress=true;}
 function keyboardAdjust(r:FoodRecord){held=r;fraction=r.consumed===null?8:Math.round(r.consumed/r.offered*8);selected=false;}
</script>
<svelte:head><title>Petigree</title></svelte:head>
<main>
 <header><h1>Petigree</h1><span>{day}</span></header>
 {#if error}<p role="alert">{error}</p>{/if}
 {#if tab==='Feeding'}
 <section class="summary"><div><small>Observed</small><strong>{totals.observed.toFixed(1)}</strong></div><div><small>Assumed</small><strong>{totals.assumed.toFixed(1)}</strong></div><div><small>Available</small><strong>{totals.outstanding.toFixed(1)}</strong></div><p>kcal · {totals.unknownEnergyCount} unknown-energy servings</p></section>
 {#each meals as meal}
 <section><h2>{names[meal]}</h2><div class="foods">
 {#each allowedCategories[meal] as category}
 {@const r=existing(meal,category)}
 <button class:ghost={!r} class="food" disabled={busy} onclick={()=>tap(meal,category)} onpointerdown={e=>down(e,r)} onpointermove={move} onpointerup={up} onpointercancel={cancel} oncontextmenu={e=>{e.preventDefault();if(r&&!held)keyboardAdjust(r);}} aria-label={foodLabels[category]+(r?' served; hold to adjust':' serve')}>
 <span class="sprite">{glyph[category]}</span><span>{foodLabels[category]}</span><small>{r?r.consumed===null?'Served':r.confidence==='assumed'?'Assumed full':Math.round(r.consumed/r.offered*100)+'% observed':'Planned'}</small>
 </button>
 {/each}
 </div></section>
 {/each}
 {#each records.filter(r=>!r.finalizedAt&&localDay(r.servedAt,zone)!==day) as r}
 <section><h2>Outstanding from earlier</h2><button onclick={()=>keyboardAdjust(r)}>{foodLabels[r.food.category]} · {localDay(r.servedAt,zone)}</button></section>
 {/each}
 {:else if tab==='Journal'}
 <section><h2>Feeding history</h2>{#each [...records].sort((a,b)=>b.servedAt.localeCompare(a.servedAt)) as r}<p><button onclick={()=>keyboardAdjust(r)}>{new Date(r.servedAt).toLocaleString()} · {foodLabels[r.food.category]} · {r.consumed===null?'unknown':r.consumed+' / '+r.offered}</button></p>{/each}</section>
 {:else if tab==='Care'}<section><h2>Care</h2><p>Care records are not implemented yet.</p></section>
 {:else}<section><h2>Settings</h2><p>Product configuration is not implemented yet. Unknown nutritional values are not used for recommendations.</p></section>{/if}
 <nav aria-label="Main navigation">{#each ['Feeding','Journal','Care','Settings'] as name}<button class:active={tab===name} onclick={()=>tab=name}>{name}</button>{/each}</nav>
</main>
{#if held}
 <div class="overlay" role="presentation"><div class="dial" bind:this={dial} role="group" aria-label="Consumption adjustment">
 <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="82" fill="none" stroke="#43515e" stroke-width="16"/><circle cx="100" cy="100" r="82" fill="none" stroke="#9ebba0" stroke-width="16" pathLength="8" stroke-dasharray={fraction+' 8'} transform="rotate(-90 100 100)"/><text x="100" y="106" text-anchor="middle" fill="#efdfbb" font-size="25">{fraction}/8</text></svg>
 <label>Accessible portion adjustment<input type="range" min="0" max="8" step="1" bind:value={fraction} onchange={()=>{selected=true;up();}} /></label><button onclick={cancel}>Close</button>
 </div></div>
{/if}
<style>
 :global(body){margin:0;background:#202934;color:#e8d8bb;font-family:system-ui,sans-serif}main{max-width:720px;margin:auto;padding:16px 16px 90px}header{display:flex;align-items:center;justify-content:space-between}h1{font-size:1.8rem}h2{font-size:1.1rem;margin:0 0 10px}section{background:#2d3945;border-radius:12px;margin:10px 0;padding:14px}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.summary p{grid-column:1/-1;margin:0}strong,small{display:block}strong{font-size:1.6rem}.foods{display:flex;gap:8px;flex-wrap:wrap}button{font:inherit;color:inherit;background:#384755;border:1px solid #526370;border-radius:10px;padding:12px;min-height:48px;cursor:pointer}.food{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;touch-action:pan-y;user-select:none}.sprite{font-size:2.4rem;color:#c7aa80}.ghost .sprite{opacity:.3}nav{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:center;gap:6px;background:#202934;padding:12px}nav button.active{background:#536b60}.overlay{position:fixed;inset:0;display:grid;place-items:center;background:#0008;pointer-events:none}.dial{background:#283643;border-radius:24px;padding:16px;width:220px;pointer-events:auto}.dial svg{width:100%}.dial input{width:100%}
</style>
