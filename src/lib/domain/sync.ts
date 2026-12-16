import type {Ledger,Event} from './feeding';

export type Cursor={revision:number;id:string;generation?:string};
export type Delta={from:Cursor;revision:number;events:Event[]};
export const maxDelta=128;
export function cursorFor(state:Ledger):Cursor|undefined{
 const last=state.events.at(-1);
 if(!last||last.revision!==state.revision)return;
 return {revision:last.revision,id:last.id,generation:state.generation};
}
export function syncHeaders(state?:Ledger):Record<string,string>{
 const c=state&&cursorFor(state);
 return c?{'x-petigree-after':JSON.stringify([c.revision,c.id,c.generation??null])}:{};
}
export function parseCursor(value:string|null):Cursor|undefined{
 if(!value||value.length>256)return;
 try{
  const tuple=JSON.parse(value);
  if(!Array.isArray(tuple)||tuple.length!==3)return;
  const [revision,id,generation]=tuple;
  if(!Number.isSafeInteger(revision)||revision<1||typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id))return;
  if(generation!==null&&(typeof generation!=='string'||!generation))return;
  return {revision,id,generation:generation??undefined};
 }catch{return;}
}
export function deltaFrom(state:Ledger,c:Cursor):Delta|undefined{
 const count=state.revision-c.revision;
 if(count<0||count>maxDelta||state.generation!==c.generation)return;
 const anchor=state.events.at(-1-count);
 if(anchor?.id!==c.id||anchor.revision!==c.revision)return;
 return {from:c,revision:state.revision,events:count?state.events.slice(-count):[]};
}

// Bound replay work and lock duration on the single SQLite writer.
export const maxBatch=24;
export function includesCursor(state:Ledger,c:Cursor){
 const offset=state.revision-c.revision;
 if(offset<0||state.generation!==c.generation)return false;
 const anchor=state.events.at(-1-offset);
 return anchor?.revision===c.revision&&anchor.id===c.id;
}
