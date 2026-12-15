import {json} from '@sveltejs/kit';
import {careRecords,addCare} from '$lib/server/care';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(careRecords());
export const POST:RequestHandler=async({request})=>{try{return json(addCare(await request.json()));}catch{return json({error:'Invalid or conflicting care record'},{status:400});}};
