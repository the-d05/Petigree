import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

/** @param {unknown} value */
function requireValid(value){
 if(!value)throw Error('Inconsistent Petigree ledger');
}

// Call on a private copy or inside a transaction so both reads see the same revision.
/** @param {import('node:sqlite').DatabaseSync} db */
export function verifyLedger(db){
 try{return replayLedger(db);}
 catch{throw Error('Inconsistent Petigree ledger');}
}

/** @param {import('node:sqlite').DatabaseSync} db */
function replayLedger(db){
  const row=db.prepare('SELECT revision,body FROM ledger_state WHERE id=1').get();
  const state=JSON.parse(String(row?.body));
  requireValid(row&&Number.isSafeInteger(state.revision)&&state.revision===row.revision&&Array.isArray(state.events));
  requireValid(state.generation===undefined||typeof state.generation==='string'&&state.generation.length>0);
  const records=new Map();
  let index=0,revision=state.revision-state.events.length;
  requireValid(revision>=0&&(state.generation?revision>0:revision===0));
  for(const entry of db.prepare('SELECT revision,event_id,body FROM event_log ORDER BY revision').iterate()){
   const event=state.events[index++];
   requireValid(event&&event.revision===++revision&&entry.revision===revision&&entry.event_id===event.id);
   requireValid(isDeepStrictEqual(event,JSON.parse(String(entry.body))));
   for(const change of event.changes){
    requireValid(isDeepStrictEqual(records.get(change.id)??null,change.before));
    if(change.after){requireValid(change.after.id===change.id);records.set(change.id,change.after);}
    else records.delete(change.id);
   }
  }
  requireValid(index===state.events.length&&isDeepStrictEqual(Object.fromEntries(records),state.records));
  return state.generation===undefined?undefined:String(state.generation);
}

// The archive spans multiple planner versions. Validate the shared lookup
// fields without reinterpreting historical results or requiring unique IDs.
/** @param {unknown} value */
export function validatePlanSnapshot(value){
 if(!value||typeof value!=='object'||
    !('id' in value)||typeof value.id!=='string'||!value.id.trim()||
    !('day' in value)||typeof value.day!=='string'||!value.day.trim()||
    !('zone' in value)||typeof value.zone!=='string'||!value.zone.trim()||
    !('result' in value)||!value.result||typeof value.result!=='object'||
    !('feasible' in value.result)||typeof value.result.feasible!=='boolean')
  throw Error('Invalid Petigree plan archive');
}

/** @param {unknown} body */
function parseArchive(body){
 if(typeof body==='string'){
  try{return JSON.parse(body);}catch{ /* Avoid logging the stored content. */ }
 }
 throw Error('Invalid Petigree plan archive');
}

/** @param {import('node:sqlite').DatabaseSync} db */
export function checkPlanLayout(db){
 const columns=db.prepare("SELECT name,type,pk FROM pragma_table_info('plan_archive') ORDER BY cid").all();
 if(columns.length!==2||columns[0].name!=='seq'||columns[0].type!=='INTEGER'||columns[0].pk!==1||
    columns[1].name!=='body'||columns[1].type!=='TEXT'||columns[1].pk!==0||
    !db.prepare("SELECT 1 FROM pragma_index_list('plan_archive') WHERE name='plan_feasible_by_day' AND partial=1").get()||
    db.prepare("SELECT 1 FROM settings WHERE key='plan-snapshots'").get())
  throw Error('Incompatible or mixed Petigree plan archive');
}

/** @param {import('node:sqlite').DatabaseSync} db */
export function verifyPlanArchive(db){
 const version=db.prepare('PRAGMA user_version').get()?.user_version;
 if(version!==1&&version!==2)throw Error('Unsupported Petigree backup schema');
 if(version===1){
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='plan_archive'").get())
   throw Error('Mixed Petigree plan archive schemas');
  const legacy=db.prepare("SELECT body FROM settings WHERE key='plan-snapshots'").get();
  if(!legacy)return;
  const plans=parseArchive(legacy.body);
  if(!Array.isArray(plans))throw Error('Invalid Petigree plan archive');
  for(const plan of plans)validatePlanSnapshot(plan);
  return;
 }
 checkPlanLayout(db);
 for(const row of db.prepare('SELECT seq,body FROM plan_archive ORDER BY seq').iterate()){
  if(!Number.isSafeInteger(row.seq))throw Error('Invalid Petigree plan sequence');
  validatePlanSnapshot(parseArchive(row.body));
 }
}

// Check document bytes and their care references without exposing private
// metadata or JSON excerpts in errors from the standalone backup command.
/** @param {import('node:sqlite').DatabaseSync} db */
export function verifyDocuments(db){
 try{
  const setting=db.prepare('SELECT body FROM settings WHERE key=?');
  const care=JSON.parse(String(setting.get('care')?.body??'[]'));
  const files=JSON.parse(String(setting.get('attachments')?.body??'[]'));
  requireValid(Array.isArray(care)&&Array.isArray(files));
  const ids=new Set(care.map((/** @type {{id:string}} */ item)=>item.id));
  for(const file of files){
   const data=Buffer.from(file.data,'base64');
   requireValid(ids.has(file.careId)&&data.length===file.size);
   requireValid(createHash('sha256').update(data).digest('hex')===file.sha256);
  }
 }catch{throw Error('Inconsistent Petigree documents');}
}
