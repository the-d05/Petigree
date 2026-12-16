import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';

// The same source archive must also work outside a Git checkout. Only hash
// application inputs. Never read the environment, operational data or credentials.
export function buildVersion(root=process.cwd()){
 const hash=createHash('sha256');
 function visit(/** @type {string} */ name){
  const path=join(root,name);
  const stat=lstatSync(path);
  if(stat.isDirectory()){
   for(const entry of readdirSync(path).sort()){
    if(!entry.startsWith('.')&&!entry.endsWith('.test.ts'))visit(name+'/'+entry);
   }
  }else if(stat.isFile()){
   const bytes=readFileSync(path);
   hash.update(JSON.stringify([name,bytes.length])).update(bytes);
  }else throw Error('Unexpected build input type');
 }
 for(const name of ['src','static','package.json','package-lock.json','vite.config.ts',
  'tsconfig.json','tsconfig.worker.json','scripts/build-version.mjs','scripts/verify-ledger.mjs','server.mjs'])visit(name);
 return hash.digest('hex');
}
