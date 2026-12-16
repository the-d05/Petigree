import {maxBatch,deltaFrom,parseCursor} from '#lib/domain/sync';
import {json,isHttpError} from '@sveltejs/kit';
import {database} from '#lib/server/db';
import {getProfile,productHistory} from '#lib/server/profile';
import {eventRequest} from '#lib/server/request';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=({request})=>{
 const cursor=parseCursor(request.headers.get('x-petigree-after'));
 const delta=cursor&&database().changesSince(cursor);
 if(delta&&!delta.events.length)return new Response(null,{status:204});
 return delta?json(delta):new Response(database().snapshotJson(),{headers:{'content-type':'application/json'}});
};
export const POST:RequestHandler=async({request})=>{
 try{
  const header=request.headers.get('x-petigree-after');
  const cursor=parseCursor(header);
  if(header!==null&&!cursor)return json({error:'Invalid ledger cursor'},{status:400});
  const body=await request.json();
  const parsed=eventRequest.array().min(1).max(maxBatch).safeParse(Array.isArray(body)?body:[body]);
  if(!parsed.success)return json({error:'Invalid event request'},{status:400});
  const offers=parsed.data.flatMap(({action})=>action?.type==='serve'?[action.food]:[]);
  if(offers.length){
   const {foods}=getProfile();
   const history=offers.some(f=>foods[f.category].id!==f.id)?productHistory():[];
   for(const food of offers){
    const current=foods[food.category];
    const known=current.id===food.id?current:history.find(v=>v.product.id===food.id)?.product;
    if(!known||known.category!==food.category||known.verified!==food.verified||
       known.kcalPerServing!==food.kcalPerServing||known.adequacy!==food.adequacy)
     return json({error:'Food version conflict. Refresh the product catalog.'},{status:409});
   }
  }
  const state=database().mutateBatch(parsed.data,cursor);
  const delta=cursor&&deltaFrom(state,cursor);
  return json(delta?.events.length?delta:state);
 }catch(error){
  if(isHttpError(error)&&error.status===413)return json({error:'Request body too large'},{status:413});
  const message=error instanceof Error?error.message:'Request failed';
  return json({error:message},{status:/conflict|Duplicate/i.test(message)?409:400});
 }
};
