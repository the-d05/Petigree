import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {Store} from './store';
import {currentPlan} from './plan-store';
import {addCare} from './care';
import {addAttachment,attachmentList,deleteAttachment} from './attachments';
import {preview,removeCare} from './retention';
import {exportParts,streamParts} from './household-export';

let db:Store,dir:string,path:string;
vi.mock('./db',()=>({database:()=>db}));
beforeEach(()=>{
 dir=mkdtempSync(join(tmpdir(),'petigree-export-'));
 path=join(dir,'fixture.sqlite');
 db=new Store(path);
});
afterEach(()=>{db.close();rmSync(dir,{recursive:true,force:true});});

async function document(){
 const id=crypto.randomUUID();
 addCare({kind:'vet',title:'Synthetic "quote" and 𐐀',id,at:'2025-01-01T00:00:00Z',notes:'line\nbreak',dueAt:null});
 const [metadata]=await addAttachment(id,new File(['%PDF-test'],'record.pdf'));
 return metadata;
}

it('reuses only metadata, isolates callers and invalidates on rollback and external commits',async()=>{
 const doc=await document();
 const settings=vi.spyOn(db,'setting');
 attachmentList()[0].name='changed';
 db.setSetting('unrelated',true);
 expect(attachmentList()).toEqual([doc]);
 expect(doc).not.toHaveProperty('data');
 expect(settings.mock.calls.some(([key])=>key==='attachments')).toBe(false);
 expect(()=>db.transaction(()=>{
  db.setSetting('attachments',[]);
  expect(attachmentList()).toEqual([]);
  throw Error('interrupt');
 })).toThrow('interrupt');
 expect(attachmentList()).toEqual([doc]);
 const other=new Store(path);
 try{other.setSettings([['attachments',[]]]);}finally{other.close();}
 expect(attachmentList()).toEqual([]);
});

it('binds the deletion preview to current metadata and leaves unrelated files intact',async()=>{
 const doc=await document();
 const old=preview(doc.careId,'session');
 expect(deleteAttachment(doc.id,'fixture cleanup')).toBe(true);
 expect(removeCare(doc.careId,old.token,'session')).toBe(false);
 expect(preview(doc.careId,'session').documents).toEqual([]);
});

it('captures an ordered export before later changes and releases SQLite before consumption',async()=>{
 const doc=await document();
 const plan=currentPlan();
 const extra={...plan,id:'extra',padding:'x'.repeat(262145)};
 db.plans.append(extra);
 db.plans.append(plan);
 const parts=exportParts();
 const response=new Response(streamParts(parts,1000));
 const other=new Store(path);
 try{other.setSetting('attachments',[]);}finally{other.close();}
 const result=await response.json();
 expect(result.version).toBe(8);
 expect(result.care[0].title).toBe('Synthetic "quote" and 𐐀');
 expect(result.attachments).toEqual([{...doc,data:Buffer.from('%PDF-test').toString('base64')}]);
 expect(result.planSnapshots).toEqual([plan,extra,plan]);
 expect(parts.every(part=>part==='')).toBe(true);
 expect(attachmentList()).toEqual([]);
});

it('preserves Unicode across response boundaries and releases canceled parts',async()=>{
 expect(await new Response(streamParts(['a𐐀b'],2)).text()).toBe('a𐐀b');
 const parts=['first','next'];
 const reader=streamParts(parts).getReader();
 await reader.read();await reader.cancel();
 expect(parts).toHaveLength(0);
});

it('refuses invalid stored JSON before starting the download',()=>{
 const other=new DatabaseSync(path);
 try{other.prepare("INSERT INTO settings VALUES('attachments',?)").run('[],"extra":[]');}
 finally{other.close();}
 expect(()=>exportParts()).toThrow('Invalid stored export data');
 expect(db.transaction(()=>db.revision())).toBe(0);
});
