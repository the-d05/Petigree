// Only local invalidation signals cross tabs. Never broadcast credentials,
// care details, pending requests, or a signal that could enable device trust.
export type DeviceEvent='signed-out'|'offline-removed';
export function deviceEvents(receive:(event:DeviceEvent)=>void){
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('petigree-device'):null;
 if(channel)channel.onmessage=({data})=>{
  if(data==='signed-out'||data==='offline-removed')receive(data);
 };
 return {
  notify:(event:DeviceEvent)=>channel?.postMessage(event),
  close:()=>channel?.close()
 };
}

// On supported secure origins, serialize explicit opt-in with sign-out
// across tabs. A queued opt-in must still recheck authentication.
export function changeTrust(change:()=>Promise<void>){
 return navigator.locks?navigator.locks.request('petigree-trust',change):change();
}
