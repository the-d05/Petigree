// Linux, after npm run build. Only temporary synthetic databases are opened.
import {DatabaseSync} from 'node:sqlite';
import {seed,products} from './household-fixture.mjs';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

const round=n=>Math.round(n*10)/10;
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function run(years,path){
 const archive=process.env.PETIGREE_ARCHIVE==='1';
 const {events,anchor,marks,care,plans,archiveBytes}=seed(path,years,{archive});
 const output={years,events,marks,care,dbBytes:statSync(path).size};
 if(archive){
  assert.equal(plans,events);
  Object.assign(output,{plans,archiveBytes});
 }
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
  output.startupPeakKiB=memory();
  const probes=[];
  for(let i=0;i<5;i++){
   const t=performance.now();
   const probe=await request('health');
   assert.equal(probe.status,200);await probe.text();
   probes.push(round(performance.now()-t));
  }
  output.healthMedianMs=median(probes);
  output.healthPeakKiB=memory();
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
  if(archive&&output.plan){
   const db=new DatabaseSync(path,{readOnly:true});
   try{
    const old=db.prepare("SELECT body FROM settings WHERE key='plan-snapshots'").get();
    const saved=old?JSON.parse(old.body):null;
    output.plansAfter=saved?saved.length:db.prepare('SELECT count(*) n FROM plan_archive').get().n;
    const last=saved?saved.at(-1):JSON.parse(db.prepare('SELECT body FROM plan_archive ORDER BY seq DESC LIMIT 1').get().body);
    assert.equal(output.plansAfter,plans+1);
    assert.equal(last.revision,events+1);
   }finally{db.close();}
  }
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
