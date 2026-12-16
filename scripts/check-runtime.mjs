// systemd runs this as the service user, inside the same filesystem sandbox.
// Check metadata only. SQLite owns recovery of existing journals on startup.
import {accessSync,constants,lstatSync,realpathSync} from 'node:fs';
import {BlockList,isIP} from 'node:net';
import {dirname,resolve} from 'node:path';

const local=new BlockList();
local.addSubnet('127.0.0.0',8);
local.addSubnet('10.0.0.0',8);
local.addSubnet('172.16.0.0',12);
local.addSubnet('192.168.0.0',16);
local.addAddress('::1','ipv6');
local.addSubnet('fc00::',7,'ipv6');

function privateStorage(path,uid,stat){
 if(!path||resolve(path)!==path)return false;
 const directory=dirname(path);
 const parent=stat(directory);
 if(!parent.isDirectory()||parent.uid!==uid||(parent.mode&0o7777)!==0o700||
    realpathSync(directory)!==directory)return false;
 accessSync(directory,constants.R_OK|constants.W_OK|constants.X_OK);
 let hasDatabase=false;
 for(const suffix of ['','-wal','-shm','-journal']){
  const file=stat(path+suffix,{throwIfNoEntry:false});
  if(!file)continue;
  if(!suffix)hasDatabase=true;
  if(!hasDatabase||!file.isFile()||file.uid!==uid||file.nlink!==1||
     (file.mode&0o7777)!==0o600)return false;
  accessSync(path+suffix,constants.R_OK|constants.W_OK);
 }
 return true;
}

// Diagnostics are fixed labels. Never pass URLs, paths, secrets or raw errors
// through to the service journal.
export function checkRuntime(env,uid=process.geteuid(),stat=lstatSync){
 const [major,minor]=process.versions.node.split('.').map(Number);
 if(major<22||(major===22&&minor<17))return 'Node version';
 if(!Number.isInteger(uid)||uid<=0)return 'service user';
 if(!env.PETIGREE_PASSWORD?.trim())return 'PETIGREE_PASSWORD';
 const origin=URL.parse(env.ORIGIN);
 if(origin?.protocol!=='https:'||origin.origin!==env.ORIGIN)return 'ORIGIN';
 const family=isIP(env.HOST);
 if(!family||!local.check(env.HOST,family===6?'ipv6':'ipv4'))return 'HOST';
 if(!/^[1-9]\d{0,4}$/.test(env.PORT)||Number(env.PORT)>65535)return 'PORT';
 if(env.SOCKET_PATH)return 'SOCKET_PATH';
 if(env.BODY_SIZE_LIMIT!=='6M')return 'BODY_SIZE_LIMIT';
 try{
  if(privateStorage(env.PETIGREE_DB,uid,stat))return null;
 }catch{
  // Missing or inaccessible directory, invalid path or failed metadata lookup.
 }
 return 'PETIGREE_DB';
}

if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(new URL(import.meta.url))){
 const issue=checkRuntime(process.env);
 if(issue){
  console.error('Petigree startup check failed for '+issue);
  process.exitCode=1;
 }
}
