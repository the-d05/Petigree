import {localState} from './queued-reconnect.mjs';
import {checkHistoryReview} from './history-review.mjs';
import {launchBrowser} from './test-browser.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'petigree-midnight-'));
const origin='http://127.0.0.1:32027',password=randomUUID();
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'32027',ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:join(dir,'test.sqlite')},stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<40;i++){try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready);
 browser=await launchBrowser();
 const context=await browser.newContext({viewport:{width:800,height:1100},timezoneId:'America/Los_Angeles'});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Seed before connecting the live page. Every ledger write can start an SSE refresh.
 const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
 const login=await context.request.post(origin+'/api/session/login',{headers:{origin,authorization}});
 assert.equal(login.status(),204);
 page.setDefaultTimeout(5000);
 const api=context.request;
 const get=async path=>(await api.get(origin+path)).json();
 const profile=await get('/api/profile');
 profile.zone='UTC';
 profile.target={min:170,max:210,source:'Synthetic reference'};
 for(const [name,product] of Object.entries(profile.foods)){
  Object.assign(product,{verified:true,adequacy:name==='chase'?'supplemental':'complete',source:'Synthetic label',kcalPerServing:{pate:30,dry:40,chase:1,lickable:10}[name]});
 }
 const update=await api.put(origin+'/api/profile',{headers:{origin},data:profile});
 assert.equal(update.status(),200);
 const {foods}=await update.json();
 const version=({id,category,kcalPerServing,adequacy,verified})=>({id,category,kcalPerServing,adequacy,verified});
 const send=async(action,expected,hours)=>{
  const res=await api.post(origin+'/api/ledger',{headers:{origin},data:{eventId:randomUUID(),action,at:new Date(Date.now()-hours*3600000).toISOString(),expected}});
  assert.equal(res.status(),200);
 };
 const serve=(id,category,meal)=>({id,petId:'default',type:'serve',meal,food:version(foods[category]),offered:1});
 await send({...serve('grazing','dry','fourth'),dryMode:'top-up'},0,50);
 await send({type:'observe',id:'grazing',consumed:.25},1,49);
 await send(serve('earlier','pate','breakfast'),2,28);
 await send({type:'observe',id:'earlier',consumed:.5},3,27);
 await send(serve('later','pate','dinner'),4,26);
 const result=await (await api.post(origin+'/api/plan',{headers:{origin}})).json();
 const suggested=result.result.items.reduce((n,item)=>n+foods[item.category].kcalPerServing*item.quantity,0);
 assert.equal(result.result.kcal,suggested+30);
 const firstPlan=page.waitForResponse(r=>r.url()===origin+'/api/plan'&&r.request().method()==='POST');
 await page.goto(origin);
 assert.equal((await firstPlan).status(),200);
 await page.getByText(/Available includes 30.0 known kcal/).waitFor();
 await page.reload();
 await page.getByText(/Available includes 30.0 known kcal/).waitFor();
 const projection=page.locator("section").filter({has:page.getByRole("heading",{name:"Remaining-day plan reference"})});
 assert((await projection.innerText()).includes(result.result.kcal.toFixed(1)+" kcal"));
 assert.deepEqual(await page.locator('.summary strong').allTextContents(),['0.0','0.0','30.0']);
 // Reconnect and activate in the same turn, before the disabled state
 // reaches the DOM. Neither action should close the dialog or enqueue food.
 const button=(root,name)=>root.getByRole('button',{name,exact:true});
 const reconnectDuringClick=async control=>{
  await control.click({trial:true});
  await control.evaluate(node=>{
   window.dispatchEvent(new Event('online'));
   node.click();
  });
  await control.click({trial:true,timeout:15000});
 };
 // Abort after the object-store add succeeds but before commit. A request
 // success alone is not proof the user's entry is safe to dismiss.
 async function abortDraft(dialog,label){
  const before=await localState(page);
  await page.evaluate(()=>{
   const add=IDBObjectStore.prototype.add;
   IDBObjectStore.prototype.add=function(...args){
    if(this.name!=='requests')return add.apply(this,args);
    IDBObjectStore.prototype.add=add;
    const request=add.apply(this,args);
    request.addEventListener('success',()=>this.transaction.abort(),{once:true});
    return request;
   };
  });
  await button(dialog,label).click();
  const alert=dialog.getByRole('alert').filter({hasText:'Feeding change not saved'});
  await alert.waitFor();
  assert(await alert.evaluate(node=>node===document.activeElement));
  assert.deepEqual((await localState(page)).ids,before.ids);
  assert.equal((await get('/api/ledger')).revision,5);
 }
 const breakfast=page.locator('section').filter({has:page.getByRole('heading',{name:'Breakfast',exact:true})});
 await button(breakfast,'Dry Food serve').click();
 const dry=page.getByRole('dialog',{name:'Dry food serving'});
 await reconnectDuringClick(button(dry,'Add top-up'));
 await abortDraft(dry,'Add top-up');
 assert(await button(dry,'Replace reconciled food').isDisabled());
 const grazing=(await get('/api/ledger')).records.grazing;
 const when=await page.evaluate(at=>new Date(at).toLocaleString(undefined,{timeZone:'UTC'}),grazing.servedAt);
 const reconcile=button(dry,'Reconcile Fourth Meal · '+when+' · 0.25 of 1 observed');
 await reconnectDuringClick(reconcile);
 await reconcile.click();
 assert.equal(await page.getByRole('slider',{name:'Accessible portion adjustment'}).inputValue(),'2');
 const adjustment=page.getByRole('dialog',{name:'Adjust recorded consumption'});
 const portion=adjustment.getByRole('slider');
 await portion.fill('3');
 await abortDraft(adjustment,'Record observed portion');
 assert.equal(await portion.inputValue(),'3');
 await button(page,'Close').click();
 const lunch=page.locator('section').filter({has:page.getByRole('heading',{name:'Lunch',exact:true})});
 // Closing a correction must not swallow the next keyboard activation.
 await button(lunch,'Treats serve').click({trial:true});
 await button(lunch,'Treats serve').press('Enter');
 const treats=page.getByRole('dialog',{name:'Treat count'});
 const count=treats.getByLabel('Pieces (whole count)');
 await count.fill('17');
 await reconnectDuringClick(button(treats,'Record'));
 await abortDraft(treats,'Record');
 assert.equal(await count.inputValue(),'17');
 await button(treats,'Cancel').click();
 assert.equal((await get('/api/ledger')).revision,5);
 await page.getByRole('button',{name:'Journal',exact:true}).click();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:/Finalized.*Paté.*0[.]5/}).click();
 await abortDraft(adjustment,'Remove, record selected portion');
 assert.equal(await portion.inputValue(),'4');
 const saved=page.waitForResponse(r=>r.url()===origin+'/api/ledger'&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Remove, record selected portion'}).click();
 assert.equal((await saved).status(),200);
 const {records,revision}=await get('/api/ledger');
 assert.equal(revision,6);
 assert.equal(records.earlier.unresolved,0);
 assert.equal(records.earlier.discarded,.5);
 assert.equal(records.earlier.consumed,.5);
 assert.equal(records.grazing.consumed,.25);
 await checkHistoryReview(page,browser,origin,authorization,records.earlier.servedAt.slice(0,10));
 // Keep upcoming meals in the fixture regardless of the CI worker's clock.
 const future=await get('/api/profile');
 const offset=((6-new Date().getUTCHours()+36)%24)-12;
 future.zone=offset===0?'UTC':'Etc/GMT'+(offset<0?'+':'-')+Math.abs(offset);
 future.target={min:900,max:910,source:'Synthetic unreachable target'};
 assert.equal((await api.put(origin+'/api/profile',{headers:{origin},data:future})).status(),200);
 const review=await (await api.post(origin+'/api/plan',{headers:{origin}})).json();
 assert.equal(review.result.feasible,false);
 assert(review.result.items.length>0);
 await page.reload();
 await page.getByText(/Projected energy falls below/).waitFor();
 await page.locator('.food:enabled').first().click({trial:true});
 assert.equal(await page.locator('.food').filter({hasText:'Suggested'}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('Cross-day availability, numeric projection and wet reconciliation passed');
}finally{
 if(browser)await browser.close();
 child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});
 await rm(dir,{recursive:true,force:true});
}
