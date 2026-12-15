import {DatabaseSync,backup} from 'node:sqlite';
import {resolve,dirname} from 'node:path';
import {mkdir,chmod,link,lstat,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
process.umask(0o077);
const source=process.env.PETIGREE_DB;
const destination=process.argv[2];
if(!source||!destination||resolve(source)===resolve(destination))throw Error('Specify PETIGREE_DB and a separate backup path');
const temp=resolve(destination)+'.'+randomUUID()+'.tmp';
await mkdir(dirname(resolve(destination)),{recursive:true,mode:0o700});
const db=new DatabaseSync(source,{readOnly:true});
try{
 await backup(db,temp);
 const check=new DatabaseSync(temp);
 try{
  if(check.prepare('PRAGMA user_version').get().user_version!==1)
   throw Error('Unsupported Petigree backup schema');
  const row=check.prepare('SELECT revision,body FROM ledger_state WHERE id=1').get();
  if(!row||JSON.parse(row.body).revision!==row.revision)
   throw Error('Invalid ledger revision');
  check.prepare('SELECT event_id FROM event_log LIMIT 1').get();
  check.exec("PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM settings WHERE key='sessions';");
  if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')
   throw Error('Backup integrity check failed');
 }finally{check.close();}
 await chmod(temp,0o600);
 for(const suffix of ['-wal','-shm','-journal']){
  const sidecar=await lstat(resolve(destination)+suffix).catch(error=>{
   if(error.code!=='ENOENT')throw error;
  });
  if(sidecar)throw Error('Backup destination has existing SQLite sidecars');
 }
 // Same-directory hard link publishes atomically without replacing a prior snapshot.
 await link(temp,resolve(destination));
 console.log('Verified SQLite snapshot written');
}finally{
 db.close();
 for(const suffix of ['','-wal','-shm','-journal'])await rm(temp+suffix,{force:true});
}
