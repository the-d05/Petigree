import {json} from '@sveltejs/kit';
import {z} from 'zod';
import {database} from '$lib/server/db';
import {policy,preview,removeCare} from '$lib/server/retention';
import type {RequestHandler} from './$types';

const setting=z.object({days:z.number().int().min(1).max(36500).nullable()}).strict();
const target=z.object({id:z.string().uuid().optional()}).strict();
const confirmation=target.extend({token:z.string().max(128),confirm:z.literal(true)});
const invalid=()=>json({error:'Invalid retention request'},{status:400});
export const GET:RequestHandler=()=>json(policy());
export const PUT:RequestHandler=async({request})=>{
 const input=setting.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 database().setSetting('care-policy',input.data);
 return json(input.data);
};
export const POST:RequestHandler=async({request,cookies})=>{
 const input=target.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 return json(preview(input.data.id,cookies.get('petigree_session')!));
};
export const DELETE:RequestHandler=async({request,cookies})=>{
 const input=confirmation.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 return removeCare(input.data.id,input.data.token,cookies.get('petigree_session')!)
  ?new Response(null,{status:204})
  :json({error:'Selection changed or expired. Preview again.'},{status:409});
};
