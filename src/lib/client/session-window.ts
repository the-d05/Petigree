import {accessDenied} from './api-fetch';
import {lifetimeHeader,localDeadline,validTrust} from '../domain/session-policy';

// Keep this independent of the feeding poll. Open dialogs and in-flight
// writes must never suspend the access deadline or a revocation check.
export function sessionWindow(lock:()=>void,denied:()=>Promise<void>){
 let wall=0,monotonic=0,closed=false;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let checking:AbortController|undefined;

 function close(){
  closed=true;
  clearTimeout(timer);
  checking?.abort();
 }
 function check(){
  if(closed)return false;
  if(wall&&(!validTrust(wall)||performance.now()>=monotonic)){
   close();
   lock();
   return false;
  }
  return true;
 }
 function limit(expires:number){
  if(!check())return false;
  if(!validTrust(expires)){close();lock();return false;}
  const duration=expires-Date.now();
  wall=wall?Math.min(wall,expires):expires;
  monotonic=Math.min(monotonic||Infinity,performance.now()+duration);
  clearTimeout(timer);
  const schedule=()=>{
   if(!check())return;
   const left=Math.min(wall-Date.now(),monotonic-performance.now());
   timer=setTimeout(schedule,Math.max(1,Math.ceil(left)));
  };
  schedule();
  return !closed;
 }
 function observe(response:Response,requestedAt:number){
  return limit(localDeadline(response.headers.get(lifetimeHeader),requestedAt));
 }
 async function verify(){
  if(!check()||!wall||checking||!navigator.onLine)return;
  const controller=new AbortController();
  checking=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
   const start=Date.now();
   const response=await fetch('/api/session/status',{cache:'no-store',redirect:'manual',signal:controller.signal});
   if(closed)return;
   if(accessDenied(response)){
    close();
    await denied();
   }else if(response.status===204)return observe(response,start);
  }catch{
   // Network loss grants no extra access. Keep the existing deadline.
   check();
  }finally{
   clearTimeout(timeout);
   checking=undefined;
  }
 }
 return {get expires(){return wall;},check,limit,observe,verify,close};
}
