// The stream is a hint only. Polls also handle missed messages, trust expiry,
// profile changes and local midnight when the feeding revision stays constant.
export function watchConnection(handlers:{
 tick:()=>void;
 disconnected:()=>void;
 reconnected:()=>void;
 verify:()=>void;
 revision:(value:number)=>void;
}){
 const timer=setInterval(handlers.tick,5000);
 const resume=()=>{if(document.visibilityState==='visible')handlers.verify();};
 const restored=(event:PageTransitionEvent)=>{if(event.persisted)resume();};
 window.addEventListener('offline',handlers.disconnected);
 window.addEventListener('online',handlers.reconnected);
 document.addEventListener('visibilitychange',resume);
 window.addEventListener('pageshow',restored);
 const stream=new EventSource('/api/ledger/stream');
 stream.addEventListener('session-ended',handlers.verify);
 stream.onerror=handlers.verify;
 stream.onmessage=event=>{
  let data;
  try{data=JSON.parse(event.data);}catch{return;}
  if(Number.isSafeInteger(data?.revision))handlers.revision(data.revision);
 };
 return ()=>{
  window.removeEventListener('offline',handlers.disconnected);
  window.removeEventListener('online',handlers.reconnected);
  document.removeEventListener('visibilitychange',resume);
  window.removeEventListener('pageshow',restored);
  clearInterval(timer);
  stream.close();
 };
}
