import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer,request as tlsRequest} from 'node:https';
import {request as upstreamRequest} from 'node:http';

const dir=await mkdtemp(join(tmpdir(),'petigree-tls-'));
const password=randomUUID();
const host='127.0.0.1',backend=31986,port=31987,origin='https://'+host+':'+port;
let child,proxy;
function request(path,{method='GET',headers={},body,stream=false}={}){
 return new Promise((resolve,reject)=>{
  const req=tlsRequest(origin+path,{method,headers,ca:certificate,timeout:10000,agent:false},res=>{
   if(stream){resolve(res);return;}
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString()}));res.on('error',reject);
  });
  req.on('timeout',()=>req.destroy(Error('TLS request timed out')));req.on('error',reject);req.end(body);
 });
}
let certificate;
try{
 const key=join(dir,'key.pem'),cert=join(dir,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 certificate=await readFile(cert);
 proxy=createServer({key:await readFile(key),cert:certificate},(req,res)=>{
  const headers={...req.headers,host:host+':'+port,'x-forwarded-proto':'https','x-forwarded-host':host+':'+port};
  delete headers['forwarded'];
  const upstream=upstreamRequest({host,port:backend,method:req.method,path:req.url,headers},response=>{
   // A declared-length rejection can arrive before the client finishes uploading.
   // Drain the client request rather than leaving a partial body on a reused socket.
   if(response.statusCode===413){req.unpipe(upstream);req.resume();}
   res.writeHead(response.statusCode,response.headers);response.pipe(res);
  });
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
  res.on('close',()=>upstream.destroy());upstream.flushHeaders();req.pipe(upstream);
 });
 await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(port,host,resolve);});
 child=spawn(process.execPath,['build/index.js'],{env:{...process.env,HOST:host,PORT:String(backend),ORIGIN:origin,BODY_SIZE_LIMIT:'6M',PETIGREE_PASSWORD:password,PETIGREE_DB:join(dir,'synthetic.sqlite')},stdio:'inherit'});
 let ready=false;
 for(let i=0;i<40;i++){try{if((await request('/api/health')).status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready);
 function security(response){
  assert.equal(response.headers['cache-control'],'no-store');
  assert.equal(response.headers['strict-transport-security'],'max-age=31536000');
  assert.equal(response.headers['x-content-type-options'],'nosniff');
  assert.equal(response.headers['x-frame-options'],'DENY');
  assert.equal(response.headers['referrer-policy'],'no-referrer');
 }
 const denied=await request('/api/ledger');assert.equal(denied.status,401);security(denied);
 const redirect=await request('/',{headers:{accept:'text/html'}});assert.equal(redirect.status,303);security(redirect);
 const shell=await request('/offline-shell');assert.equal(shell.status,200);security(shell);
 const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
 const signIn=await request('/api/session/login',{method:'POST',headers:{authorization,origin}});
 assert.equal(signIn.status,204);security(signIn);
 const cookie=signIn.headers['set-cookie'][0];
 for(const flag of ['Secure','HttpOnly','SameSite=Strict','Path=/'])assert(cookie.includes(flag));
 const session=cookie.split(';')[0],auth={cookie:session,origin};
 const ledger=await request('/api/ledger',{headers:auth});assert.equal(ledger.status,200);security(ledger);
 const foreign=await request('/api/session/logout',{method:'POST',headers:{cookie:session,origin:'https://foreign.invalid'}});
 assert.equal(foreign.status,403);security(foreign);
 // The declared-length guard must respond before receiving or parsing any body.
 // Do not race a multi-megabyte upload against an early connection close.
 const oversized=await request('/api/ledger',{method:'POST',headers:{...auth,'content-type':'application/json','content-length':6*1024*1024+1,connection:'close'}});
 assert.equal(oversized.status,413);security(oversized);
 assert.equal(JSON.parse((await request('/api/ledger',{headers:auth})).body).revision,0);
 const sse=await request('/api/ledger/stream',{headers:auth,stream:true});assert.equal(sse.statusCode,200);
 assert.equal(sse.headers['x-accel-buffering'],'no');assert.match(sse.headers['content-type'],/text\/event-stream/);
 const first=await new Promise((resolve,reject)=>{sse.once('data',resolve);sse.once('error',reject);});assert.match(first.toString(),/"revision":0/);
 const ended=new Promise((resolve,reject)=>{sse.once('end',resolve);sse.once('error',reject);});
 const logout=await request('/api/session/logout',{method:'POST',headers:auth});assert.equal(logout.status,204);security(logout);assert.match(logout.headers['set-cookie'][0],/Max-Age=0/);
 sse.resume();
 let timer;try{await Promise.race([ended,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Revoked SSE session remained open')),5000);})]);}finally{clearTimeout(timer);sse.destroy();}
 assert.equal((await request('/api/ledger',{headers:auth})).status,401);
 console.log('Synthetic TLS proxy, secure cookie, origin, body limit and stream revocation passed');
}finally{
 if(child){child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});}
 if(proxy){proxy.closeAllConnections();await new Promise(r=>proxy.close(r));}
 await rm(dir,{recursive:true,force:true});
}
