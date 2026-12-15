import {json} from '@sveltejs/kit';
import {z} from 'zod';
import {previewFeeding,removeFeeding} from '#lib/server/retention';
import type {RequestHandler} from './$types';
const confirmation=z.object({token:z.string().max(128),confirm:z.literal(true)}).strict();
export const POST:RequestHandler=({cookies})=>json(previewFeeding(cookies.get('petigree_session')!));
export const DELETE:RequestHandler=async({cookies,request})=>{
 const input=confirmation.safeParse(await request.json().catch(()=>null));
 if(!input.success)return json({error:'Invalid feeding retention request'},{status:400});
 return removeFeeding(input.data.token,cookies.get('petigree_session')!)?new Response(null,{status:204}):json({error:'Preview changed or expired. Review again.'},{status:409});
};
