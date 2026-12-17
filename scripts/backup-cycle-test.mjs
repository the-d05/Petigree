import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chmod,copyFile,mkdir,readFile,readdir,stat,symlink,writeFile,unlink,link,statfs} from 'node:fs/promises';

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
 function health(failure,args=[],hours,minFree){
  const env={PETIGREE_BACKUP_DIR:root};
  if(hours!==undefined)env.PETIGREE_BACKUP_MAX_AGE_HOURS=hours;
  if(minFree!==undefined)env.PETIGREE_BACKUP_MIN_FREE_MIB=minFree;
  const result=spawnSync(process.execPath,['scripts/backup-health.mjs',...args],{env,encoding:'utf8',timeout:10000});
  assert.equal(result.status,failure?1:0,JSON.stringify([result.stdout,result.stderr]));
  const record=JSON.parse(failure?result.stderr:result.stdout);
  assert.equal(record.event,'petigree_backup_health');
  assert.equal(record.status,failure?'failed':'ok');
  if(failure)assert.equal(record.reason,failure);
  else assert.equal(record.checksumChecked,args.includes('--checksum'));
  assert(!result.stderr.includes(dir));
 }
 health('missing');
 const future=join(root,'petigree-v1-'+(Date.now()+86400000)+'-'+'0'.repeat(64)+'.sqlite');
 await writeFile(future,'future',{mode:0o600});
 health('timestamp');
 await unlink(future);
 const fake=join(root,'petigree-v1-'+Date.now()+'-'+'0'.repeat(64)+'.sqlite');
 await symlink(clean,fake);
 health('archive');
 await unlink(fake);
 await writeFile(fake,'',{mode:0o600});
 health('archive');
 await unlink(fake);
 await chmod(root,0o755);
 health('directory');
 await chmod(root,0o700);
 health('configuration',['--unknown']);
 health('configuration',[],'0');
 health('configuration',[],undefined,'0');
 health('configuration',[],undefined,'1.5');
 const archives=async()=>(await readdir(root)).filter(n=>n.startsWith('petigree-v1-')&&n.endsWith('.sqlite'));
 const bytes=await readFile(clean),hash=createHash('sha256').update(bytes).digest('hex');
 const name=i=>join(root,'petigree-v1-'+(Date.now()-i*86400000)+'-'+hash+'.sqlite');
 const old=name(90),prior=name(60),unmanaged=join(root,'manual.sqlite'),alias=name(120);
 for(const file of [old,prior,unmanaged])await copyFile(clean,file);
 await symlink(unmanaged,alias);
 health('stale');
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
 health();
 const fs=await statfs(root,{bigint:true});
 const availableMiB=fs.bavail*fs.bsize/1048576n;
 if(availableMiB>=1n)health(undefined,[],undefined,'1');
 if(availableMiB<999999999n)health('storage',[],undefined,String(availableMiB+1n));
 health(undefined,['--checksum']);
 await chmod(first,0o644);
 health('archive');
 await chmod(first,0o600);
 const extra=join(root,'extra-link');
 await link(first,extra);
 health('archive');
 await unlink(extra);
 await writeFile(first+'-wal','sidecar');
 health('sidecar');
 await unlink(first+'-wal');
 const original=await readFile(first);
 await writeFile(first,'corrupt');
 health('checksum',['--checksum']);
 await writeFile(first,original);
 health(undefined,['--checksum']);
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
