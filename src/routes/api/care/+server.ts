import {json} from '@sveltejs/kit';
import {careRecords,addCare,DuplicateMedication} from '#lib/server/care';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(careRecords());
export const POST:RequestHandler=async({request})=>{try{return json(addCare(await request.json(),request.headers.get("X-Confirm-Record")));}catch(e){if(e instanceof DuplicateMedication)return json({id:e.prior.id,at:e.prior.at},{status:409});return json({error:'Invalid or conflicting care record'},{status:400});}};
