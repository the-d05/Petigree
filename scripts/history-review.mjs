import assert from 'node:assert/strict';

// Wait until the first client submits, then let a separate signed-in client
// confirm the same day first. The losing client must refresh before retrying.
export async function checkHistoryReview(page,browser,origin,authorization,day){
 const peer=await browser.newContext();
 const endpoint=origin+'/api/history';
 const button=name=>page.getByRole('button',{name,exact:true});
 const mark=button('Mark complete'),clear=button('Clear completeness');
 const stamp='x-petigree-history';
 try{
  const login=await peer.request.post(origin+'/api/session/login',{headers:{origin,authorization}});
  assert.equal(login.status(),204);
  await page.getByLabel('Past log date').fill(day);
  await mark.click({trial:true,timeout:15000});
  const initial=await peer.request.get(endpoint);
  const reviewed=initial.headers()[stamp];
  assert(reviewed);
  // Pause the real fetch before the service worker sees it. Routing a
  // worker-controlled page cannot guarantee the order in all three engines.
  let competing,submitted;
  await page.exposeFunction('submitPeerMark',async value=>{
   submitted=value;
   competing=await peer.request.post(endpoint,{
    headers:{origin,[stamp]:reviewed},data:{day,complete:true}
   });
  });
  await page.evaluate(({endpoint,stamp})=>{
   const original=window.fetch;
   window.fetch=async function(input,init){
    const url=input instanceof Request?input.url:new URL(input,location.href).href;
    if(url===endpoint&&init?.method==='POST'){
     window.fetch=original;
     await window.submitPeerMark(new Headers(init.headers).get(stamp));
    }
    return original.call(window,input,init);
   };
  },{endpoint,stamp});
  const denied=page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST');
  await mark.click();
  const result=await denied;
  assert.equal(submitted,reviewed,'Both clients must submit the same review');
  assert.equal(competing.status(),200);
  assert(competing.headers()[stamp]);
  assert.notEqual(competing.headers()[stamp],reviewed);
  assert.equal(result.status(),409);
  await page.getByRole('alert').filter({hasText:'History changed'}).waitFor();
  await clear.click({trial:true});
  assert(await mark.isDisabled());
  assert.deepEqual(await (await peer.request.get(endpoint)).json(),[day]);
  await clear.click();
  await mark.click({trial:true,timeout:15000});
  assert.deepEqual(await (await peer.request.get(endpoint)).json(),[]);
  await mark.click();
  await clear.click({trial:true});
  assert.deepEqual(await (await peer.request.get(endpoint)).json(),[day]);
  await page.getByLabel('Past log date').fill('2000-01-01');
  await page.getByText('No servings recorded for this date.',{exact:true}).waitFor();
  assert(await mark.isDisabled());
  assert(await clear.isDisabled());
 }finally{await peer.close();}
}
