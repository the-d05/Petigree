import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'petigree-smoke-'));
const origin='http://127.0.0.1:31987',password=randomUUID();
const db=join(dir,'test.sqlite');
const child=spawn(process.execPath,['build/index.js'],{env:{...process.env,HOST:'127.0.0.1',PORT:'31987',ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:db},stdio:'inherit'});
const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
const headers={authorization,origin,'content-type':'application/json'};
async function request(path,options={}){return fetch(origin+path,{...options,headers:{...headers,...options.headers},signal:AbortSignal.timeout(5000)});}
try{
 let ready=false;
 for(let i=0;i<40;i++){try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready,'Service failed to start');
 assert.equal((await fetch(origin+'/api/ledger')).status,401);
 const login=await request('/api/session/login',{method:'POST'});
 assert.equal(login.status,204);
 const cookie=login.headers.get('set-cookie');assert(cookie);assert.match(cookie,/HttpOnly/i);assert.match(cookie,/SameSite=Strict/i);
 const session=cookie.split(';')[0];
 assert.equal((await fetch(origin+'/api/ledger',{headers:{cookie:session}})).status,200);
 assert.equal((await fetch(origin+'/api/session/logout',{method:'POST',headers:{cookie:session,origin:'https://invalid.example'}})).status,403);
 assert.equal((await fetch(origin+'/api/session/logout',{method:'POST',headers:{cookie:session,origin}})).status,204);
 assert.equal((await fetch(origin+'/api/ledger',{headers:{cookie:session}})).status,401);
 assert.equal((await request('/')).status,200);
 assert.equal((await request('/manifest.webmanifest')).status,200);
 const ledger=await (await request('/api/ledger')).json();
 assert.equal(ledger.revision,0);
 const event={eventId:randomUUID(),at:new Date().toISOString(),expected:0,action:{type:'serve',id:randomUUID(),petId:'default',food:{id:'synthetic',category:'pate',kcalPerServing:32,adequacy:'complete',verified:true},meal:'breakfast',offered:1}};
 const post=(body,extra={})=>request('/api/ledger',{method:'POST',body:JSON.stringify(body),...extra});
 assert.equal((await post(event,{headers:{origin:'https://invalid.example'}})).status,403);
 const first=await post(event);assert.equal(first.status,200);assert.equal((await first.json()).revision,1);
 assert.equal((await (await post(event)).json()).revision,1);
 assert.equal((await post({...event,eventId:randomUUID()})).status,409);
 const undo=await post({eventId:randomUUID(),at:new Date().toISOString(),expected:1,reverse:event.eventId});
 assert.equal(undo.status,200);assert.equal(Object.keys((await undo.json()).records).length,0);
 const stream=await request('/api/ledger/stream');assert.equal(stream.status,200);const reader=stream.body.getReader();const chunk=await reader.read();assert.match(new TextDecoder().decode(chunk.value),/"revision":2/);await reader.cancel();
 const backup=spawn(process.execPath,['scripts/backup.mjs',join(dir,'backup.sqlite')],{env:{...process.env,PETIGREE_DB:db},stdio:'inherit'});
 assert.equal(await new Promise((resolve,reject)=>{backup.once('error',reject);backup.once('exit',resolve);}),0);
 const {DatabaseSync}=await import('node:sqlite');const restored=new DatabaseSync(join(dir,'backup.sqlite'),{readOnly:true});try{assert.equal(restored.prepare('SELECT revision FROM ledger_state').get().revision,2);}finally{restored.close();}
 console.log('Production smoke and backup checks passed');
}finally{child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});await rm(dir,{recursive:true,force:true});}
