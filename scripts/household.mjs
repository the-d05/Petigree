import {launchBrowser} from './test-browser.mjs';
import {checkQueuedReconnect} from './queued-reconnect.mjs';
import {checkSessionRecovery} from './session-recovery.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'petigree-household-'));
const origin='http://127.0.0.1:32017',password=randomUUID();
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'32017',ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:join(dir,'test.sqlite')},stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<40;i++){try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready);
 browser=await launchBrowser();
 const context=await browser.newContext({viewport:{width:800,height:1100},serviceWorkers:'block'});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);
 await page.getByLabel('Household password').fill(password);
 await page.getByRole('button',{name:'Sign in'}).click();
 await page.waitForURL(origin+'/');
 page.setDefaultTimeout(5000);
 const button=name=>page.getByRole('button',{name,exact:true});
 const archive=async()=>{const r=await context.request.get(origin+'/api/export');assert.equal(r.status(),200);return r.json();};
 const breakfast=page.locator('section').filter({has:page.getByRole('heading',{name:'Breakfast',exact:true})});
 const food=page.getByRole('group',{name:'Paté',exact:true});
 async function calibrate(grams){
  await button('Settings').click();
  await page.locator('summary').filter({hasText:/^Paté ·/}).click();
  await food.locator('summary').click();
  await food.getByLabel('Product name').fill('Synthetic recipe');
  await food.getByLabel('Manufacturer').fill('Fixture lab');
  await food.getByLabel('Energy (kcal/kg)').fill('1000');
  await food.getByLabel('Sample weight (g)').fill(String(grams));
  await food.getByLabel('Units weighed').fill('4');
  await food.getByLabel('Units weighed').blur();
  assert.equal(await food.getByLabel('Energy per unit (kcal)').inputValue(),String(grams/4));
  await food.getByLabel('Adequacy').selectOption('complete');
  await food.getByLabel('Source').fill('Synthetic label');
  await food.getByLabel('Verified against label').check();
  await button('Save settings').click();
  await breakfast.waitFor();
  const {profile}=await archive();
  assert.equal(profile.foods.pate.kcalPerServing,grams/4);
  assert.equal(profile.foods.pate.verified,true);
  return profile.foods.pate.id;
 }
 const first=await calibrate(120);
 const saved=page.waitForResponse(r=>r.url()===origin+'/api/ledger'&&r.request().method()==='POST');
 await breakfast.getByRole('button',{name:'Paté serve',exact:true}).click();
 assert.equal((await saved).status(),200);
 const second=await calibrate(160);
 await page.reload();
 await breakfast.getByRole('button',{name:'Paté served; hold to adjust'}).waitFor();
 assert.equal((await archive()).profile.foods.pate.manufacturer,'Fixture lab');
 await page.getByText(/Projected full-day energy/).waitFor();
 await page.getByText('Observed',{exact:true}).waitFor();
 assert.notEqual(second,first);
 const {ledger,productHistory}=await archive();
 const [serving]=Object.values(ledger.records);
 assert.equal(serving.food.id,first);
 assert.equal(serving.food.kcalPerServing,30);
 assert.deepEqual(productHistory.filter(v=>[first,second].includes(v.product.id)).map(v=>v.product.sampleGrams),[120,160]);
 await button('Care').click();
 const form=page.locator('form').filter({has:page.getByLabel('Title',{exact:true})});
 const title=form.getByLabel('Title');
 const type=form.locator('select').first();
 const record=button('Record');
 async function submit(){
  const saved=page.waitForResponse(r=>r.url()===origin+'/api/care'&&r.request().method()==='POST'&&r.status()===200);
  await record.click();await saved;
  await page.waitForFunction(el=>el.value==='',await title.elementHandle());
 }
 await type.selectOption('medication');
 await title.fill('Example A');
 await submit();
 await title.fill('example  a');
 async function respond(accept){
  let warning;
  page.once('dialog',async d=>{warning=d.message();await (accept?d.accept():d.dismiss());});
  if(accept)await submit();
  else{
   const warningResponse=page.waitForResponse(r=>r.url()===origin+'/api/care'&&r.status()===409);
   await record.click();await warningResponse;
   await page.waitForFunction(el=>!el.disabled,await record.elementHandle());
  }
  assert.match(warning,/Possible duplicate/);
 }
 await respond(false);
 assert.equal((await archive()).care.length,1);
 await respond(true);
 assert.equal((await archive()).care.length,2);
 await type.selectOption('observation');
 await title.fill('Evening check');
 await form.getByLabel('Appetite').selectOption('usual');
 await form.getByLabel('Preference').selectOption('preferred');
 await form.getByLabel('Enrichment').selectOption('participated');
 await form.getByLabel('Meal participation').selectOption('partial');
 await form.getByLabel('Estimated moisture').fill('0');
 await submit();
 await page.locator('p').filter({hasText:'Evening check'}).getByRole('button',{name:'Correct record'}).click();
 assert.equal(await form.getByLabel('Estimated moisture').inputValue(),'0');
 await form.getByLabel('Estimated moisture').fill('12');
 await form.getByLabel('Correction reason').fill('Updated measurement');
 await button('Save correction').click();
 await page.getByText('Corrected: Updated measurement').waitFor();
 await page.reload();
 const {care,careAudit}=await archive();
 assert.equal(care.length,3);assert.equal(careAudit.length,4);
 assert.equal(careAudit[2].observation.foodWaterMl,0);
 assert.equal(care[2].supersedes,careAudit[2].id);
 assert.deepEqual(care[2].observation,{appetite:'usual',preference:'preferred',enrichment:'participated',participation:'partial',foodWaterMl:12});
 await button('Care').click();
 for(const kind of ['vet','vaccination','grooming']){
  await type.selectOption(kind);
  await title.fill('Synthetic '+kind);
  await submit();
 }
 for(const [kind,value] of [['weight',0],['weight',-1],['bcs',0],['bcs',1.5],['bcs',10]]){
  const response=await context.request.post(origin+'/api/care',{headers:{origin},data:{
   kind,id:randomUUID(),at:new Date().toISOString(),title:'Invalid sample',notes:'',dueAt:null,
   [kind==='weight'?'weightKg':'bcs']:value
  }});
  assert.equal(response.status(),400);
 }
 for(const [kind,value] of [['weight',4],['weight',4.1],['bcs',1],['bcs',9]]){
  await type.selectOption(kind);
  await title.fill('Synthetic '+kind);
  await form.getByLabel(kind==='weight'?/Weight \(kg\)/:/Body condition/).fill(String(value));
  await submit();
 }
 await type.selectOption('observation');
 await title.fill('Later appetite');
 await form.getByLabel('Appetite').selectOption('lower');
 await submit();
 const latest=(await archive()).care;
 assert.deepEqual(latest.slice(3).map(r=>r.kind),['vet','vaccination','grooming','weight','weight','bcs','bcs','observation']);
 assert.deepEqual(latest.filter(r=>r.kind==='bcs').map(r=>r.bcs),[1,9]);
 await button('Journal').click();
 await page.getByText('Review recent weights (kg): 4 → 4.1').waitFor();
 await page.getByText('Review recent appetite: usual → lower').waitFor();
 await page.getByText('Evening check',{exact:true}).waitFor();
 const trends=page.getByRole('region',{name:'Care trends'});
 await trends.getByLabel('Care summary period').selectOption({label:'365 days'});
 assert.match(await trends.innerText(),/12[.]0 mL across recorded entries/);
 assert.match(await trends.innerText(),/preferred × 1/);
 await page.getByLabel('Serving date').fill('2000-01-01');
 await page.getByText('No servings recorded for this selection.').waitFor();
 await button('Show all dates').click();
 await page.getByRole('button',{name:/Paté.*unknown/}).waitFor();
 await button('Care').click();
 await page.locator('p').filter({hasText:'Later appetite'}).getByRole('button',{name:'Correct record'}).click();
 await title.fill('Unsaved care draft');
 const source=latest.find(row=>row.title==='Later appetite');
 const remoteEdit=await context.request.post(origin+'/api/care',{headers:{origin},data:{
  ...source,id:randomUUID(),title:'Updated appetite',supersedes:source.id,correctionReason:'Another tablet'
 }});
 assert.equal(remoteEdit.status(),200);
 await button('Settings').click();
 const name=page.getByLabel('Pet name');
 await name.fill('Unsubmitted draft');
 const profile=(await archive()).profile;
 const remote=await context.request.put(origin+'/api/profile',{headers:{origin},data:{...profile,name:'Second tablet',zone:'UTC'}});
 assert.equal(remote.status(),200);
 const discard=button('Discard draft and load latest settings');
 await discard.waitFor({timeout:15000});
 assert.equal(await name.inputValue(),'Unsubmitted draft');
 assert(await button('Save settings').isDisabled());
 await discard.click();
 assert.equal(await name.inputValue(),'Second tablet');
 assert.equal(await page.getByLabel('Timezone').inputValue(),'UTC');
 assert(await button('Save settings').isEnabled());
 // Partial reference edits must never silently turn numerical planning off.
 const saveSettings=button('Save settings');
 await page.locator('summary').filter({hasText:'Nutrition and planning'}).click();
 const minimum=page.getByLabel('Minimum kcal',{exact:true});
 await minimum.fill('180');
 await saveSettings.click();
 await page.getByRole('alert').filter({hasText:'Enter both energy limits'}).waitFor();
 await page.getByLabel('Maximum kcal',{exact:true}).fill('220');
 const preferred=page.getByLabel('Preferred daily kcal',{exact:true});
 await preferred.fill('200');
 await preferred.fill('');
 await minimum.fill('');
 await page.getByLabel('Maximum kcal',{exact:true}).fill('');
 const beforeRetry=(await archive()).profile;
 await name.fill('Retry tablet');
 const profileUrl=origin+'/api/profile';
 let writes=0,release;
 const delayed=new Promise(resolve=>{release=resolve;});
 const intercept=async route=>{
  if(route.request().method()!=='PUT')return route.continue();
  writes++;
  if(writes===1)return route.abort('failed');
  await delayed;
  await route.continue();
 };
 await page.route(profileUrl,intercept);
 try{
  await saveSettings.click();
  await page.getByRole('alert').filter({hasText:'Could not confirm the settings change'}).waitFor();
  assert.deepEqual((await archive()).profile,beforeRetry);
  await button('Feeding').click();
  await button('Settings').click();
  assert.equal(await name.inputValue(),'Retry tablet');
  const submitting=page.waitForRequest(r=>r.url()===profileUrl&&r.method()==='PUT');
  await saveSettings.click();
  await submitting;
  assert(await saveSettings.isDisabled());
  assert(await name.isDisabled());
  // Also guard a second submit dispatched independently of the button.
  await saveSettings.evaluate(el=>el.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  release();
  await breakfast.waitFor();
  const afterRetry=(await archive()).profile;
  assert.equal(afterRetry.revision,beforeRetry.revision+1);
  assert.equal(afterRetry.name,'Retry tablet');
  assert.equal(writes,2);
 }finally{
  release();
  await page.unroute(profileUrl,intercept);
 }
 await page.getByText(/Recorded plan:/).waitFor({timeout:12000});
 await button('Care').click();
 await page.getByText('Updated appetite',{exact:true}).waitFor({timeout:12000});
 assert.equal(await title.inputValue(),'Unsaved care draft');
 assert(await button('Save correction').isDisabled());
 await button('Cancel correction').click();
 await page.goto(origin+'/report');
 await page.getByText(/Estimated food moisture: 12 mL/).waitFor();
 assert(!((await page.locator('body').innerText()).includes('Estimated food moisture: 0 mL')));
 await checkQueuedReconnect(page,origin);
 // A failed private write must expire local access before the next poll.
 await button('Care').click();
 await page.getByLabel('Title',{exact:true}).fill('Synthetic expired session');
 await page.route(origin+'/api/care',route=>route.fulfill({status:401,body:''}));
 await button('Record').click();
 await page.waitForURL(origin+'/login',{timeout:4000});
 await checkSessionRecovery(browser,origin,password);
 assert.deepEqual(errors,[]);
 console.log('Household calibration, product history, medication, observation correction, report, queued reconnect and session expiry passed');
}finally{
 if(browser)await browser.close();
 child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});
 await rm(dir,{recursive:true,force:true});
}
