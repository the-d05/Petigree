import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function testRetention(page){
 const origin=new URL(page.url()).origin;
 assert.equal(origin,'http://127.0.0.1:31988');
 const request=page.context().request;
 const entry={id:randomUUID(),kind:'observation',at:'2020-01-01T11:00:00Z',title:'Retention exercise '+randomUUID(),notes:'',dueAt:null};
 const create=await request.post(origin+'/api/care',{headers:{origin},data:entry});
 assert.equal(create.status(),200);
 await page.getByRole('button',{name:'Feeding',exact:true}).click();
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const panel=page.getByRole('region',{name:'Private care retention'});
 const button=name=>panel.getByRole('button',{name,exact:true});
 const days=panel.getByRole('spinbutton');
 await days.fill('30');
 await button('Save retention preference').click();
 await panel.getByText('Retention preference saved. No records deleted.').waitFor();
 const policy=await (await request.get(origin+'/api/retention')).json();
 assert.equal((await request.put(origin+'/api/retention',{headers:{origin},data:{days:90,revision:policy.revision-1}})).status(),409);
 assert.equal((await (await request.get(origin+'/api/retention')).json()).days,30);
 assert.equal((await request.post(origin+'/api/retention',{headers:{origin},data:{revision:policy.revision-1}})).status(),409);
 await button('Preview deletion').click();
 await panel.getByRole('listitem').filter({hasText:entry.title}).waitFor();
 const remove=button('Permanently delete reviewed records');
 assert(await remove.isDisabled());
 await button('Cancel deletion').click();
 await panel.getByRole('combobox').selectOption(entry.id);
 await button('Preview deletion').click();
 await panel.getByRole('checkbox').check();
 await remove.click();
 await panel.getByText('Care records deleted.').waitFor();
 const care=await (await request.get(origin+'/api/care')).json();
 assert(!care.some(item=>item.id===entry.id));
 await days.fill('');
 await button('Save retention preference').click();
 await panel.getByText('Retention preference saved. No records deleted.').waitFor();
 assert.equal((await (await request.get(origin+'/api/retention')).json()).days,null);
}
