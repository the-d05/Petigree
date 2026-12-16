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
  let competing;
  const interleave=async route=>{
   if(route.request().method()==='POST'&&!competing){
    competing=await peer.request.post(endpoint,{
     headers:{origin,[stamp]:reviewed},data:{day,complete:true}
    });
   }
   await route.continue();
  };
  await page.route(endpoint,interleave);
  try{
   const denied=page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST');
   await mark.click();
   assert.equal((await denied).status(),409);
   assert.equal(competing.status(),200);
  }finally{await page.unroute(endpoint,interleave);}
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
