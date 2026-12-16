// Synthetic fixture for the longevity and offline benchmarks.
import {createServer} from 'vite';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
const {execute,emptyLedger}=await vite.ssrLoadModule('/src/lib/domain/feeding.ts');
const {Store}=await vite.ssrLoadModule('/src/lib/server/store.ts');
const {plan}=await vite.ssrLoadModule('/src/lib/domain/planner.ts');
const {elapsedAt,defaultWindows}=await vite.ssrLoadModule('/src/lib/domain/meal-windows.ts');
await vite.close();
export const products=Object.fromEntries(['pate','dry','chase','lickable'].map((category,i)=>[category,{
 id:'fixture-'+category,category,verified:true,kcalPerServing:[40,50,2,5][i],adequacy:i<2?'complete':'supplemental'
}]));
const zone='America/New_York';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
// A connected client records a plan after each change. Monthly attestations
// never give seven complete consecutive days. Closed dry servings never carry
// into the next day. Reuse equivalent planner inputs across synthetic dates.
function planArchive(profile){
 const snapshots=[],cache=new Map();
 const foodVersions=Object.fromEntries(Object.entries(products).map(([k,p])=>[k,p.id]));
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const hash=value=>createHash('sha256').update(value).digest('hex');
 function appendDay(events){
  const served=new Map();
  let previous;
  for(const event of events){
   for(const change of event.changes)served.set(change.id,change.after);
   // All fixture events share their UTC and New York calendar date.
   const createdAt=event.at,day=createdAt.slice(0,10),revision=event.revision;
   const [hour,minute]=clock.format(new Date(createdAt)).split(':').map(Number);
   const elapsedMeals=elapsedAt(hour*60+minute,defaultWindows);
   const records=[...served.values()];
   const shape=records.map(r=>[r.meal,r.food.category,r.offered,r.discarded]);
   const key=JSON.stringify([elapsedMeals,shape,previous?.result.items]);
   if(!cache.has(key))cache.set(key,plan({day,elapsedMeals,served:records,history:[],
    foods:profile.foods,target:profile.target,treatLimit:profile.treatLimit,previous:previous?.result.items}));
   const result=cache.get(key);
   // Synthetic identities have the production width, without claiming that
   // the fixture reconstructs historical server cache keys.
   const inputKey=hash(JSON.stringify([day,revision,key]));
   const snapshot={profileRevision:profile.revision,inputKey,previousId:previous?.id,
    id:hash(inputKey+(previous?.id??'')),day,createdAt,revision,zone,elapsedMeals,foodVersions,
    target:profile.target,treatLimit:profile.treatLimit,result};
   snapshots.push(snapshot);
   if(result.feasible)previous=snapshot;
  }
 }
 return {snapshots,appendDay};
}

export function seed(path,years,{archive=false}={}){
 const init=new Store(path);
 const profile={name:'Synthetic',zone,revision:1,treatLimit:30,target:{min:180,max:220,source:'Synthetic'},
  foods:Object.fromEntries(Object.entries(products).map(([k,p])=>[k,{...p,name:k,source:'Synthetic',servingUnit:'unit'}]))};
 init.setSetting('profile',profile);
 const plans=archive?planArchive(profile):null;
 init.close();
 const db=new DatabaseSync(path),state=emptyLedger(),marks={},care=[];
 try{
  db.exec('BEGIN IMMEDIATE');
  const insert=db.prepare('INSERT INTO event_log VALUES(?,?,?,?)');
  const end=Date.UTC(2026,0,1),start=Date.UTC(2026-years,0,1);
  let serial=0;
  for(let date=start;date<end;date+=86400000){
   // All servings close within the day, so reducers can run per day in bounded memory.
   let daily=emptyLedger();
   const iso=minutes=>new Date(date+minutes*60000).toISOString();
   const add=(action,minute)=>{daily=execute(daily,action,uuid(++serial),iso(minute));};
   for(const [meal,category,minute] of [['breakfast','pate',720],['breakfast','dry',725],['lunch','pate',990],
    ['lunch','chase',1000],['dinner','pate',1320],['dinner','chase',1360]]){
    const id=uuid(++serial);
    add({type:'serve',id,petId:'default',meal,food:products[category],offered:category==='chase'?3:1,...(category==='dry'?{dryMode:'top-up'}:{})},minute);
    if(category!=='chase')add({type:'remove',id,consumed:date%604800000===0?0.75:1},minute+4);
   }
   Object.assign(state.records,daily.records);
   for(const event of daily.events){
    event.revision=++state.revision;
    insert.run(event.revision,event.id,event.at,JSON.stringify(event));
    state.events.push(event);
   }
   plans?.appendDay(daily.events);
   if(date%604800000===0)care.push({kind:'observation',id:uuid(++serial),title:'Synthetic',at:iso(1380),notes:'Routine observation',dueAt:null});
   if(new Date(date).getUTCDate()===1)marks[iso(720).slice(0,10)]={zone,revision:state.revision};
  }
  db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(state.revision,JSON.stringify(state));
  for(const [key,value] of [['care',care],['complete-days',marks]])db.prepare('INSERT INTO settings VALUES(?,?)').run(key,JSON.stringify(value));
  const metadata={};
  if(plans){
   const body=JSON.stringify(plans.snapshots);
   if(db.prepare('PRAGMA user_version').get().user_version===1){
    db.prepare('INSERT INTO settings VALUES(?,?)').run('plan-snapshots',body);
   }else{
    const append=db.prepare('INSERT INTO plan_archive(body) VALUES(?)');
    for(const snapshot of plans.snapshots)append.run(JSON.stringify(snapshot));
   }
   metadata.plans=plans.snapshots.length;
   metadata.archiveBytes=Buffer.byteLength(body);
  }
  db.exec('COMMIT');
  return {events:state.revision,anchor:state.events.at(-1).id,marks:Object.keys(marks).length,care:care.length,...metadata};
 }finally{db.close();}
}
