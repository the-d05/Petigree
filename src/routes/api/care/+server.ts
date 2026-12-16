import {json} from '@sveltejs/kit';
import {careRecords,addCare,DuplicateMedication} from '#lib/server/care';
import type {RequestHandler} from './$types';
import {careVersion} from '#lib/server/care-version';
import {database} from '#lib/server/db';
import {attachmentList} from '#lib/server/attachments';
export const GET:RequestHandler=({url})=>{
 if(url.searchParams.get('view')!=='journal')return json(careRecords());
 const snapshot=database().transaction(()=>({
  version:careVersion(),care:careRecords(),attachments:attachmentList()
 }));
 return json(snapshot);
};
export const POST:RequestHandler=async({request})=>{try{return json(addCare(await request.json(),request.headers.get("X-Confirm-Record")));}catch(e){if(e instanceof DuplicateMedication)return json({id:e.prior.id,at:e.prior.at},{status:409});return json({error:'Invalid or conflicting care record'},{status:400});}};
