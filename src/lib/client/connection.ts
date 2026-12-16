// The stream is a hint only. Polls also handle missed messages, trust expiry,
// profile changes and local midnight when the feeding revision stays constant.
export function watchConnection(handlers:{
 tick:()=>void;
 disconnected:()=>void;
 reconnected:()=>void;
 revision:(value:number)=>void;
}){
 const timer=setInterval(handlers.tick,5000);
 window.addEventListener('offline',handlers.disconnected);
 window.addEventListener('online',handlers.reconnected);
 const stream=new EventSource('/api/ledger/stream');
 stream.onmessage=event=>{
  let data;
  try{data=JSON.parse(event.data);}catch{return;}
  if(Number.isSafeInteger(data?.revision))handlers.revision(data.revision);
 };
 return ()=>{
  window.removeEventListener('offline',handlers.disconnected);
  window.removeEventListener('online',handlers.reconnected);
  clearInterval(timer);
  stream.close();
 };
}
