import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,
 readdirSync,realpathSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Resolve the candidate from the working directory, including an unpacked
// runtime archive. The unit and this test stay in the source checkout.
const script=resolve('scripts/check-runtime.mjs');
const {checkRuntime}=await import(pathToFileURL(script));
const unit=readFileSync(new URL('../deploy/petigree.service',import.meta.url),'utf8');
const defaults=Object.fromEntries(Array.from(unit.matchAll(/^Environment=([^=]+)=(.*)$/gm),
 ([,key,value])=>[key,value]));
assert.deepEqual(defaults,{
 HOST:'127.0.0.1',PORT:'3000',BODY_SIZE_LIMIT:'6M',PETIGREE_DB:'/var/lib/petigree/petigree.sqlite'
});
for(const line of ['User=petigree','StateDirectory=petigree','StateDirectoryMode=0700',
 'UMask=0077','EnvironmentFile=/etc/petigree/environment',
 'ExecStartPre=/usr/bin/node /opt/petigree/scripts/check-runtime.mjs']){
 assert.ok(unit.split('\n').includes(line),line);
}

const root=mkdtempSync(join(realpathSync(tmpdir()),'petigree-preflight-'));
try{
 const dir=join(root,'state');
 const db=join(dir,'synthetic.sqlite');
 const env={...defaults,PETIGREE_DB:db,ORIGIN:'https://staging.invalid',
  PETIGREE_PASSWORD:'synthetic-test-password'};
 // Map fixture ownership when tests run as root. The actual CLI always uses
 // the kernel's effective UID and must reject root.
 const uid=process.geteuid()||1001;
 function stat(path,options){
  const file=lstatSync(path,options);
  if(file&&file.uid===process.geteuid())file.uid=uid;
  return file;
 }
 const check=(extra={})=>checkRuntime({...env,...extra},uid,stat);
 assert.equal(check(),'PETIGREE_DB');
 mkdirSync(dir,{mode:0o700});
 assert.equal(check(),null);
 assert.equal(checkRuntime(env,0,stat),'service user');
 assert.equal(checkRuntime(env,uid+1,stat),'PETIGREE_DB');
 assert.deepEqual(readdirSync(dir),[]);
 for(const HOST of ['10.23.1.2','172.31.0.1','192.168.0.2','::1','fd00::1']){
  assert.equal(check({HOST,ORIGIN:'https://proxy.invalid:8443'}),null);
 }
 for(const [field,values] of Object.entries({
  ORIGIN:[undefined,'http://staging.invalid','https://staging.invalid/',
   'https://user:secret@staging.invalid','https://staging.invalid/path',
   'https://staging.invalid?query','https://staging.invalid:443','bad'],
  PETIGREE_PASSWORD:[undefined,'',' \t '],
  HOST:[undefined,'0.0.0.0','::','172.32.0.1','203.0.113.1','proxy.invalid'],
  PORT:[undefined,'0','3000x','65536','-1'],
  SOCKET_PATH:['/tmp/override'],
  BODY_SIZE_LIMIT:[undefined,'Infinity','7M'],
  PETIGREE_DB:[undefined,'relative.sqlite',dir+'/../state/file']
 })){
  for(const value of values)assert.equal(check({[field]:value}),field);
 }
 chmodSync(dir,0o750);
 assert.equal(check(),'PETIGREE_DB');
 chmodSync(dir,0o700);
 symlinkSync(dir,join(root,'alias'));
 assert.equal(check({PETIGREE_DB:join(root,'alias','file')}),'PETIGREE_DB');
 assert.equal(check({PETIGREE_DB:dir}),'PETIGREE_DB');
 writeFileSync(db+'-wal','orphan',{mode:0o600});
 assert.equal(check(),'PETIGREE_DB');
 symlinkSync(db+'-wal',db);
 assert.equal(check(),'PETIGREE_DB');
 unlinkSync(db);
 linkSync(db+'-wal',db);
 assert.equal(check(),'PETIGREE_DB');
 unlinkSync(db+'-wal');
 assert.equal(check(),null);
 assert.equal(checkRuntime(env,uid,(path,options)=>{
  const file=stat(path,options);
  if(path===db)file.uid++;
  return file;
 }),'PETIGREE_DB');
 chmodSync(db,0o640);
 assert.equal(check(),'PETIGREE_DB');
 chmodSync(db,0o600);
 for(const suffix of ['-wal','-shm','-journal']){
  symlinkSync(db,db+suffix);
  assert.equal(check(),'PETIGREE_DB');
  unlinkSync(db+suffix);
  writeFileSync(db+suffix,'fixture',{mode:0o600});
  assert.equal(check(),null);
  unlinkSync(db+suffix);
 }

 // The service can point /opt/petigree at a versioned release via symlink.
 const alias=join(root,'candidate.mjs');
 symlinkSync(script,alias);
 const invoke=extra=>spawnSync(process.execPath,['--preserve-symlinks-main',alias],
  {env:{...env,...extra},encoding:'utf8'});
 const valid=invoke({});
 assert.equal(valid.status,process.geteuid()?0:1,valid.stderr);
 if(process.geteuid())assert.equal(valid.stderr,'');
 else assert.match(valid.stderr,/service user/);
 const invalid=invoke({ORIGIN:'https://user:synthetic-secret@staging.invalid'});
 assert.equal(invalid.status,1);
 assert.equal(invalid.stdout,'');
 assert.equal(invalid.stderr,'Petigree startup check failed for '+(process.geteuid()?'ORIGIN':'service user')+'\n');
 assert.equal(readFileSync(db,'utf8'),'orphan');
 assert.deepEqual(readdirSync(dir),['synthetic.sqlite']);
 console.log('Service startup checks passed with synthetic configuration and storage.');
}finally{
 rmSync(root,{recursive:true,force:true});
}
