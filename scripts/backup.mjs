import {DatabaseSync,backup} from 'node:sqlite';
import {resolve,dirname} from 'node:path';
import {mkdir,chmod,rename,rm} from 'node:fs/promises';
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
 check.exec("PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM settings WHERE key='sessions';");
 try{if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup integrity check failed');}finally{check.close();}
 await chmod(temp,0o600);
 await rename(temp,resolve(destination));
 console.log('Verified SQLite snapshot written');
}finally{db.close();await rm(temp,{force:true});}
