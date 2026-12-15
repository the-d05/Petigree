import {json,isHttpError} from '@sveltejs/kit';
import {database} from '#lib/server/db';
import {getProfile,productHistory} from '#lib/server/profile';
import {eventRequest} from '#lib/server/request';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(database().read(),{headers:{'cache-control':'no-store'}});
export const POST:RequestHandler=async({request})=>{
 try{
  const parsed=eventRequest.safeParse(await request.json());
  if(!parsed.success)return json({error:'Invalid event request'},{status:400});
  const action=parsed.data.action;
  if(action?.type==='serve'){
   const food=action.food,current=getProfile().foods[food.category];
   const known=current.id===food.id?current:productHistory().find(v=>v.product.id===food.id)?.product;
   if(!known||known.category!==food.category||known.verified!==food.verified||
      known.kcalPerServing!==food.kcalPerServing||known.adequacy!==food.adequacy)
    return json({error:'Food version conflict. Refresh the product catalog.'},{status:409});
  }
  return json(database().mutate(parsed.data),{headers:{'cache-control':'no-store'}});
 }catch(error){
  if(isHttpError(error)&&error.status===413)return json({error:'Request body too large'},{status:413});
  const message=error instanceof Error?error.message:'Request failed';
  return json({error:message},{status:/conflict|Duplicate/i.test(message)?409:400});
 }
};
