import {testBackupCycle} from './backup-cycle-test.mjs';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,rm,readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'petigree-smoke-'));
const origin='http://127.0.0.1:31987',password=randomUUID();
const db=join(dir,'test.sqlite');
let logs='';
function start(){
 const service=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'31987',ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:db},stdio:['ignore','pipe','pipe']});
 for(const stream of [service.stdout,service.stderr])stream.on('data',chunk=>{logs+=chunk;});
 return service;
}
let child=start();
const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
const headers={origin,'content-type':'application/json'};
async function request(path,options={}){return fetch(origin+path,{...options,headers:{...headers,...options.headers},signal:AbortSignal.timeout(5000)});}
async function waitUntilReady(){
 let ready=false;
 for(let i=0;i<40;i++){try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready,'Service failed to start');
}
try{
 await waitUntilReady();
 assert.equal((await fetch(origin+'/api/ledger')).status,401);
 const denied=await request('/api/session/status');
 assert.equal(denied.status,401);
 assert.equal(denied.headers.has('x-petigree-session-remaining-ms'),false);
 const login=await request('/api/session/login',{method:'POST',headers:{authorization}});
 assert.equal(login.status,204);
 const cookie=login.headers.get('set-cookie');assert(cookie);assert.match(cookie,/HttpOnly/i);assert.match(cookie,/SameSite=Strict/i);
 const session=cookie.split(';')[0];
 assert.equal((await fetch(origin+'/api/ledger',{headers:{cookie:session}})).status,200);
 assert.equal((await fetch(origin+'/api/session/logout',{method:'POST',headers:{cookie:session,origin:'https://invalid.example'}})).status,403);
 assert.equal((await fetch(origin+'/api/session/logout',{method:'POST',headers:{cookie:session,origin}})).status,204);
 assert.equal((await fetch(origin+'/api/ledger',{headers:{cookie:session}})).status,401);
 assert.equal((await fetch(origin+'/api/ledger',{headers:{authorization}})).status,401);
 const relogin=await request('/api/session/login',{method:'POST',headers:{authorization}});assert.equal(relogin.status,204);const activeCookie=relogin.headers.get('set-cookie').split(';')[0];headers.cookie=activeCookie;
 const status=await request('/api/session/status');
 assert.equal(status.status,204);
 assert.equal(status.headers.get('cache-control'),'no-store');
 const remaining=Number(status.headers.get('x-petigree-session-remaining-ms'));
 assert(remaining>0&&remaining<=12*3600000);
 assert.equal((await request('/')).status,200);
 assert.equal((await request('/manifest.webmanifest')).status,200);
 const ledger=await (await request('/api/ledger')).json();
 assert.equal(ledger.revision,0);
 const event={eventId:randomUUID(),at:new Date().toISOString(),expected:0,action:{type:'serve',id:randomUUID(),petId:'default',food:{id:'pate-unconfigured',category:'pate',kcalPerServing:null,adequacy:'unknown',verified:false},meal:'breakfast',offered:1}};
 const post=(body,extra={})=>request('/api/ledger',{method:'POST',body:JSON.stringify(body),...extra});
 assert.equal((await post(event,{headers:{origin:'https://invalid.example'}})).status,403);
 const future=await post({...event,at:new Date(Date.now()+600_000).toISOString()});assert.equal(future.status,400);assert.match(await future.text(),/device clock/);
 for(const fields of [{petId:'other'},{offered:0.5},{offered:Number.MAX_SAFE_INTEGER+1}])
  assert.equal((await post({...event,action:{...event.action,...fields}})).status,400);
 assert.equal((await post({...event,action:{...event.action,food:{...event.action.food,kcalPerServing:900}}})).status,409);
 const first=await post(event);assert.equal(first.status,200);assert.equal((await first.json()).revision,1);
 assert.equal((await (await post(event)).json()).revision,1);
 // Kill only this synthetic service after its commit, then interrupt a second
 // writer with dirty pages in the WAL. Neither process gets a clean close.
 await new Promise((resolve,reject)=>{
  child.once('exit',(_,signal)=>signal==='SIGKILL'?resolve():reject(Error('Unexpected service exit')));
  child.kill('SIGKILL');
 });
 assert((await stat(db+'-wal')).size>32);
 const interrupted=spawnSync(process.execPath,['--input-type=module','-e',`
  import {DatabaseSync} from 'node:sqlite';
  import {statSync} from 'node:fs';
  const path=process.argv[1],db=new DatabaseSync(path);
  const before=statSync(path+'-wal').size;
  db.exec("PRAGMA cache_size=4; BEGIN IMMEDIATE; DELETE FROM event_log; DELETE FROM settings; UPDATE ledger_state SET revision=999,body=zeroblob(1048576)");
  if(statSync(path+'-wal').size<=before)throw Error('Expected dirty WAL pages');
  process.kill(process.pid,'SIGKILL');
 `,db],{timeout:10000});
 assert.equal(interrupted.signal,'SIGKILL',interrupted.stderr.toString());
 child=start();
 await waitUntilReady();
 assert.equal((await request('/api/ledger',{headers:{cookie:session}})).status,401);
 const recovered=await request('/api/ledger');
 assert.equal(recovered.status,200);
 const afterCrash=await recovered.json();
 assert.equal(afterCrash.revision,1);
 assert.deepEqual(afterCrash.events.map(row=>row.id),[event.eventId]);
 assert(afterCrash.records[event.action.id]);
 assert.deepEqual(await (await post(event)).json(),afterCrash);
 console.log('Committed write, interrupted transaction, session revocation and retry survived forced restart');
 const cursor={'x-petigree-after':JSON.stringify([1,event.eventId,null])};
 assert.equal((await fetch(origin+'/api/ledger',{headers:cursor})).status,401);
 const idle=await request('/api/ledger',{headers:cursor});
 assert.equal(idle.status,204);assert.equal((await idle.arrayBuffer()).byteLength,0);
 assert.equal(idle.headers.get('cache-control'),'no-store');
 for(const value of ['not-json',JSON.stringify([1,'diverged',null]),JSON.stringify([1,event.eventId,'wrong-generation'])]){
  const snapshot=await (await request('/api/ledger',{headers:{'x-petigree-after':value}})).json();
  assert.equal(snapshot.events[0].id,event.eventId);assert(snapshot.records[event.action.id]);
 }
 assert.equal((await post({...event,eventId:randomUUID()})).status,409);
 const edit={eventId:randomUUID(),at:event.at,expected:1,action:{type:'observe',id:event.action.id,consumed:0.5}};
 assert.equal((await post(edit,{headers:{'x-petigree-after':'invalid'}})).status,400);
 assert.equal((await post(edit,{headers:{'x-petigree-after':JSON.stringify([1,'other',null])}})).status,409);
 assert.equal((await post([edit,{...edit,eventId:randomUUID()}],{headers:cursor})).status,409);
 assert.deepEqual(await (await request('/api/ledger')).json(),afterCrash);
 const csv=await request('/api/export/csv');assert.equal(csv.status,200);assert.match(await csv.text(),/pate-unconfigured/);
 assert.equal((await fetch(origin+'/api/export/csv')).status,401);
 const care=await request('/api/care',{method:'POST',body:JSON.stringify({id:randomUUID(),kind:'observation',at:new Date().toISOString(),title:'Synthetic report entry',observation:{foodWaterMl:0,participation:'none'},notes:'<script>unsafe</script>',dueAt:null})});assert.equal(care.status,200);
 const report=await request('/report');assert.equal(report.status,200);const html=await report.text();assert.match(html,/Synthetic report entry/);assert.match(html,/Estimated food moisture: 0 mL/);assert.match(html,/participation: none/);assert.match(html,/&lt;script&gt;unsafe/);assert(!html.includes('<script>unsafe'));
 assert.match(html,/Not logged/);assert.match(html,/365 days: Insufficient reliable records/);assert.equal((await fetch(origin+'/report')).status,401);
 const emergency=await request('/report/emergency');assert.equal(emergency.status,200);assert.match(await emergency.text(),/Not a current medication list/);assert.equal((await fetch(origin+'/report/emergency')).status,401);
 const original=(await care.json())[0];
 const correction={...original,id:randomUUID(),supersedes:original.id,correctionReason:'Synthetic transcription correction',notes:'Corrected note'};
 const correct=body=>request('/api/care',{method:'POST',body:JSON.stringify(body)});
 const corrected=await correct(correction);assert.equal(corrected.status,200);assert.equal((await corrected.json())[0].id,correction.id);
 assert.equal((await correct(correction)).status,200);
 assert.equal((await correct({...correction,id:randomUUID()})).status,400);
 const exported=await (await request('/api/export')).json();assert.equal(exported.care.length,1);assert.equal(exported.careAudit.length,2);assert.equal(exported.careAudit[0].id,original.id);
 const document=new FormData();document.set('careId',correction.id);document.set('file',new Blob(['%PDF-1.4\nSynthetic fixture'],{type:'application/pdf'}),'fixture.pdf');
 const upload=await fetch(origin+'/api/attachments',{method:'POST',headers:{cookie:activeCookie,origin},body:document});
 assert.equal(upload.status,200);const attachment=(await upload.json())[0];assert.equal(attachment.name,'fixture.pdf');
 const download=await request('/api/attachments/'+attachment.id);assert.equal(download.status,200);assert.equal(await download.text(),'%PDF-1.4\nSynthetic fixture');
 assert.equal((await fetch(origin+'/api/attachments/'+attachment.id)).status,401);
 const invalid=new FormData();invalid.set('careId',correction.id);invalid.set('file',new Blob(['<html>bad</html>']),'bad.pdf');
 assert.equal((await fetch(origin+'/api/attachments',{method:'POST',headers:{cookie:activeCookie,origin},body:invalid})).status,400);
 const archive=await (await request('/api/export')).json();assert.equal(archive.attachments[0].sha256,attachment.sha256);
 const originalProfile=await (await request('/api/profile')).json();
 const updateProfile=body=>request('/api/profile',{method:'PUT',body:JSON.stringify(body)});
 assert.equal((await updateProfile({...originalProfile,target:{min:180,max:210}})).status,400);
 assert.equal((await updateProfile({...originalProfile,mealWindows:{...originalProfile.mealWindows,breakfast:{start:'08:00',end:'07:00'}}})).status,400);
 const configured={...originalProfile,mealWindows:{...originalProfile.mealWindows,breakfast:{start:'04:00',end:'07:00'}},target:{min:180,max:210,source:'Synthetic owner reference'},foods:{...originalProfile.foods,pate:{...originalProfile.foods.pate,name:'Synthetic product version',sampleGrams:12,sampleCount:3,servingGrams:4,dailyLimit:5}}};
 const configuredResponse=await updateProfile(configured);assert.equal(configuredResponse.status,200);
 const revised=await configuredResponse.json();assert.equal(revised.mealWindows.breakfast.end,'07:00');assert.equal(revised.foods.pate.servingGrams,4);assert.equal(revised.foods.pate.dailyLimit,5);assert.notEqual(revised.foods.pate.id,originalProfile.foods.pate.id);
 assert.equal((await updateProfile(originalProfile)).status,409);
 assert.equal((await post(event)).status,200);
 const profileArchive=await (await request('/api/export')).json();assert(profileArchive.productHistory.some(v=>v.product.id===originalProfile.foods.pate.id));assert(profileArchive.productHistory.some(v=>v.product.id===revised.foods.pate.id));
 const deletion=await request('/api/attachments/'+attachment.id,{method:'DELETE',body:JSON.stringify({reason:'Synthetic retention test'})});assert.equal(deletion.status,204);
 assert.equal((await request('/api/attachments/'+attachment.id)).status,404);
 const deletionExport=await (await request('/api/export')).json();assert.equal(deletionExport.attachments.length,0);assert.equal(deletionExport.attachmentDeletionAudit[0].id,attachment.id);
 const snapshotRequest=()=>request('/api/plan',{method:'POST'});
 const snapshot=await (await snapshotRequest()).json();const samePlan=await (await snapshotRequest()).json();assert.equal(snapshot.id,samePlan.id);assert.equal(snapshot.createdAt,samePlan.createdAt);
 const planExport=await (await request('/api/export')).json();assert.equal(planExport.planSnapshots.length,1);assert.equal(planExport.planSnapshots[0].id,snapshot.id);
 const undo=await post({eventId:randomUUID(),at:new Date().toISOString(),expected:1,reverse:event.eventId});
 assert.equal(undo.status,200);assert.equal(Object.keys((await undo.json()).records).length,0);
 const stream=await request('/api/ledger/stream');assert.equal(stream.status,200);const reader=stream.body.getReader();const chunk=await reader.read();assert.match(new TextDecoder().decode(chunk.value),/"revision":2/);await reader.cancel();
 const preservedUpload=await fetch(origin+'/api/attachments',{method:'POST',headers:{cookie:activeCookie,origin},body:document});
 assert.equal(preservedUpload.status,200);
 const preserved=(await preservedUpload.json())[0];
 const beforeBackup=await (await snapshotRequest()).json();
 const backup=spawn(process.execPath,['scripts/backup.mjs',join(dir,'backup.sqlite')],{env:{...process.env,PETIGREE_DB:db},stdio:'inherit'});
 assert.equal(await new Promise((resolve,reject)=>{backup.once('error',reject);backup.once('exit',resolve);}),0);
 const {DatabaseSync}=await import('node:sqlite');const restored=new DatabaseSync(join(dir,'backup.sqlite'),{readOnly:true});try{assert.equal(restored.prepare("SELECT count(*) n FROM settings WHERE key='sessions'").get().n,0);
 assert.equal(restored.prepare('SELECT revision FROM ledger_state').get().revision,2);}finally{restored.close();}
 const snapshotPath=join(dir,'backup.sqlite');
 const snapshotBytes=await readFile(snapshotPath);
 await testBackupCycle(dir,db,snapshotPath);
 assert.equal((await stat(snapshotPath)).mode&0o777,0o600);
 function refuseBackup(target,source=db){
  const result=spawnSync(process.execPath,['scripts/backup.mjs',target],{env:{...process.env,PETIGREE_DB:source}});
  assert.equal(result.status,1);
  return result.stderr.toString();
 }
 assert.match(refuseBackup(snapshotPath),/EEXIST/);
 const stale=join(dir,'stale.sqlite');
 await writeFile(stale+'-wal','sentinel');
 assert.match(refuseBackup(stale),/existing SQLite sidecars/);
 await assert.rejects(stat(stale),{code:'ENOENT'});
 assert.equal(await readFile(stale+'-wal','utf8'),'sentinel');
 const futureDb=join(dir,'futureDb.sqlite');
 await copyFile(snapshotPath,futureDb);
 const newer=new DatabaseSync(futureDb);
 newer.exec('PRAGMA user_version=3');
 newer.close();
 assert.match(refuseBackup(join(dir,'invalid.sqlite'),futureDb),/Unsupported Petigree backup schema/);
 await assert.rejects(stat(join(dir,'invalid.sqlite')),{code:'ENOENT'});
 // Verify both archive formats on private copies. Repeated historical plan IDs
 // must remain ordered, and a malformed second row must prevent publication.
 const legacy=join(dir,'legacy.sqlite');
 await copyFile(snapshotPath,legacy);
 const sourceCopy=new DatabaseSync(legacy);
 const plans=[snapshot,beforeBackup];
 try{
  assert.equal(sourceCopy.prepare('PRAGMA user_version').get().user_version,2);
  assert.deepEqual(sourceCopy.prepare('SELECT body FROM plan_archive ORDER BY seq').all().map(r=>JSON.parse(r.body)),plans);
  sourceCopy.exec('DROP TABLE plan_archive; PRAGMA user_version=1');
  sourceCopy.prepare("INSERT INTO settings VALUES('plan-snapshots',?)").run(JSON.stringify([...plans,snapshot]));
 }finally{sourceCopy.close();}
 const legacyBackup=join(dir,'legacy-backup.sqlite');
 const legacyResult=spawnSync(process.execPath,['scripts/backup.mjs',legacyBackup],{env:{PETIGREE_DB:legacy},encoding:'utf8'});
 assert.equal(legacyResult.status,0,legacyResult.stderr);
 const v1=new DatabaseSync(legacyBackup,{readOnly:true});
 try{
  const row=v1.prepare("SELECT body FROM settings WHERE key='plan-snapshots'").get();
  assert.deepEqual(JSON.parse(row.body),[...plans,snapshot]);
 }finally{v1.close();}
 for(const [name,source,damage] of [
  ['legacy-shape',legacy,"UPDATE settings SET body='{}' WHERE key='plan-snapshots'"],
  ['legacy-payload',legacy,"UPDATE settings SET body=json_remove(body,'$[1].zone') WHERE key='plan-snapshots'"],
  ['legacy-json',legacy,"UPDATE settings SET body='[' WHERE key='plan-snapshots'"],
  ['current-payload',snapshotPath,"UPDATE plan_archive SET body=json_set(body,'$.result.feasible','true') WHERE seq=(SELECT max(seq) FROM plan_archive)"],
  ['mixed-current',snapshotPath,"INSERT INTO settings VALUES('plan-snapshots','[]')"],
  ['mixed-legacy',snapshotPath,'PRAGMA user_version=1'],
  ['missing-index',snapshotPath,'DROP INDEX plan_feasible_by_day']
 ]){
  const corrupt=join(dir,name+'.sqlite'),target=join(dir,name+'-backup.sqlite');
  await copyFile(source,corrupt);
  const raw=new DatabaseSync(corrupt);
  try{raw.exec(damage);}finally{raw.close();}
  const before=await readFile(corrupt);
  assert.match(refuseBackup(target,corrupt),/Petigree plan archive/);
  await assert.rejects(stat(target),{code:'ENOENT'});
  assert.deepEqual(await readFile(corrupt),before);
 }
 const workingCopy=join(dir,'working.sqlite');
 await copyFile(snapshotPath,workingCopy);
 const restoreOrigin='http://127.0.0.1:31989';
 const recovery=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'31989',ORIGIN:restoreOrigin,PETIGREE_PASSWORD:password,PETIGREE_DB:workingCopy},stdio:'inherit'});
 try{
  let recovered=false,restoreCookie;
  for(let i=0;i<40;i++){try{const response=await fetch(restoreOrigin+'/api/ledger',{headers:{cookie:activeCookie},signal:AbortSignal.timeout(1000)});if(response.status===401){
   const login=await fetch(restoreOrigin+'/api/session/login',{method:'POST',headers:{origin:restoreOrigin,authorization}});
   assert.equal(login.status,204);restoreCookie=login.headers.get('set-cookie').split(';')[0];
   const restoredLedger=await fetch(restoreOrigin+'/api/ledger',{headers:{cookie:restoreCookie}});
   assert.equal((await restoredLedger.json()).revision,2);recovered=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
  assert(recovered,'Restored service failed to start with expected revision');
  assert.deepEqual(await readFile(snapshotPath),snapshotBytes);
 const recoveredFile=await fetch(restoreOrigin+'/api/attachments/'+preserved.id,{headers:{cookie:restoreCookie}});
  assert.equal(recoveredFile.status,200);
  const {createHash}=await import('node:crypto');
  assert.equal(createHash('sha256').update(Buffer.from(await recoveredFile.arrayBuffer())).digest('hex'),preserved.sha256);
  const restoredArchive=await fetch(restoreOrigin+'/api/export',{headers:{cookie:restoreCookie}});
  assert.deepEqual((await restoredArchive.json()).planSnapshots,plans);
  const recoveredPlan=await fetch(restoreOrigin+'/api/plan',{method:'POST',headers:{cookie:restoreCookie,origin:restoreOrigin}});
  assert.equal((await recoveredPlan.json()).id,beforeBackup.id);
  const restoredCare=await fetch(restoreOrigin+'/api/care',{headers:{cookie:restoreCookie}});assert.equal((await restoredCare.json())[0].id,correction.id);
 }finally{recovery.kill();await new Promise(r=>{if(recovery.exitCode!==null||recovery.signalCode!==null)r();else recovery.once('exit',r);});}
 const preErase=await (await request('/api/export')).json();
 const erasePreview=await (await request('/api/feeding-retention',{method:'POST'})).json();
 assert.equal(erasePreview.events,2);
 assert.equal((await request('/api/feeding-retention',{method:'DELETE',body:JSON.stringify({token:erasePreview.token,confirm:false})})).status,400);
 assert.equal((await request('/api/feeding-retention',{method:'DELETE',body:JSON.stringify({token:erasePreview.token,confirm:true})})).status,204);
 const erased=await (await request('/api/export')).json();
 assert.equal(erased.ledger.revision,3);assert(erased.ledger.generation);
 assert.deepEqual(erased.ledger.events,[]);assert.deepEqual(erased.ledger.records,{});
 assert.deepEqual(erased.planSnapshots,[]);assert.deepEqual(erased.completeDays,{});
 assert.deepEqual(erased.care,preErase.care);assert.deepEqual(erased.attachments,preErase.attachments);
 assert.equal(erased.feedingRemovals[0].events,2);
 assert.equal((await post({...event,expected:3})).status,409);
 const fresh=await post({...event,eventId:randomUUID(),expected:3,generation:erased.ledger.generation,action:{...event.action,id:randomUUID()}});
 assert.equal(fresh.status,200);assert.equal((await fresh.json()).revision,4);
 for(let i=0;i<8;i++){const denied=await request('/api/session/login',{method:'POST',headers:{authorization:'Basic invalid'}});assert.equal(denied.status,401);}
 const throttled=await request('/api/session/login',{method:'POST',headers:{authorization}});assert.equal(throttled.status,429);assert.equal(throttled.headers.get('retry-after'),'60');
 const entries=logs.split('\n').filter(line=>line.startsWith('{')).map(line=>JSON.parse(line));
 assert(entries.some(row=>row.event==='http_request'&&row.status===401));
 for(const row of entries)assert.deepEqual(Object.keys(row).sort(),['durationMs','event','scope','status','time']);
 for(const value of [password,authorization,activeCookie,event.eventId,'Synthetic report entry','/api/ledger'])assert(!logs.includes(value),'Private data in logs');
 console.log('Production smoke, private exports and fresh-service restore checks passed');
}finally{child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});await rm(dir,{recursive:true,force:true});}
