// Measure the journal separately from a full user-requested export.
import {seed} from './household-fixture.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'petigree-documents-')),path=join(dir,'synthetic.sqlite');
const port='32917',origin='http://127.0.0.1:'+port,password=randomUUID();
async function run(){
 const {events}=seed(path,10,{archive:true});
 const db=new DatabaseSync(path);
 const bytes=Buffer.alloc(5*1024*1024,32);
 bytes.write('%PDF-1.4\n% Synthetic payload\n');
 const sha256=createHash('sha256').update(bytes).digest('hex');
 const documents=[];
 try{
  const care=JSON.parse(db.prepare("SELECT body FROM settings WHERE key='care'").get().body);
  for(let i=0;i<10;i++)documents.push({id:randomUUID(),name:'fixture-'+i+'.pdf',mime:'application/pdf',careId:care[i].id,
   receivedAt:care[i].at,size:bytes.length,sha256,data:bytes.toString('base64')});
  db.prepare('INSERT INTO settings VALUES(?,?)').run('attachments',JSON.stringify(documents));
 }finally{db.close();}
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:port,ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:path},stdio:['ignore','pipe','inherit']});
 const closed=once(child,'close');
 try{
  await Promise.race([once(child.stdout,'data'),closed.then(()=>{throw Error('Service exited early');})]);
  child.stdout.resume();
  const login=await fetch(origin+'/api/session/login',{method:'POST',headers:{origin,authorization:'Basic '+Buffer.from('petigree:'+password).toString('base64')}});
  assert.equal(login.status,204);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const request=(route,options={})=>fetch(origin+'/api/'+route,{signal:AbortSignal.timeout(30000),headers:{origin,cookie,'content-type':'application/json'},...options});
  const result={events,documentBytes:bytes.length*documents.length,journalMs:[]};
  const peak=()=>Number(readFileSync('/proc/'+child.pid+'/status','utf8').match(/VmHWM:\s+(\d+)/)[1]);
  for(let i=0;i<5;i++){
   if(i===2){
    const change={id:randomUUID(),kind:'observation',title:'Synthetic update',notes:'',at:new Date().toISOString(),dueAt:null};
    const response=await request('care',{method:'POST',body:JSON.stringify(change)});
    assert.equal(response.status,200);await response.text();
   }
   const start=performance.now();
   const journal=await request('care?view=journal');
   assert.equal(journal.status,200);
   const {attachments}=await journal.json();
   result.journalMs.push(Math.round(performance.now()-start));
   assert.deepEqual(attachments,documents.map(({data,...meta})=>meta));
  }
  result.journalPeakKiB=peak();
  const started=performance.now();
  const response=await request('export');
  assert.equal(response.status,200);
  const body=await response.arrayBuffer();
  result.exportBytes=body.byteLength;
  result.exportMs=Math.round(performance.now()-started);
  result.exportPeakKiB=peak();
  const exported=JSON.parse(Buffer.from(body).toString('utf8'));
  assert.equal(exported.planSnapshots.length,events);
  assert.equal(exported.ledger.revision,events);
  assert.deepEqual(exported.attachments,documents);
  console.log(JSON.stringify(result));
 }finally{
  if(child.exitCode===null)child.kill();
  await closed;
 }
}
try{await run();}finally{rmSync(dir,{recursive:true,force:true});}
