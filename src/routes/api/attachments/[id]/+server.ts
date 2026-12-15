import {attachment,deleteAttachment} from '#lib/server/attachments';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=({params})=>{
 const a=attachment(params.id);
 if(!a)return new Response('Not found',{status:404});
 return new Response(new Uint8Array(Buffer.from(a.data,'base64')),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(a.name),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
};

export const DELETE:RequestHandler=async({params,request})=>{
 try{const body=await request.json();if(typeof body.reason!=='string')return new Response('Reason required',{status:400});return new Response(null,{status:deleteAttachment(params.id,body.reason)?204:404});}catch{return new Response('Invalid deletion request',{status:400});}
};
