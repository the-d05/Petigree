import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {eventRequest} from '$lib/server/request';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(database().read(),{headers:{'cache-control':'no-store'}});
export const POST:RequestHandler=async({request})=>{
 try{
  const parsed=eventRequest.safeParse(await request.json());
  if(!parsed.success)return json({error:'Invalid event request'},{status:400});
  return json(database().mutate(parsed.data),{headers:{'cache-control':'no-store'}});
 }catch(error){
  const message=error instanceof Error?error.message:'Request failed';
  return json({error:message},{status:/conflict|Duplicate/i.test(message)?409:400});
 }
};
