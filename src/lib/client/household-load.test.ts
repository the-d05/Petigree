import {afterEach,expect,it,vi} from 'vitest';
import {loadHousehold} from './household-load';
import {SessionExpired} from './outbox';

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
const profile='/api/profile',care='/api/care?view=journal';

it.each([profile,care])('honors a delayed 401 from %s after its sibling fails',async denied=>{
 let deny!:(response:Response)=>void;
 const delayed=new Promise<Response>(resolve=>{deny=resolve;});
 vi.stubGlobal('fetch',vi.fn((path:string)=>path===denied?delayed:Promise.reject(new TypeError('Offline'))));
 const result=expect(loadHousehold()).rejects.toBeInstanceOf(SessionExpired);
 await Promise.resolve();
 deny(new Response(null,{status:401}));
 await result;
});
it.each([profile,care])('immediately honors a 401 from %s while its sibling hangs',async denied=>{
 let sibling!:AbortSignal;
 vi.stubGlobal('fetch',vi.fn(async(path:string,{signal}:{signal:AbortSignal})=>{
  if(path===denied)return new Response(null,{status:401});
  sibling=signal;
  return new Promise<Response>(()=>{});
 }));
 await expect(loadHousehold()).rejects.toBeInstanceOf(SessionExpired);
 expect(sibling.aborted).toBe(true);
});
it('bounds the wait for a transport failure without reporting expiry',async()=>{
 vi.useFakeTimers();
 vi.stubGlobal('fetch',vi.fn(async(path:string,{signal}:{signal:AbortSignal})=>{
  if(path===profile)return Response.json({});
  return new Promise<Response>((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
 }));
 const result=expect(loadHousehold()).rejects.toMatchObject({name:'AbortError'});
 await vi.advanceTimersByTimeAsync(10_000);
 await result;
});
it('preserves a transport error when neither endpoint denies access',async()=>{
 const failure=new TypeError('Offline');
 vi.stubGlobal('fetch',vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(Response.json({})));
 await expect(loadHousehold()).rejects.toBe(failure);
});
it('returns the profile and care responses in request order',async()=>{
 const first=Response.json({}),second=Response.json([]);
 const fetch=vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
 vi.stubGlobal('fetch',fetch);
 const responses=await loadHousehold();
 expect(fetch.mock.calls.map(([path])=>path)).toEqual([profile,care]);
 expect(responses[0]).toBe(first);
 expect(responses[1]).toBe(second);
});
