import {launchBrowser} from './test-browser.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'petigree-visual-'));
const origin='http://127.0.0.1:31983',password=randomUUID();
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'31983',ORIGIN:origin,PETIGREE_PASSWORD:password,PETIGREE_DB:join(dir,'test.sqlite')},stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<40;i++){try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready);
 browser=await launchBrowser();
 const output=process.env.PETIGREE_VISUAL_DIR??await mkdtemp(join(tmpdir(),'petigree-captures-'));
 await mkdir(output,{recursive:true});
 console.log(output);
 const failures=[];
 for(const [width,height] of [[1440,900],[800,1100],[360,800]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>failures.push(e.message));
  async function capture(name){
   if(!name.startsWith('Dialog'))await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:join(output,width+'-'+name+'.png'),animations:'disabled',fullPage:!name.startsWith("Dialog")});
   const over=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   if(over>0)failures.push({width,name,over});
  }
  await page.goto(origin);
  await capture('Login');
  await page.getByLabel('Household password').fill(password);
  await page.getByRole('button',{name:'Sign in'}).click();
  await page.waitForURL(origin+'/');
  await page.getByRole('button',{name:'Paté serve',exact:true}).first().waitFor();
  await page.locator(".food:enabled").first().waitFor();
  assert.equal(await page.locator('.eyes').evaluate(el=>getComputedStyle(el).animationName),'none');
  for(const [meal,labels] of Object.entries({'Breakfast':['Paté','Dry Food','Licky'],'Lunch':['Paté','Treats','Licky'],'Dinner':['Paté','Treats','Licky'],'Fourth Meal':['Paté','Dry Food','Licky'],'Bonus':['Dry Food','Treats','Licky']})){
   const section=page.locator('section').filter({has:page.getByRole('heading',{name:meal,exact:true})});
   assert.deepEqual(await section.locator('.food').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),labels.map(l=>l+' serve'));
   if(meal==='Breakfast')assert.match(await section.innerText(),/1\/8 cup/);
  }
  for(const name of ['Feeding','Journal','Care','Settings']){
   await page.getByRole('button',{name,exact:true}).click();
   const active=page.locator('nav [aria-current="page"]');
   assert.equal(await active.innerText(),name);
   await active.hover();
   assert.equal(await active.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(165, 217, 197)');
   await capture(name);
   if(name==='Settings'){
    await page.locator('details').evaluateAll(items=>items.forEach(item=>item.open=true));
    await capture('Expanded');
   }
   if(name==='Feeding'){
    // A focused control must stay above the fixed tab bar even on a short phone.
    const meals=await page.locator('.food:enabled').all();
    assert.equal(meals.length,15);
    await page.keyboard.press('Tab');
    await meals[0].focus();
    for(const [index,control] of meals.entries()){
     if(index)await page.keyboard.press('Tab');
     assert(await control.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return el===document.activeElement&&box.top>=0&&box.bottom<=document.querySelector('nav').getBoundingClientRect().top;
     }),'Obscured serving control at '+width);
    }
    for(const [label,dialog] of [['Dry Food serve','Dry'],['Treats serve','Treats']]){
     const trigger=page.getByRole('button',{name:label,exact:true}).first();
     await trigger.press('Enter');
     const modal=page.getByRole('dialog',{name:dialog==='Dry'?'Dry food serving':'Treat count'});
     await modal.waitFor();
     assert.equal(await modal.getAttribute('aria-modal'),'true');
     const firstControl=modal.locator('input:enabled,button:enabled').first();
     await firstControl.evaluate(el=>{if(el!==document.activeElement)throw Error('Missing initial modal focus');});
     await page.keyboard.press('Shift+Tab');
     assert(await modal.getByRole('button',{name:'Cancel',exact:true}).evaluate(el=>el===document.activeElement));
     await page.keyboard.press('Tab');
     assert(await firstControl.evaluate(el=>el===document.activeElement));
     await page.getByRole('button',{name:'Cancel',exact:true}).waitFor();
     await capture('Dialog'+dialog);
     await page.keyboard.press('Escape');
     await modal.waitFor({state:'detached'});
     assert(await trigger.evaluate(el=>el===document.activeElement),'Restore serving control focus after Escape');
    }
   }
  }
  const fixture={id:randomUUID(),at:new Date().toISOString(),kind:'observation',title:'Morning meal check',notes:'Synthetic record',dueAt:null,observation:{appetite:'usual',foodWaterMl:20}};
  assert.equal((await page.request.post(origin+'/api/care',{headers:{origin},data:fixture})).status(),200);
  await page.reload();
  const serving=page.getByRole('button',{name:'Paté serve',exact:true}).first();
  // Gate the real response inside the page. Service worker interception can
  // bypass Playwright routing. A visible optimistic row must remain disabled.
  await page.evaluate(()=>{
   const original=window.fetch;
   const gate=new Promise(resolve=>{window.releaseWrite=resolve;});
   window.fetch=async(input,init)=>{
    const response=await original.call(window,input,init);
    if(new URL(response.url).pathname==='/api/ledger'&&init?.method==='POST'){
     window.fetch=original;
     await gate;
    }
    return response;
   };
  });
  const write=page.waitForResponse(r=>r.url()===origin+'/api/ledger'&&r.request().method()==='POST');
  await serving.click();
  const served=page.getByRole('button',{name:'Paté served; hold to adjust'}).first();
  await served.waitFor();
  await page.getByRole('button',{name:'Journal',exact:true}).click();
  const history=page.getByRole('button',{name:/Paté.*unknown/}).first();
  try{
   assert.equal((await write).status(),200);
   await history.waitFor();
   assert(await history.isDisabled(),'Pending history must prevent corrections');
  }finally{await page.evaluate(()=>{window.releaseWrite();delete window.releaseWrite;});}
  await history.and(page.locator('button:enabled')).waitFor();
  const confirmed=await (await page.request.get(origin+'/api/ledger')).json();
  assert.equal(Object.values(confirmed.records).filter(r=>r.consumed===null).length,1);
  await capture('DiaryPopulated');
  await history.press('Enter');
  const slider=page.getByRole('slider',{name:'Accessible portion adjustment'});
  await slider.waitFor();
  assert(await slider.evaluate(el=>el===document.activeElement));
  await slider.press('Home');
  for(let step=0;step<=8;step++){
   if(step)await slider.press('ArrowRight');
   assert.equal(await slider.getAttribute('aria-valuetext'),step+' of 8 eighths, '+(step*12.5)+' percent');
  }
  const ring=page.getByRole('group',{name:'Consumption adjustment'});
  const removal=ring.getByRole('button',{name:'Remove, record selected portion'});
  await removal.waitFor();
  const visible=await removal.evaluate(el=>{const box=el.getBoundingClientRect(),panel=el.closest('.dial').getBoundingClientRect();return box.bottom<=Math.min(innerHeight,panel.bottom)+1&&box.top>=panel.top;});
  assert(visible,'Removal control should be visible at standard viewport '+width);
  await capture('DialogRing');
  await page.keyboard.press('Escape');
  await ring.waitFor({state:'detached'});
  assert(await history.evaluate(el=>el===document.activeElement),'Restore Journal control focus after Escape');
  await page.getByRole('button',{name:'Feeding',exact:true}).click();
  await served.click();
  await serving.waitFor();
  await page.getByRole('button',{name:'Care',exact:true}).click();
  await capture('CarePopulated');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const panel=page.getByRole('region',{name:'Private care retention'});
  await panel.getByRole('combobox').selectOption(fixture.id);
  await panel.getByRole('button',{name:'Preview deletion'}).click();
  await panel.getByRole('checkbox').waitFor();
  await capture('RetentionPreview');
  await panel.getByRole('button',{name:'Cancel deletion'}).click();
  const privacy=page.getByRole('region',{name:'Feeding history privacy'});
  await privacy.getByRole('button',{name:'Preview feeding history deletion'}).click();
  const deletion=privacy.getByRole('button',{name:'Permanently delete feeding history'});
  await deletion.waitFor();assert(await deletion.isDisabled());
  await privacy.scrollIntoViewIfNeeded();await capture('DialogFeedingRetention');
  await privacy.getByRole('button',{name:'Cancel feeding deletion'}).click();
  for(const [name,path] of [['Report','/report'],['Emergency','/report/emergency']]){
   assert.equal((await page.goto(origin+path)).status(),200);
   await capture(name);
  }
  await page.close();
 }
 assert.deepEqual(failures,[]);
}finally{
 if(browser)await browser.close();
 child.kill();
 await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r);});
 await rm(dir,{recursive:true,force:true});
}
