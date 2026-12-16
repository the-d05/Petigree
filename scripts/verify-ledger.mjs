import {isDeepStrictEqual} from 'node:util';

/** @param {unknown} value */
function requireValid(value){
 if(!value)throw Error('Inconsistent Petigree ledger');
}

// Call on a private copy or inside a transaction so both reads see the same revision.
/** @param {import('node:sqlite').DatabaseSync} db */
export function verifyLedger(db){
  const row=db.prepare('SELECT revision,body FROM ledger_state WHERE id=1').get();
  const state=JSON.parse(String(row?.body));
  requireValid(row&&Number.isSafeInteger(state.revision)&&state.revision===row.revision&&Array.isArray(state.events));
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
}
