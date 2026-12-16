// Invoked by the opt-in systemd timer. The service owns a private directory.
// No server password, address, notification provider or network access required.
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createReadStream} from 'node:fs';
import {mkdir,lstat,mkdtemp,link,rm,readdir,copyFile,open,unlink,realpath} from 'node:fs/promises';
import {join,resolve,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const archive=/^petigree-v1-(\d{13})-([0-9a-f]{64})\.sqlite$/;
const source=process.env.PETIGREE_DB;
const root=process.env.PETIGREE_BACKUP_DIR;
const days=process.env.PETIGREE_BACKUP_DAYS;
const now=Date.now();
let stage='configuration';
process.umask(0o077);

function requireValid(value){if(!value)throw Error('Backup validation failed');}
async function digest(path){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(path))hash.update(chunk);
 return hash.digest('hex');
}
async function sync(path){
 const handle=await open(path,'r');
 try{await handle.sync();}finally{await handle.close();}
}
async function noSidecars(path){
 for(const suffix of ['-wal','-shm','-journal']){
  const present=await lstat(path+suffix).catch(e=>{if(e.code!=='ENOENT')throw e;});
  requireValid(!present);
 }
}
function verifyCopy(path){
 const db=new DatabaseSync(path);
 try{
  requireValid(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok');
  requireValid(db.prepare('PRAGMA user_version').get().user_version===1);
  const setting=db.prepare('SELECT body FROM settings WHERE key=?');
  requireValid(!setting.get('sessions'));
  const row=db.prepare('SELECT revision,body FROM ledger_state WHERE id=1').get();
  const state=JSON.parse(row.body);
  requireValid(state.revision===row.revision&&Array.isArray(state.events));
  const records=new Map();
  let index=0,revision=state.revision-state.events.length;
  requireValid(revision>=0&&(state.generation?revision>0:revision===0));
  for(const entry of db.prepare('SELECT revision,event_id,body FROM event_log ORDER BY revision').iterate()){
   const event=state.events[index++];
   requireValid(event&&event.revision===++revision&&entry.revision===revision&&entry.event_id===event.id);
   requireValid(isDeepStrictEqual(event,JSON.parse(entry.body)));
   for(const change of event.changes){
    requireValid(isDeepStrictEqual(records.get(change.id)??null,change.before));
    if(change.after){requireValid(change.after.id===change.id);records.set(change.id,change.after);}
    else records.delete(change.id);
   }
  }
  requireValid(index===state.events.length&&isDeepStrictEqual(Object.fromEntries(records),state.records));
  const care=new Set(JSON.parse(setting.get('care')?.body??'[]').map(item=>item.id));
  for(const attachment of JSON.parse(setting.get('attachments')?.body??'[]')){
   const data=Buffer.from(attachment.data,'base64');
   requireValid(care.has(attachment.careId)&&data.length===attachment.size);
   requireValid(createHash('sha256').update(data).digest('hex')===attachment.sha256);
  }
  // Ensure the separate working copy is writable without changing the archive.
  db.exec("BEGIN IMMEDIATE; INSERT INTO settings VALUES('recovery-test','true'); ROLLBACK;");
 }finally{db.close();}
}
async function rotate(published){
 if(days===undefined)return 0;
 const cutoff=now-Number(days)*86400000;
 const candidates=[];
 for(const entry of await readdir(root,{withFileTypes:true})){
  const match=archive.exec(entry.name);
  if(!entry.isFile()||!match||entry.name===published)continue;
  const path=join(root,entry.name),stat=await lstat(path);
  requireValid(stat.isFile()&&stat.nlink===1&&stat.uid===process.getuid());
  requireValid(resolve(path)!==resolve(source)&&Number(match[1])<=now);
  candidates.push({path,time:Number(match[1]),hash:match[2]});
 }
 // Preserve the previous archive even when the configured window is short.
 candidates.sort((a,b)=>b.time-a.time);
 const expired=candidates.slice(1).filter(item=>item.time<cutoff);
 if(!expired.length)return 0;
 // Preflight the retained predecessor and every candidate before any unlink.
 for(const item of [candidates[0],...expired]){
  await noSidecars(item.path);
  requireValid(await digest(item.path)===item.hash);
 }
 for(const item of expired)await unlink(item.path);
 await sync(root);
 return expired.length;
}
async function run(){
 requireValid(root&&source&&isAbsolute(root)&&isAbsolute(source));
 requireValid(days===undefined||/^[1-9][0-9]{0,4}$/.test(days));
 await mkdir(root,{recursive:true,mode:0o700});
 const info=await lstat(root);
 requireValid(info.isDirectory()&&info.uid===process.getuid()&&(info.mode&0o077)===0);
 requireValid(!(await realpath(source)).startsWith((await realpath(root))+sep));
 const work=await mkdtemp(join(root,'.building-'));
 let published;
 try{
  stage='snapshot';
  const file=join(work,'snapshot.sqlite'),copy=join(work,'restore.sqlite');
  execFileSync(process.execPath,[fileURLToPath(new URL('./backup.mjs',import.meta.url)),file],
   {env:{PETIGREE_DB:source},stdio:'pipe'});
  stage='restore';
  const hash=await digest(file);
  await copyFile(file,copy);
  requireValid(await digest(copy)===hash);
  verifyCopy(copy);
  stage='publish';
  published='petigree-v1-'+now+'-'+hash+'.sqlite';
  const target=join(root,published);
  await noSidecars(target);
  await sync(file);
  await link(file,target);
  await sync(root);
 }finally{await rm(work,{recursive:true,force:true});}
 stage='retention';
 const removed=await rotate(published);
 console.log(JSON.stringify({event:'petigree_backup_verified',time:new Date(now).toISOString(),removed}));
}
try{await run();}
catch{
 // Keep paths, household content and SQLite errors out of the system journal.
 console.error(JSON.stringify({event:'petigree_backup_failed',time:new Date().toISOString(),stage}));
 process.exitCode=1;
}
