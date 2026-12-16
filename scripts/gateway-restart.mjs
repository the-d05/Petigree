import {checkDeviceSetup} from './device-setup.mjs';
import {localState} from './queued-reconnect.mjs';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';

// Browser routing can miss service-worker requests. Use a disposable loopback
// gateway so real navigations and API failures reach the installed worker.
export async function checkGatewayRestart(browser,origin,password){
 const backend=new URL(origin);
 assert.equal(backend.hostname,'127.0.0.1');
 const context=await browser.newContext();
 let mode='online',base,withheld=0,substituted=0,recordRepairs=false;
 const repairs=[];
 const gateway=createServer((req,res)=>{
  if(mode==='stalled'&&req.url==='/'){
   res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
   res.write('<!doctype html><title>Partial document</title>');
   return;
  }
  if(mode==='silent'&&req.url==='/api/session/status'){
   res.writeHead(503);res.end();return;
  }
  // Track the explicit repair exercise separately from initial navigation,
  // which legitimately fetches scripts with the page's session cookie.
  if(recordRepairs&&['substituted-script','changed-build','repair'].includes(mode)&&
     (req.url==='/offline-shell'||req.url.endsWith('.js'))){
   repairs.push({path:req.url,authenticated:!!(req.headers.cookie||req.headers.authorization),mode});
  }
  // Only substitute public worker downloads, not the authenticated page's scripts.
  if(mode==='substituted-script'&&req.url.startsWith('/_app/immutable/')&&req.url.endsWith('.js')&&!req.headers.cookie&&!req.headers.authorization){
   substituted++;
   res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
   res.end('<html>Synthetic gateway error</html>');return;
  }
  if((mode==='substituted-script'||mode==='changed-build'||mode==='repair')&&(req.url==='/offline-shell'||req.url.endsWith('.js'))){
   if(mode==='changed-build'&&req.url==='/offline-shell'){
    res.writeHead(200,{'content-type':'text/html','x-petigree-shell':'other-release'});
    res.end('<html>Other release</html>');return;
   }
  }
  if(!['online','silent','changed-build','repair','substituted-script'].includes(mode)){
   const status=mode==='stalled'?503:mode;
   res.writeHead(status,{'content-type':'text/plain','cache-control':'no-store'});
   res.end('Synthetic gateway '+status);
   return;
  }
  const headers={...req.headers,host:backend.host};
  if(headers.origin===base)headers.origin=origin;
  const upstream=request({host:backend.hostname,port:backend.port,method:req.method,path:req.url,headers},response=>{
   if(mode==='silent'&&req.method==='POST'&&req.url==='/api/ledger'&&response.statusCode===200){
    withheld++;
    response.resume();
    return;
   }
   res.writeHead(response.statusCode,response.headers);
   response.pipe(res);
  });
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
  res.on('close',()=>upstream.destroy());
  req.pipe(upstream);
 });
 try{
  gateway.listen(0,'127.0.0.1');
  await once(gateway,'listening');
  base='http://127.0.0.1:'+gateway.address().port;
  const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
  const login=await context.request.post(base+'/api/session/login',{headers:{origin:base,authorization}});
  assert.equal(login.status(),204);
  const {name}=await (await context.request.get(base+'/api/profile')).json();
  let page=await context.newPage();
  mode='substituted-script';
  await page.goto(base+'/');
  await page.locator('.food:enabled').first().waitFor();
  // The initial install must fail, despite the gateway returning HTTP 200.
  // Wait for the failed registration rather than relying on a fixed delay.
  for(let i=0;i<100&&!substituted;i++)await new Promise(resolve=>setTimeout(resolve,100));
  assert(substituted>0,'Worker must encounter a substituted script during installation');
  await page.waitForFunction(async()=>{
   const registration=await navigator.serviceWorker.getRegistration();
   return !registration||(!registration.installing&&!registration.waiting&&!registration.active);
  },{},{timeout:10000});
  assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),false);
  mode='online';
  await page.reload();
  await page.locator('.food:enabled').first().waitFor();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Enable offline restart'}).click();
  await page.getByRole('button',{name:'Remove local feeding copy'}).click({trial:true});
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);

  recordRepairs=true;
  await checkDeviceSetup(page,value=>{mode=value;});
  recordRepairs=false;
  assert(repairs.some(r=>r.path==='/offline-shell'));
  assert(repairs.some(r=>r.path.endsWith('.js')));
  assert(repairs.some(r=>r.mode==='substituted-script'&&r.path.endsWith('.js')));
  assert.deepEqual(repairs.filter(r=>r.authenticated),[]);

  // Commit upstream without delivering a single response header. The
  // browser must release the replay lock and retry the original event ID.
  const ledger=async()=>await (await context.request.get(base+'/api/ledger')).json();
  const before=await ledger();
  await page.getByRole('button',{name:'Feeding',exact:true}).click();
  const bonus=page.locator('section').filter({has:page.getByRole('heading',{name:'Bonus',exact:true})});
  mode='silent';
  await bonus.locator('.food').filter({hasText:'Licky'}).click();
  await page.getByRole('alert').filter({hasText:'Record pending'}).waitFor({timeout:16000});
  assert.equal(withheld,1);
  const pending=await localState(page);
  assert.equal(pending.ids.length,1);
  assert.equal(pending.revision,before.revision);
  assert.equal((await ledger()).events.at(-1).id,pending.ids[0]);
  mode='online';
  await page.getByRole('button',{name:'Retry sync'}).click();
  await page.getByText('Synchronized',{exact:true}).waitFor({timeout:8000});
  assert.equal((await ledger()).revision,before.revision+1);
  assert.deepEqual((await localState(page)).ids,[]);

  for(const outage of [502,503,504,'stalled']){
   await page.close();
   mode=outage;
   page=await context.newPage();
   const response=await page.goto(base+(outage===504?'/offline-shell':'/'),{timeout:12000});
   assert(response.fromServiceWorker());
   assert.equal(response.status(),200);
   await page.getByText(/Offline\. Feeding changes/).waitFor({timeout:6000});
   await page.getByRole('heading',{level:1}).filter({hasText:name}).waitFor({timeout:6000});
   await page.locator('.food:enabled').first().waitFor({timeout:6000});
   assert(await page.evaluate(()=>navigator.onLine));
  }
  const paths=await page.evaluate(async()=>{
   const paths=[];
   for(const key of await caches.keys()){
    for(const req of await (await caches.open(key)).keys())paths.push(new URL(req.url).pathname);
   }
   return paths;
  });
  assert(paths.includes('/offline-shell'));
  assert(!paths.some(p=>p==='/'||p==='/login'||p.startsWith('/api/')||p.startsWith('/report')));
  for(const [path,status] of [['/report',503],['/login',502],['/',401],['/offline-shell',403],['/',500]]){
   mode=status;
   const response=await page.goto(base+path);
   assert.equal(response.status(),status);
   assert.equal(await page.locator('body').innerText(),'Synthetic gateway '+status);
  }
  mode='online';
  const logout=await context.request.post(base+'/api/session/logout',{headers:{origin:base}});
  assert.equal(logout.status(),204);
  await page.goto(base+'/');
  await page.waitForURL(base+'/login',{timeout:6000});
  await page.getByLabel('Household password').waitFor();
 }finally{
  await context.close();
  gateway.close();
  gateway.closeAllConnections();
 }
}
