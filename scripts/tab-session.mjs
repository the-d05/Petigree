import assert from 'node:assert/strict';

// The other tab holds an edit dialog, so the regular five-second poll is
// suspended. It must still leave the private page on local sign-out.
export async function checkTabSignOut(page,origin){
 const context=page.context(),other=await context.newPage();
 const button=(tab,name)=>tab.getByRole('button',{name,exact:true});
 try{
  await button(page,'Settings').click();
  await button(page,'Enable offline restart').click();
  await button(page,'Remove local feeding copy').waitFor();
  await other.goto(origin);
  await other.locator('.food:enabled').first().waitFor();
  await button(other,'Journal').click();
  await other.getByRole('button',{name:/Paté.*unknown/}).first().click();
  await other.getByRole('dialog',{name:'Adjust recorded consumption'}).waitFor();
  await button(page,'Sign out').click();
  await Promise.all([page.waitForURL(origin+'/login'),other.waitForURL(origin+'/login')]);
  assert.equal((await context.request.get(origin+'/api/ledger')).status(),401);
  const cleared=await other.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('petigree-outbox',2);
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result;
    const read=db.transaction('snapshot').objectStore('snapshot').count('feeding');
    read.onsuccess=()=>{db.close();resolve(read.result===0);};
    read.onerror=()=>{db.close();reject(read.error);};
   };
  }));
  assert.equal(cleared,true,'Signing out must remove the trusted snapshot');
 }finally{await other.close();}
}
