import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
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
const majorDecisions=[];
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
// Preserve the minor-only result even when a major migration fails.
copyFileSync('package.json',join(output,'minor-package.json'));
copyFileSync('package-lock.json',join(output,'minor-package-lock.json'));
writeFileSync(join(output,'minor-audit.json'),JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--allow-major')&&report.metadata.vulnerabilities.total>0){
 const manifest=readPackage();
 const framework=new Set(['@sveltejs/kit','@sveltejs/adapter-node','vitest','vite','@sveltejs/vite-plugin-svelte','svelte','svelte-check','typescript']);
 const fixes=new Map();
 for(const advisory of Object.values(report.vulnerabilities)){
  const fix=advisory.fixAvailable;
  if(fix&&typeof fix==='object'&&fix.isSemVerMajor&&framework.has(fix.name)&&Object.hasOwn(manifest.devDependencies,fix.name))fixes.set(fix.name,fix.version);
 }
 if(fixes.size){
  // Record peer and engine requirements before changing the graph.
  const metadata={};
  for(const [name,version] of fixes){
   const info=run(['view',name+'@'+version,'peerDependencies','engines','--json']);
   metadata[name]=JSON.parse(info.stdout);
   majorDecisions.push({name,from:manifest.devDependencies[name],to:version,reason:'npm audit recommended major fix'});
   manifest.devDependencies[name]=version;
  }
  writeFileSync(join(output,'major-peer-requirements.json'),JSON.stringify(metadata,null,2)+'\n');
  const minorManifest=readFileSync('package.json');
  const minorLock=readFileSync('package-lock.json');
  const attempt=()=>{
   writeFileSync('package.json',JSON.stringify(manifest,null,2)+'\n');
   return run(['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund','--strict-peer-deps','--engine-strict'],{allowFailure:true});
  };
  let install=attempt();
  writeFileSync(join(output,'major-resolution-first.txt'),install.stdout+'\n'+install.stderr);
  if(install.status!==0){
   // Align only build tooling peers with their current stable versions; do not use
   // --force, --legacy-peer-deps or disable the declared Node engine checks.
   writeFileSync('package.json',minorManifest);writeFileSync('package-lock.json',minorLock);
   for(const name of ['vite','@sveltejs/vite-plugin-svelte','svelte-check']){
    const version=JSON.parse(run(['view',name+'@latest','version','--json']).stdout);
    if(typeof version!=='string'||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version))throw Error('Unexpected stable version for '+name);
    majorDecisions.push({name,from:manifest.devDependencies[name],to:version,reason:'align toolchain peers after strict resolution failure'});
    manifest.devDependencies[name]=version;
   }
   // Kit 3 requires TypeScript 6 or 7.1+, and a Node floor of 22.17.
   // Retain the supported Node 22 LTS line and choose the latest stable TS 6.
   const tsMetadata=JSON.parse(run(['view','typescript@6','version','--json']).stdout);
   const tsVersions=(Array.isArray(tsMetadata)?tsMetadata:[tsMetadata]).filter(v=>/^6\.\d+\.\d+$/.test(v)).sort((a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);return x[1]-y[1]||x[2]-y[2];});
   const ts=tsVersions.at(-1);if(!ts)throw Error('No stable TypeScript 6 found');
   majorDecisions.push({name:'typescript',from:manifest.devDependencies.typescript,to:ts,reason:'Kit 3 declared TypeScript peer range'});
   manifest.devDependencies.typescript=ts;
   const otel=JSON.parse(run(['view','@opentelemetry/api@latest','version','--json']).stdout);
   if(typeof otel!=='string'||!/^1\.\d+\.\d+$/.test(otel))throw Error('Unexpected OpenTelemetry API version');
   // API-only peer: no exporter, telemetry service, instrumentation agent, or remote endpoint.
   manifest.devDependencies['@opentelemetry/api']=otel;
   majorDecisions.push({name:'@opentelemetry/api',to:otel,reason:'explicit framework peer; no exporter configured'});
   manifest.engines.node='>=22.17.0';
   // The prior lock contains incompatible framework major versions. Keep the old
   // artifact but regenerate this disposable candidate graph from its exact pins.
   rmSync('package-lock.json',{force:true});
   rmSync('node_modules',{recursive:true,force:true});
   install=attempt();
   writeFileSync(join(output,'major-resolution-aligned.txt'),install.stdout+'\n'+install.stderr);
  }
  writeFileSync(join(output,'major-decisions.json'),JSON.stringify(majorDecisions,null,2)+'\n');
  if(install.status!==0)throw Error('Major remediation could not be strictly resolved; inspect retained reports');
  report=audit('major-candidate-audit');
 }
}
copyFileSync('package.json',join(output,'candidate-package.json'));
copyFileSync('package-lock.json',join(output,'candidate-package-lock.json'));
writeFileSync(join(output,'candidate-audit.json'),JSON.stringify(report,null,2)+'\n');
writeFileSync(join(output,'decisions.json'),JSON.stringify({original:first.metadata.vulnerabilities,candidate:report.metadata.vulnerabilities,updates:decisions,majorUpdates:majorDecisions,remaining:report.vulnerabilities},null,2)+'\n');
console.log(JSON.stringify({original:first.metadata.vulnerabilities,candidate:report.metadata.vulnerabilities,updates:decisions,majorUpdates:majorDecisions},null,2));
// A candidate can be inspected even when non-major remediation is insufficient.
// The calling workflow validates it but never modifies the repository.
