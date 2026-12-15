import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const output=resolve(process.argv[2]??'dependency-review');
mkdirSync(output,{recursive:true});
const npm=process.platform==='win32'?'npm.cmd':'npm';
function run(args,{allowFailure=false}={}){
 const result=spawnSync(npm,args,{encoding:'utf8',maxBuffer:16*1024*1024,timeout:180000});
 if(result.error)throw result.error;
 if(result.signal||(!allowFailure&&result.status!==0))throw Error('npm '+args.join(' ')+' failed: '+result.stderr);
 return result;
}
function audit(name){
 const result=run(['audit','--json'],{allowFailure:true});
 let report;
 try{report=JSON.parse(result.stdout);}catch{throw Error('Audit did not return valid JSON: '+result.stderr);}
 writeFileSync(join(output,name+'.json'),JSON.stringify(report,null,2)+'\n');
 if(report.error||!report.metadata?.vulnerabilities||!report.vulnerabilities)throw Error('Audit did not return a complete advisory report');
 assert([0,1].includes(result.status),'Unexpected audit status');
 return report;
}
const readPackage=()=>JSON.parse(readFileSync('package.json','utf8'));
const initial=readPackage();
assert(initial.private===true&&initial.name==='petigree','Run only in disposable Petigree checkout');
const originalLock=readFileSync('package-lock.json');
copyFileSync('package.json',join(output,'original-package.json'));
writeFileSync(join(output,'original-package-lock.json'),originalLock);
const first=audit('01-original-lock-audit');
// Lock browser tooling into the same reproducible graph rather than installing
// a different unlocked graph during every CI invocation.
const pinned=readPackage();
pinned.devDependencies={...pinned.devDependencies,playwright:'1.56.1'};
writeFileSync('package.json',JSON.stringify(pinned,null,2)+'\n');
run(['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund']);
const decisions=[];
let report=audit('02-with-browser-tooling');
for(let round=1;round<=4&&report.metadata.vulnerabilities.total>0;round++){
 const manifest=readPackage(),updates=new Map();
 for(const advisory of Object.values(report.vulnerabilities)){
  const fix=advisory.fixAvailable;
  if(!fix||typeof fix!=='object'||fix.isSemVerMajor||typeof fix.version!=='string')continue;
  const section=Object.hasOwn(manifest.devDependencies??{},fix.name)?'devDependencies':Object.hasOwn(manifest.dependencies??{},fix.name)?'dependencies':null;
  if(!section||manifest[section][fix.name]===fix.version)continue;
  // No forced or major-version upgrade, no arbitrary new dependency.
  updates.set(fix.name,{section,from:manifest[section][fix.name],to:fix.version});
 }
 for(const [name,update] of updates){manifest[update.section][name]=update.to;decisions.push({round,name,...update});}
 if(updates.size)writeFileSync('package.json',JSON.stringify(manifest,null,2)+'\n');
 run(['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund']);
 const fix=run(['audit','fix','--package-lock-only','--ignore-scripts','--no-fund','--json'],{allowFailure:true});
 writeFileSync(join(output,'fix-'+round+'.json'),fix.stdout||'{}');
 const next=audit('round-'+round);
 if(!updates.size&&JSON.stringify(next.vulnerabilities)===JSON.stringify(report.vulnerabilities)){report=next;break;}
 report=next;
}
copyFileSync('package.json',join(output,'candidate-package.json'));
copyFileSync('package-lock.json',join(output,'candidate-package-lock.json'));
writeFileSync(join(output,'candidate-audit.json'),JSON.stringify(report,null,2)+'\n');
writeFileSync(join(output,'decisions.json'),JSON.stringify({original:first.metadata.vulnerabilities,candidate:report.metadata.vulnerabilities,updates:decisions,remaining:report.vulnerabilities},null,2)+'\n');
console.log(JSON.stringify({original:first.metadata.vulnerabilities,candidate:report.metadata.vulnerabilities,updates:decisions},null,2));
// A candidate can be inspected even when non-major remediation is insufficient.
// The calling workflow validates it but never modifies the repository.
