import { policy,removals,feedingRemovals } from './retention';
import { database } from './db';
import { getProfile,productHistory } from './profile';
import { careRecords,careAudit } from './care';
import { attachmentDeletionAudit } from './attachments';

// Capture a single SQLite read snapshot before sending any bytes. The three
// large sections are complete, validated JSON values already stored by Petigree.
export function exportParts(){
 const db=database();
 return db.transaction(()=>{
  const fields=JSON.stringify({
   version:8,feedingRemovals:feedingRemovals(),careRetention:policy(),careRemovals:removals(),
   exportedAt:new Date().toISOString(),profile:getProfile(),productHistory:productHistory(),
   care:careRecords(),careAudit:careAudit(),attachmentDeletionAudit:attachmentDeletionAudit(),
   completeDays:db.setting('complete-days',{})
  });
  const plans=db.plans.exportParts();
  const {ledger,attachments}=db.exportBodies();
  return [fields.slice(0,-1),',"planSnapshots":',...plans,',"ledger":',ledger,',"attachments":',attachments,'}'];
 },'read');
}

// Respect response backpressure, releasing consumed sections. Preserve
// surrogate pairs when an arbitrary chunk boundary bisects a character.
export function streamParts(parts:string[],limit=262144){
 const encoder=new TextEncoder();
 let index=0,offset=0;
 return new ReadableStream<Uint8Array>({
  pull(controller){
   const part=parts[index];
   let end=Math.min(offset+limit,part.length);
   const last=part.charCodeAt(end-1);
   if(end<part.length&&last>=0xd800&&last<=0xdbff)end++;
   controller.enqueue(encoder.encode(part.slice(offset,end)));
   offset=end;
   if(offset===part.length){
    parts[index++]='';
    offset=0;
    if(index===parts.length)controller.close();
   }
  },
  cancel(){parts.length=0;}
 });
}
