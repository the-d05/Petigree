import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chmod,copyFile,mkdir,readFile,readdir,stat,symlink,writeFile,unlink} from 'node:fs/promises';

// Use the populated synthetic database already exercised by the HTTP smoke suite.
export async function testBackupCycle(dir,source,clean){
 const root=join(dir,'scheduled');
 await mkdir(root,{mode:0o700});
 function cycle(db,days,failure){
  const env={PETIGREE_DB:db,PETIGREE_BACKUP_DIR:root};
  if(days!==undefined)env.PETIGREE_BACKUP_DAYS=days;
  const result=spawnSync(process.execPath,['scripts/backup-cycle.mjs'],{env,encoding:'utf8'});
  assert.equal(result.status,failure?1:0,JSON.stringify([result.stdout,result.stderr]));
  const line=(failure?result.stderr:result.stdout).split('\n').find(s=>s.startsWith('{'));
  const record=JSON.parse(line);
  assert.equal(record.event,failure?'petigree_backup_failed':'petigree_backup_verified');
  assert.deepEqual(Object.keys(record).sort(),failure?['event','stage','time']:['event','removed','time']);
  if(failure)assert.equal(record.stage,failure);
  assert(!result.stderr.includes(dir));
  return record;
 }
 const archives=async()=>(await readdir(root)).filter(n=>n.startsWith('petigree-v1-')&&n.endsWith('.sqlite'));
 const bytes=await readFile(clean),hash=createHash('sha256').update(bytes).digest('hex');
 const name=i=>join(root,'petigree-v1-'+(Date.now()-i*86400000)+'-'+hash+'.sqlite');
 const old=name(90),prior=name(60),unmanaged=join(root,'manual.sqlite'),alias=name(120);
 for(const file of [old,prior,unmanaged])await copyFile(clean,file);
 await symlink(unmanaged,alias);
 cycle(source,'0','configuration');
 cycle(source,'-1','configuration');
 await chmod(root,0o755);
 cycle(source,'30','configuration');
 await chmod(root,0o700);
 // Logical corruption can pass SQLite integrity_check. Never rotate after it.
 for(const [index,sql] of [
  "DELETE FROM event_log WHERE revision=1",
  "UPDATE settings SET body=json_set(body,'$[0].data','AAAA') WHERE key='attachments'",
  "UPDATE ledger_state SET body=json_set(body,'$.records',json_object('bogus',1)) WHERE id=1"
 ].entries()){
  const corrupt=join(dir,'corrupt'+index+'.sqlite');
  await copyFile(clean,corrupt);
  const db=new DatabaseSync(corrupt);
  try{db.exec(sql);}finally{db.close();}
  const target=join(dir,'invalid-backup-'+index+'.sqlite');
  const manual=spawnSync(process.execPath,['scripts/backup.mjs',target],{env:{PETIGREE_DB:corrupt},encoding:'utf8'});
  assert.notEqual(manual.status,0);
  assert.match(manual.stderr,/Inconsistent Petigree (ledger|documents)/);
  await assert.rejects(stat(target),{code:'ENOENT'});
  cycle(corrupt,'30','snapshot');
  assert.equal((await archives()).length,3);
  assert.deepEqual(await readFile(old),bytes);
 }
 assert.equal(cycle(source,'30').removed,1);
 await assert.rejects(stat(old),{code:'ENOENT'});
 for(const file of [prior,unmanaged,alias])assert.deepEqual(await readFile(file),bytes);
 const first=(await archives()).map(n=>join(root,n)).find(n=>n!==prior&&n!==alias);
 assert(first);
 assert.equal((await stat(first)).mode&0o777,0o600);
 assert(first.includes(createHash('sha256').update(await readFile(first)).digest('hex')));
 const restored=new DatabaseSync(first,{readOnly:true});
 try{
  assert.equal(restored.prepare("SELECT count(*) n FROM settings WHERE key='sessions'").get().n,0);
  assert.equal(restored.prepare('SELECT revision FROM ledger_state').get().revision,2);
 }finally{restored.close();}
 assert.equal(cycle(source).removed,0);
 assert.deepEqual(await readFile(prior),bytes);
 await writeFile(old,'invalid');
 cycle(source,'30','retention');
 assert.deepEqual(await readFile(prior),bytes);
 assert.equal(await readFile(old,'utf8'),'invalid');
 await unlink(old);
 await writeFile(prior+'-wal','sidecar');
 cycle(source,'30','retention');
 assert.deepEqual(await readFile(prior),bytes);
 assert.equal(await readFile(prior+'-wal','utf8'),'sidecar');
 assert(!(await readdir(root)).some(n=>n.startsWith('.building-')));
}
