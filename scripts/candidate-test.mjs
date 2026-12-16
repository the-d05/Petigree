import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {create,verify} from './candidate.mjs';

const tmp=mkdtempSync(join(tmpdir(),'petigree-candidate-'));
try{
 const dir=join(tmp,'bundle');
 const archive=join(tmp,'synthetic.tar.gz');
 writeFileSync(archive,'synthetic');
 const commit='a'.repeat(40);
 const expected=create(dir,commit,archive,process.cwd());
 const check=()=>verify(dir,commit,expected);
 const data=check();
 assert.equal(data.node,process.version);
 assert.equal(create(join(tmp,'repeat'),commit,archive,process.cwd()),expected);
 assert.throws(()=>create(dir,commit,archive,process.cwd()),{code:'EEXIST'});
 assert.throws(()=>verify(dir,'b'.repeat(40),expected),/revision/);
 assert.throws(()=>verify(dir,commit,'0'.repeat(64)),/Manifest checksum/);
 for(const name of ['petigree.tar.gz','petigree.service','petigree-backup.timer','petigree-backup.service','manifest.json']){
  const file=join(dir,name);
  const original=readFileSync(file);
  writeFileSync(file,'changed');
  assert.throws(check,/checksum mismatch/i);
  unlinkSync(file);
  assert.throws(check,/contents/);
  symlinkSync(archive,file);
  assert.throws(check,/regular file/);
  unlinkSync(file);
  writeFileSync(file,original);
 }
 check();
 writeFileSync(join(dir,'.env'),'synthetic');
 assert.throws(check,/contents/);
 console.log('Candidate integrity and substitution tests passed.');
}finally{
 rmSync(tmp,{recursive:true,force:true});
}
