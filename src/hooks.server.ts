import {version} from '$app/env';
import type {Handle} from '@sveltejs/kit/hooks';
import {env} from 'node:process';
import {createHash,timingSafeEqual} from 'node:crypto';
import {lifetimeHeader} from '#lib/domain/session-policy';
import {createSession,sessionRemainingMs,revokeSession,sessionMaxAge} from '#lib/server/session';
// Bounded, process-wide throttle avoids trusting spoofable proxy address headers.
const failures:number[]=[];
const interval=60_000,attemptLimit=8;
function throttled(){const cutoff=Date.now()-interval;while(failures.length&&failures[0]<=cutoff)failures.shift();return failures.length>=attemptLimit;}
// Single household access gate. HTTPS is required outside loopback testing.
const authorize:Handle=async({event,resolve})=>{
 if(event.url.pathname==='/api/health')return resolve(event);
 // Reject declared oversized bodies before parsing; the adapter also bounds streaming bodies.
 const length=event.request.headers.get('content-length');
 if(length!==null&&Number(length)>6*1024*1024)return new Response('Request body too large',{status:413});
 // Public empty application shell contains no server-side household data.
 if(event.url.pathname==='/offline-shell'&&event.request.method==='GET')return resolve(event);
 const secret=env.PETIGREE_PASSWORD;
 if(!secret)return new Response('PETIGREE_PASSWORD must be configured',{status:503});
 const supplied=event.request.headers.get('authorization')||'';
 const expected='Basic '+Buffer.from('petigree:'+secret).toString('base64');
 const a=createHash('sha256').update(supplied).digest(),b=createHash('sha256').update(expected).digest();
 const token=event.cookies.get('petigree_session');
 const basic=timingSafeEqual(a,b);
 const login=event.url.pathname==='/api/session/login'&&event.request.method==='POST';
 const remaining=login||event.url.pathname==='/login'?0:sessionRemainingMs(token,secret);
 if(!login&&event.url.pathname!=='/login'&&!remaining)return event.request.method==='GET'&&!event.url.pathname.startsWith('/api/')&&event.request.headers.get('accept')?.includes('text/html')?new Response(null,{status:303,headers:{Location:'/login','Cache-Control':'no-store'}}):new Response('Authentication required',{status:401,headers:{'Cache-Control':'no-store'}});
 if(event.request.method==='GET'&&remaining){
  if(event.url.pathname==='/api/session/status')return new Response(null,{status:204,headers:{[lifetimeHeader]:String(remaining)}});
  if(event.url.pathname==='/api/profile')event.setHeaders({[lifetimeHeader]:String(remaining)});
 }
 if(!['GET','HEAD','OPTIONS'].includes(event.request.method)&&event.request.headers.get('origin')!==event.url.origin)return new Response('Invalid origin',{status:403});
 if(event.url.pathname==='/api/session/logout'&&event.request.method==='POST'){
  revokeSession(token);return new Response(null,{status:204,headers:{'Cache-Control':'no-store','Set-Cookie':'petigree_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'+(event.url.protocol==='https:'?'; Secure':'')}});
 }
 if(event.url.pathname==='/api/session/login'&&event.request.method==='POST'){
  if(throttled())return new Response('Too many sign-in attempts',{status:429,headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  if(!basic){failures.push(Date.now());return new Response('Credentials required',{status:401,headers:{'Cache-Control':'no-store'}});}
  failures.length=0;
  const issued=createSession(secret,token);
  return new Response(null,{status:204,headers:{'Cache-Control':'no-store','Set-Cookie':'petigree_session='+issued+'; Path=/; Max-Age='+sessionMaxAge+'; HttpOnly; SameSite=Strict'+(event.url.protocol==='https:'?'; Secure':'')}});
 }
 return resolve(event);
};

// Never serialize the request, URL, route parameters, identity or error.
export const handle:Handle=async input=>{
 const start=performance.now();
 let status=500;
 try{
  const response=await authorize(input);
  status=response.status;
  // Apply to successful responses, redirects, login/logout and denied requests alike.
  const headers=new Headers(response.headers);
  if(input.event.url.pathname==='/offline-shell'&&status===200)headers.set('X-Petigree-Shell',version);
  headers.set('Cache-Control','no-store');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('X-Frame-Options','DENY');
  headers.set('Referrer-Policy','no-referrer');
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  if(input.event.url.protocol==='https:')headers.set('Strict-Transport-Security','max-age=31536000');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }finally{
  console.info(JSON.stringify({
   event:'http_request',time:new Date().toISOString(),
   scope:input.event.url.pathname.startsWith('/api/')?'api':'page',
   status,durationMs:Math.round(performance.now()-start)
  }));
 }
};

export const handleError=()=>{
 console.error(JSON.stringify({event:'unexpected_error',time:new Date().toISOString()}));
 return {message:'Unexpected server error'};
};
