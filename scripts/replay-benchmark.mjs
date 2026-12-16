// Run with Node 24 after npm ci. Only synthetic, private temporary databases.
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'vite';
import {verifyLedger} from './verify-ledger.mjs';

const vite = await createServer({
 configFile:false, appType:'custom', server:{middlewareMode:true, watch:null, hmr:false}
});
const {emptyLedger, execute, reverseEvent, applyDelta} = await vite.ssrLoadModule('/src/lib/domain/feeding.ts');
const {cursorFor,maxBatch} = await vite.ssrLoadModule('/src/lib/domain/sync.ts');
const {reviewPending} = await vite.ssrLoadModule('/src/lib/client/outbox.ts');
const {Store} = await vite.ssrLoadModule('/src/lib/server/store.ts');
await vite.close();

const day = 86400000;
const end = Date.UTC(2026,0,1);
const foods = Object.fromEntries(['pate','dry','chase'].map((category,i) => [
 category, {id:'synthetic-'+category, category, verified:true, kcalPerServing:[40,50,2][i],
  adequacy:category==='chase'?'supplemental':'complete'}
]));
const iso = (date,minutes) => new Date(date+60000*minutes).toISOString();
const elapsed = start => Math.round((performance.now()-start)*10)/10;
function preview(state,{eventId,at,action,reverse,expected}) {
 return action ? execute(state,action,eventId,at,expected) : reverseEvent(state,reverse,eventId,at,expected);
}

function dailyRequests(date,uid) {
 const requests = [];
 function add(minute,body) {
  const eventId = uid();
  requests.push({eventId,at:iso(date,minute),...body});
  return eventId;
 }
 for (const [meal,category,minute] of [
  ['breakfast','pate',720], ['breakfast','dry',730], ['lunch','pate',990],
  ['lunch','chase',1020], ['dinner','pate',1320], ['dinner','chase',1360]
 ]) {
  const id = uid();
  add(minute,{action:{type:'serve',id,meal,petId:'default',food:foods[category],
   offered:category==='chase'?3:1,...(category==='dry'?{dryMode:'top-up'}:{})}});
  if (category==='chase') continue;
  const removed = add(minute+4,{action:{type:'remove',id,consumed:1}});
  if (meal==='lunch') {
   add(minute+5,{reverse:removed});
   add(minute+6,{action:{type:'remove',id,consumed:0.75}});
  }
 }
 return requests;
}

// Closed, independent days allow linear fixture preparation. The measured
// review and delivery paths operate on the entire history.
function seed(path,years,uid) {
 new Store(path).close();
 const db = new DatabaseSync(path);
 try {
  const state = emptyLedger();
  db.exec('BEGIN IMMEDIATE');
  const insert = db.prepare('INSERT INTO event_log VALUES(?,?,?,?)');
  for (let date=Date.UTC(2026-years,0,1);date<end;date+=day) {
   const daily = dailyRequests(date,uid).reduce(preview,emptyLedger());
   assert.ok(Object.values(daily.records).every(r=>r.finalizedAt));
   Object.assign(state.records,daily.records);
   for (const event of daily.events) {
    event.revision = ++state.revision;
    insert.run(event.revision,event.id,event.at,JSON.stringify(event));
    state.events.push(event);
   }
  }
  db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(state.revision,JSON.stringify(state));
  db.exec('COMMIT');
  return {events:state.revision,corrections:state.events.filter(e=>e.reverses).length,
   lastId:state.events.at(-1).id};
 } finally { db.close(); }
}

function measure(path,years,daysToPersist,mode) {
 let serial = 0;
 const uid = () => '00000000-0000-4000-8000-'+String(++serial).padStart(12,'0');
 const {events,corrections,lastId} = seed(path,years,uid);
 const dbBytes = statSync(path).size;
 const conflict = {eventId:uid(),reverse:lastId,at:iso(end,610),expected:events};
 const queue = [conflict];
 for (let i=0;i<7;i++) {
  for (const entry of dailyRequests(end+i*day,uid)) queue.push({...entry,expected:events+queue.length});
 }
 let store = new Store(path);
 const result = {mode,years,events,corrections,dbBytes,queued:queue.length};
 try {
  // A second client reversed the same treat and recorded a replacement.
  store.mutate({...conflict,eventId:uid(),at:iso(end,600)});
  const base = store.mutate({eventId:uid(),at:iso(end,605),expected:events+1,
   action:{type:'serve',id:uid(),petId:'default',meal:'dinner',food:foods.chase,offered:2}});
  const start = performance.now();
  const review = reviewPending(base,queue,[],preview);
  result.reviewMs = elapsed(start);
  assert.equal(review.unresolved,true);
  assert.equal(review.rows[0].status,'conflict');
  assert.ok(review.rows.slice(1).every(row=>row.status==='retry'));
  const selected = performance.now();
  const resolved = reviewPending(base,queue,[conflict.eventId],preview);
  result.discardReviewMs = elapsed(selected);
  assert.equal(resolved.unresolved,false);
  assert.equal(resolved.rows[0].status,'discard');
  assert.deepEqual(resolved.next,queue.slice(1).map((entry,i)=>({...entry,expected:base.revision+i})));
  const batch = resolved.next.slice(0,12*daysToPersist);
  result.persisted = batch.length;
  const size = mode==='batch'?maxBatch:1;
  assert.ok(Number.isInteger(size)&&size>0);
  const groups = [];
  for (let i=0;i<batch.length;i+=size) groups.push(batch.slice(i,i+size));
  result.transactions = groups.length;
  result.retryEntries = groups.at(-1).length;
  let previous = base;
  let cursor;
  const persist = group => mode==='batch'?store.mutateBatch(group,cursor):store.mutate(group[0]);
  const writing = performance.now();
  for (const group of groups) {
   cursor = cursorFor(previous);
   previous = persist(group);
   assert.equal(previous.events.at(-1).id,group.at(-1).eventId);
  }
  result.writeMs = elapsed(writing);
  store.close();
  store = new Store(path);
  const retry = performance.now();
  const last = persist(groups.at(-1));
  result.restartRetryMs = elapsed(retry);
  assert.equal(last.revision,base.revision+batch.length);
  const delta = store.changesSince(cursorFor(base));
  assert.deepEqual(delta.events.map(e=>e.id),batch.map(r=>r.eventId));
  assert.deepEqual(applyDelta(base,delta),last);
  result.deltaBytes = Buffer.byteLength(JSON.stringify(delta));
  result.snapshotBytes = Buffer.byteLength(store.snapshotJson());
 } finally { store.close(); }
 const db = new DatabaseSync(path,{readOnly:true});
 try { verifyLedger(db); } finally { db.close(); }
 return result;
}

const daysToPersist = Number(process.argv[2]??1);
assert.ok(Number.isInteger(daysToPersist)&&daysToPersist>=1&&daysToPersist<=7,'Pass 1 to 7 days');
const mode = process.argv[3]??'single';
assert.ok(mode==='single'||mode==='batch','Pass single or batch');
const root = mkdtempSync(join(tmpdir(),'petigree-replay-'));
try {
 for (const years of [1,5,10]) {
  console.log(JSON.stringify(measure(join(root,years+'.sqlite'),years,daysToPersist,mode)));
 }
} finally { rmSync(root,{recursive:true,force:true}); }
