import {markCareChanged} from './care-version';
import {randomUUID,createHash} from 'node:crypto';
import {database} from './db';
import {careAudit} from './care';
type Attachment={id:string;careId:string;name:string;mime:string;size:number;sha256:string;data:string;receivedAt:string};
function all(){return database().setting<Attachment[]>('attachments',[]);}
type Metadata=Omit<Attachment,'data'>;
const lists=new WeakMap<ReturnType<typeof database>,{version:string;items:Metadata[]}>();
// Cache metadata only. Never retain attachment payloads on behalf of a list.
export function attachmentList(){
 const db=database(),version=db.settingVersion('attachments');
 let cached=lists.get(db);
 if(cached?.version!==version){
  cached={version,items:all().map(({data,...metadata})=>metadata)};
  lists.set(db,cached);
 }
 return cached.items.map(item=>({...item}));
}
export function attachmentArchive(){return all();}
export function attachment(id:string){return all().find(a=>a.id===id);}
export async function addAttachment(careId:string,file:File){
 if(!careAudit().some(r=>r.id===careId))throw Error('Unknown care record');
 if(file.size<1||file.size>5*1024*1024)throw Error('File must be at most 5 MiB');
 const bytes=Buffer.from(await file.arrayBuffer());
 const mime=bytes.subarray(0,5).toString()==='%PDF-'?'application/pdf':bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes.subarray(0,3).equals(Buffer.from([255,216,255]))?'image/jpeg':null;
 if(!mime)throw Error('Only PDF, PNG and JPEG files are accepted');
 const name=file.name.replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(0,180)||'attachment';
 const record={id:randomUUID(),careId,name,mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64'),receivedAt:new Date().toISOString()};
 return database().transaction(()=>{
  // The parent could have been deleted while the upload was being read.
  if(!careAudit().some(r=>r.id===careId))throw Error('Unknown care record');
  const entries=all();
  if(entries.reduce((n,a)=>n+a.size,0)+bytes.length>50*1024*1024)throw Error('Attachment storage limit exceeded');
  database().setSetting('attachments',[...entries,record]);
  markCareChanged();
  return attachmentList();
 });
}

type Deletion={id:string;deletedAt:string;reason:string};
export function attachmentDeletionAudit(){return database().setting<Deletion[]>('attachment-deletions',[]);}
export function deleteAttachment(id:string,reason:string){
 const normalized=reason.trim();
 if(!normalized||normalized.length>1000)throw Error('Deletion reason required');
 const db=database();
 return db.transaction(()=>{
  const entries=all();
  if(!entries.some(a=>a.id===id))return false;
  db.setSetting('attachment-deletions',[...attachmentDeletionAudit(),{id,deletedAt:new Date().toISOString(),reason:normalized}]);
  db.setSetting('attachments',entries.filter(a=>a.id!==id));
  markCareChanged();
  return true;
 });
}
