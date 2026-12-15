import type {Handle} from '@sveltejs/kit';
import {env} from '$env/dynamic/private';
import {createHash,timingSafeEqual} from 'node:crypto';
// Initial single-household access gate. Require HTTPS in deployment.
export const handle:Handle=async({event,resolve})=>{
 if(event.url.pathname==='/api/health')return resolve(event);
 const secret=env.PETIGREE_PASSWORD;
 if(!secret)return new Response('PETIGREE_PASSWORD must be configured',{status:503});
 const supplied=event.request.headers.get('authorization')||'';
 const expected='Basic '+Buffer.from('petigree:'+secret).toString('base64');
 const a=createHash('sha256').update(supplied).digest(),b=createHash('sha256').update(expected).digest();
 if(!timingSafeEqual(a,b))return new Response('Authentication required',{status:401,headers:{'WWW-Authenticate':'Basic realm="Petigree", charset="UTF-8"'}});
 if(!['GET','HEAD','OPTIONS'].includes(event.request.method)&&event.request.headers.get('origin')!==event.url.origin)return new Response('Invalid origin',{status:403});
 const response=await resolve(event);
 response.headers.set('Cache-Control','no-store');
 response.headers.set('X-Content-Type-Options','nosniff');
 response.headers.set('X-Frame-Options','DENY');
 response.headers.set('Referrer-Policy','no-referrer');
 response.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 if(event.url.protocol==='https:')response.headers.set('Strict-Transport-Security','max-age=31536000');
 return response;
};
