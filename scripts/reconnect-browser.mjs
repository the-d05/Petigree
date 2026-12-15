import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function testReconnect(page){
 const origin=new URL(page.url()).origin;
 const context=page.context();
 const request=context.request;
 const manifest=await (await request.get(origin+'/manifest.webmanifest')).json();
 assert.equal(manifest.display,'standalone');
 const start=new URL(manifest.start_url,origin);
 assert.equal(start.href,origin+'/');
 await page.goto(start.href);
 await page.getByRole('button',{name:'Feeding',exact:true}).waitFor();
 const profile=await (await request.get(origin+'/api/profile')).json();
 await page.getByRole('heading',{level:1}).filter({hasText:profile.name}).waitFor();
 await page.getByRole('button',{name:'Feeding',exact:true}).click();
 const name='Reconnect '+randomUUID().slice(0,6);
 const title='Refresh '+randomUUID().slice(0,6);
 // Dispatch the browser connectivity transition after a separate API client updates state.
 assert.equal((await request.put(origin+'/api/profile',{headers:{origin},data:{...profile,name}})).status(),200);
 assert.equal((await request.post(origin+'/api/care',{headers:{origin},data:{kind:'observation',id:randomUUID(),title,at:new Date().toISOString(),notes:'',dueAt:null}})).status(),200);
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.getByRole('heading',{level:1}).filter({hasText:name}).waitFor({timeout:12000});
 await page.getByRole('button',{name:'Care',exact:true}).click();
 await page.getByText(title,{exact:true}).first().waitFor({timeout:5000});
}
