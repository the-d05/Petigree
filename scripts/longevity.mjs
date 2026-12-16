// Linux, after npm run build. Only temporary synthetic databases are opened.
import {createServer} from 'vite';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
const {execute,emptyLedger}=await vite.ssrLoadModule('/src/lib/domain/feeding.ts');
const {Store}=await vite.ssrLoadModule('/src/lib/server/store.ts');
await vite.close();
const products=Object.fromEntries(['pate','dry','chase','lickable'].map((category,i)=>[category,{
 id:'fixture-'+category,category,verified:true,kcalPerServing:[40,50,2,5][i],adequacy:i<2?'complete':'supplemental'
}]));
const zone='America/New_York';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function seed(path,years){
 const init=new Store(path);
 init.setSetting('profile',{name:'Synthetic',zone,revision:1,treatLimit:30,target:{min:180,max:220,source:'Synthetic'},
  foods:Object.fromEntries(Object.entries(products).map(([k,p])=>[k,{...p,name:k,source:'Synthetic',servingUnit:'unit'}]))});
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
   if(date%604800000===0)care.push({kind:'observation',id:uuid(++serial),title:'Synthetic',at:iso(1380),notes:'Routine observation',dueAt:null});
   if(new Date(date).getUTCDate()===1)marks[iso(720).slice(0,10)]={zone,revision:state.revision};
  }
  db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(state.revision,JSON.stringify(state));
  for(const [key,value] of [['care',care],['complete-days',marks]])db.prepare('INSERT INTO settings VALUES(?,?)').run(key,JSON.stringify(value));
  db.exec('COMMIT');
  return {events:state.revision,anchor:state.events.at(-1).id,marks:Object.keys(marks).length,care:care.length};
 }finally{db.close();}
}
const round=n=>Math.round(n*10)/10;
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function run(years,path){
 const {events,anchor,marks,care}=seed(path,years);
 const output={years,events,marks,care,dbBytes:statSync(path).size};
 const port=String(32900+years),origin='http://127.0.0.1:'+port,password=randomUUID();
 const start=performance.now();
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:port,ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:path},stdio:['ignore','pipe','inherit']});
 const closed=once(child,'close');
 const memory=()=>Number(readFileSync('/proc/'+child.pid+'/status','utf8').match(/VmHWM:\s+(\d+)/)[1]);
 try{
  await Promise.race([once(child.stdout,'data'),closed.then(()=>{throw Error('Service exited early');})]);
  child.stdout.resume();
  const request=async(route,options={})=>fetch(origin+'/api/'+route,{signal:AbortSignal.timeout(12000),...options});
  const health=await request('health');assert.equal(health.status,200);await health.text();
  output.startupMs=round(performance.now()-start);
  const login=async()=>{
   const r=await request('session/login',{method:'POST',headers:{origin,authorization:'Basic '+Buffer.from('petigree:'+password).toString('base64')}});
   assert.equal(r.status,204);return r.headers.get('set-cookie').split(';')[0];
  };
  const cookies=[await login(),await login()];
  const cursor={'x-petigree-after':JSON.stringify([events,anchor,null])};
  async function time(route,headers={},body,client=0){
   const t=performance.now();
   const response=await request(route,{headers:{origin,cookie:cookies[client],'content-type':'application/json',...headers},method:body?'POST':'GET',body});
   const data=await response.arrayBuffer();
   return {status:response.status,bytes:data.byteLength,ms:round(performance.now()-t),data};
  }
  async function measure(route,headers={},count=3,body){
   const samples=[];let bytes;
   for(let i=0;i<count;i++){
    const result=await time(route,headers,body,i%2);
    assert([200,204].includes(result.status));samples.push(result.ms);bytes=result.bytes;
   }
   return {firstMs:samples[0],medianMs:median(samples),bytes};
  }
  output.full=await measure('ledger');
  output.idle=await measure('ledger',cursor,5);
  const raceStart=performance.now();
  const writes=await Promise.all(cookies.map((_,i)=>time('ledger',cursor,JSON.stringify({expected:events,eventId:randomUUID(),at:new Date().toISOString(),
   action:{type:'serve',id:randomUUID(),petId:'default',food:products.chase,meal:'bonus',offered:1}}),i)));
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  output.raceMs=round(performance.now()-raceStart);
  output.ackBytes=writes.find(r=>r.status===200).bytes;
  output.oneChange=await measure('ledger',cursor);
  output.peakBeforeHistoryKiB=memory();
  try{
   const h=await time('history');assert.equal(h.status,200);assert.equal(JSON.parse(Buffer.from(h.data)).length,marks);
   output.historyMs=h.ms;
   output.plan=await measure('plan',{},3,'{}');
  }catch(error){
   if(error.name!=='TimeoutError')throw error;
   output.timeout=output.historyMs===undefined?'history':'plan';
  }
  output.peakKiB=memory();
  console.log(JSON.stringify(output));
 }finally{
  if(child.exitCode===null)child.kill('SIGKILL');
  await closed;
 }
}
for(const years of [1,5,10]){
 const dir=mkdtempSync(join(tmpdir(),'petigree-longevity-'));
 try{await run(years,join(dir,'fixture.sqlite'));}finally{rmSync(dir,{recursive:true,force:true});}
}
