// Run from a trusted checkout. Never unpack or execute the bundle to inspect it.
import {createHash} from 'node:crypto';
import {copyFileSync,lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const archive='petigree.tar.gz';
const units=['petigree.service','petigree-backup.service','petigree-backup.timer'];
const names=[archive,...units];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

function regular(path){
 const stat=lstatSync(path);
 if(!stat.isFile()||stat.nlink!==1)throw Error('Expected an independent regular file');
 return readFileSync(path);
}
function fingerprints(dir){
 return Object.fromEntries(names.map(name=>[name,digest(regular(join(dir,name)))]));
}

export function verify(dir,commit,expected){
 if(!/^[a-f0-9]{40}$/.test(commit)||!/^[a-f0-9]{64}$/.test(expected))
  throw Error('Expected full Git revision and independent manifest SHA-256');
 if(!lstatSync(dir).isDirectory())throw Error('Expected a candidate directory');
 const files=readdirSync(dir);
 if(files.length!==names.length+1||!files.includes('manifest.json')||!names.every(n=>files.includes(n)))
  throw Error('Unexpected candidate contents');
 const bytes=regular(join(dir,'manifest.json'));
 if(digest(bytes)!==expected)throw Error('Manifest checksum mismatch');
 const data=JSON.parse(bytes);
 if(data.schema!==1||data.commit!==commit)throw Error('Candidate revision or schema mismatch');
 const hashes=fingerprints(dir);
 for(const name of names){
  if(hashes[name]!==data.sha256?.[name])throw Error('Checksum mismatch for '+name);
 }
 return data;
}

export function create(dir,commit,tarball,source){
 mkdirSync(dir,{mode:0o700});
 copyFileSync(tarball,join(dir,archive));
 for(const name of units)copyFileSync(join(source,'deploy',name),join(dir,name));
 const {version}=JSON.parse(regular(join(source,'build/client/_app/version.json')));
 const data={schema:1,commit,node:process.version,platform:process.platform,arch:process.arch,
  worker:version,lockSha256:digest(regular(join(source,'package-lock.json'))),sha256:fingerprints(dir)};
 const bytes=JSON.stringify(data,null,2)+'\n';
 writeFileSync(join(dir,'manifest.json'),bytes);
 const expected=digest(bytes);
 verify(dir,commit,expected);
 return expected;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [action,dir,commit,value]=process.argv.slice(2);
 if(process.argv.length!==6||!['create','verify'].includes(action))
  throw Error('Expected create DIR COMMIT ARCHIVE or verify DIR COMMIT MANIFEST_SHA256');
 if(action==='create'){
  console.log('Petigree manifest SHA-256 '+create(dir,commit,value,process.cwd()));
 }else{
  const data=verify(dir,commit,value);
  console.log('Verified Petigree candidate',data.commit,data.node,data.platform,data.arch);
 }
}
