import {json} from '@sveltejs/kit';
import {z} from 'zod';
import {policy,savePolicy,preview,removeCare} from '#lib/server/retention';
import type {RequestHandler} from './$types';

const setting=z.object({days:z.number().int().min(1).max(36500).nullable(),revision:z.number().int().nonnegative()}).strict();
const target=z.object({revision:z.number().int().nonnegative(),id:z.string().uuid().optional()}).strict();
const confirmation=target.extend({token:z.string().max(128),confirm:z.literal(true)});
const invalid=()=>json({error:'Invalid retention request'},{status:400});
export const GET:RequestHandler=()=>json(policy());
export const PUT:RequestHandler=async({request})=>{
 const input=setting.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 const next=savePolicy(input.data.days,input.data.revision);
 return next?json(next):json({error:'Retention preference changed. Reload and review.'},{status:409});
};
export const POST:RequestHandler=async({request,cookies})=>{
 const input=target.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 if(input.data.revision!==policy().revision)return json({error:'Retention settings changed. Reload.'},{status:409});
 return json(preview(input.data.id,cookies.get('petigree_session')!));
};
export const DELETE:RequestHandler=async({request,cookies})=>{
 const input=confirmation.safeParse(await request.json().catch(()=>null));
 if(!input.success)return invalid();
 return input.data.revision===policy().revision&&removeCare(input.data.id,input.data.token,cookies.get('petigree_session')!)
  ?new Response(null,{status:204})
  :json({error:'Selection changed or expired. Preview again.'},{status:409});
};
