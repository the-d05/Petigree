import {version} from '$app/env';

export type FileStatus='present'|'missing'|'outdated'|'failed'|'unavailable';

export async function checkFiles(repair=false):Promise<FileStatus>{
 try{
  const controller=navigator.serviceWorker?.controller;
  if(!controller)return 'unavailable';
  const {port1,port2}=new MessageChannel();
  return await new Promise<FileStatus>(resolve=>{
   const finish=(status:FileStatus)=>{
    clearTimeout(timer);
    port1.close();
    resolve(status);
   };
   const timer=setTimeout(()=>finish('failed'),repair?15000:4000);
   port1.onmessage=({data})=>{
    if(navigator.serviceWorker.controller!==controller)return finish('outdated');
    finish(data==='present'||data==='missing'||data==='outdated'?data:'failed');
   };
   try{controller.postMessage({type:'petigree-offline-files',version,repair},[port2]);}
   catch{finish('failed');}
  });
 }catch{return 'unavailable';}
}
