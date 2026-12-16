// Run after a production build. Only generated data and a temporary origin.
import {seed} from './household-fixture.mjs';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
async function measure(years,path){
 const {events}=seed(path,years);
 const port=String(32700+years),origin='http://127.0.0.1:'+port,password=randomUUID();
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:port,ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:path},stdio:['ignore','pipe','inherit']});
 const closed=once(child,'close');
 const context=await browser.newContext({viewport:{width:800,height:1100}});
 try{
  await Promise.race([once(child.stdout,'data'),closed.then(()=>{throw Error('Service exited early');})]);
  child.stdout.resume();
  const response=await context.request.post(origin+'/api/session/login',{headers:{origin,authorization:'Basic '+Buffer.from('petigree:'+password).toString('base64')}});
  assert.equal(response.status(),204);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const cdp=await context.newCDPSession(page);
  const result={years,events,engine:browser.version()};
  const button=name=>page.getByRole('button',{name,exact:true});
  const status=name=>page.getByText(name,{exact:true}).waitFor();
  async function time(label,work){
   const start=performance.now();
   await work();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   result[label+'Ms']=Math.round(performance.now()-start);
  }
  await time('cold',async()=>{
   await page.goto(origin);
   await status('Synchronized');
   await page.locator('.food:enabled').first().waitFor();
  });
  await time('journal',async()=>{
   await button('Journal').click();
   await status('1 to 25 of '+(events/10*6));
  });
  await time('nextPage',async()=>{
   await button('Older').click();
   await status('26 to 50 of '+(events/10*6));
  });
  await button('Settings').click();
  await time('trust',async()=>{
   await button('Enable offline restart').click();
   await button('Remove local feeding copy').click({trial:true});
  });
  await button('Feeding').click();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await time('localOffer',async()=>{
   await page.locator('section').filter({has:page.getByRole('heading',{name:'Dinner',exact:true})}).getByRole('button',{name:'Paté serve',exact:true}).click();
   await status('Saved locally');
  });
  await time('offlineReload',async()=>{
   await page.reload();
   await status('Saved locally');
   await page.getByText('1 pending record(s).',{exact:false}).waitFor();
   await page.getByRole('button',{name:'Paté served; hold to adjust',exact:true}).waitFor();
  });
  result.storageBytes=(await page.evaluate(()=>navigator.storage.estimate())).usage;
  result.usedHeapBytes=(await cdp.send('Runtime.getHeapUsage')).usedSize;
  await time('reconnect',async()=>{
   await context.setOffline(false);
   await status('Synchronized');
   await page.locator('.food:enabled').first().waitFor();
  });
  const state=await (await context.request.get(origin+'/api/ledger')).json();
  assert.equal(state.revision,events+1);
  assert.equal(state.events.at(-1).changes.at(-1).after.food.category,'pate');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(result));
 }finally{
  await context.close();
  if(child.exitCode===null)child.kill();
  await closed;
 }
}
try{
 for(const years of [1,5,10]){
  const dir=await mkdtemp(join(tmpdir(),'petigree-browser-years-'));
  try{await measure(years,join(dir,'fixture.sqlite'));}
  finally{await rm(dir,{recursive:true,force:true});}
 }
}finally{await browser.close();}
