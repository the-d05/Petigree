import {json} from '@sveltejs/kit';
import {attachmentList,addAttachment} from '#lib/server/attachments';
import type {RequestHandler} from './$types';
export const GET=()=>json(attachmentList());
export const POST:RequestHandler=async({request})=>{
 try{
  const form=await request.formData(),careId=form.get('careId'),file=form.get('file');
  if(typeof careId!=='string'||!(file instanceof File))return json({error:'Care record and file required'},{status:400});
  return json(await addAttachment(careId,file));
 }catch{return json({error:'Invalid attachment or storage limit exceeded'},{status:400});}
};
