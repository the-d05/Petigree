import assert from 'node:assert/strict';
export async function offlineResetDevice(browser,origin,password){
 const remote=await browser.newContext({viewport:{width:800,height:1100}});
 try{
  const tablet=await remote.newPage();
  await tablet.goto(origin);
  await tablet.getByLabel('Household password').fill(password);
  await tablet.getByRole('button',{name:'Sign in'}).click();
  await tablet.waitForURL(origin+'/');
  await tablet.getByRole('button',{name:'Settings',exact:true}).click();
  await tablet.getByRole('button',{name:'Enable offline restart'}).click();
  await tablet.getByRole('button',{name:'Remove local feeding copy'}).waitFor();
  await tablet.getByRole('button',{name:'Feeding',exact:true}).click();
  await tablet.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await tablet.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const before=await (await remote.request.get(origin+'/api/ledger')).json();
  await remote.setOffline(true);
  const bonus=tablet.locator('section').filter({has:tablet.getByRole('heading',{name:'Bonus',exact:true})});
  await bonus.locator('.food').filter({hasText:'Licky'}).click();
  await tablet.getByText('1 pending record(s).',{exact:false}).waitFor();
  return {async verify(reset){
   await remote.setOffline(false);
   const review=tablet.getByRole('button',{name:'Review pending entries'});
   await review.waitFor({timeout:15000});
   await review.click();
   await tablet.getByRole('alert').filter({hasText:'Feeding history was reset'}).waitFor();
   const snapshot=await tablet.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('petigree-outbox',2);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{const db=open.result;const read=db.transaction('snapshot').objectStore('snapshot').get('feeding');read.onsuccess=()=>{resolve(read.result??null);db.close();};read.onerror=()=>reject(read.error);};
   }));
   assert.equal(snapshot,null,'Pre-reset trusted snapshot must be removed upon reconnect');
   assert.notEqual(reset.generation,before.generation);
   const read=async()=>await (await remote.request.get(origin+'/api/ledger')).json();
   assert.deepEqual((await read()).records,{});
   tablet.once('dialog',dialog=>dialog.accept());
   await tablet.getByRole('checkbox',{name:'Discard this pending entry'}).check();
   await tablet.getByRole('button',{name:'Apply reviewed entries'}).click();
   await review.waitFor({state:'detached'});
   assert.equal((await read()).revision,reset.revision);
   assert.deepEqual((await read()).events,[]);
   await tablet.reload();
   await tablet.getByRole('button',{name:'Settings',exact:true}).click();
   await tablet.getByRole('button',{name:'Enable offline restart'}).waitFor();
  },close:()=>remote.close()};
 }catch(error){await remote.close();throw error;}
}
