import type {RequestHandler} from './$types';
import {database} from '$lib/server/db';
export const GET:RequestHandler=({request})=>{
 const encoder=new TextEncoder();
 let timer:ReturnType<typeof setInterval>|undefined;
 let cleanup=()=>{};
 const stream=new ReadableStream<Uint8Array>({
  start(controller){
   let previous=-1,closed=false;
   const stop=()=>{if(closed)return;closed=true;clearInterval(timer);request.signal.removeEventListener('abort',stop);try{controller.close();}catch{}};
   cleanup=stop;
   const tick=()=>{if(closed)return;try{
    const revision=database().read().revision;
    if(revision!==previous){controller.enqueue(encoder.encode('data: '+JSON.stringify({revision})+'\n\n'));previous=revision;}
    else controller.enqueue(encoder.encode(': heartbeat\n\n'));
   }catch{stop();}};
   request.signal.addEventListener('abort',stop,{once:true});
   if(request.signal.aborted){stop();return;}
   tick();if(!closed)timer=setInterval(tick,3000);
  },
  cancel(){cleanup();}
 });
 return new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-store','x-accel-buffering':'no'}});
};
