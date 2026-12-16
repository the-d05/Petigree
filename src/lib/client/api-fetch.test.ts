import {afterEach,expect,it,vi} from 'vitest';
import {apiFetch,responseWaitMs,transferWaitMs} from './api-fetch';
import {loadHousehold} from './household-load';
import {SessionExpired} from './outbox';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});

it('bounds stalled writes without retrying them or losing caller cancellation',async()=>{
 vi.useFakeTimers();
 const send=vi.fn((_url:string,{signal}:{signal:AbortSignal})=>new Promise<Response>((_,reject)=>{
  signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 vi.stubGlobal('fetch',send);
 const timed=expect(apiFetch('/api/ledger',{method:'POST'})).rejects.toMatchObject({name:'AbortError'});
 await vi.advanceTimersByTimeAsync(responseWaitMs);
 await timed;
 expect(send).toHaveBeenCalledOnce();
 const controller=new AbortController();
 const cancelled=expect(apiFetch('/api/ledger',{signal:controller.signal})).rejects.toMatchObject({name:'AbortError'});
 controller.abort();
 await cancelled;
});

it('retains the ledger transfer deadline after headers arrive',async()=>{
 vi.useFakeTimers();
 const deadline=new AbortController();
 const timeout=vi.spyOn(AbortSignal,'timeout').mockReturnValue(deadline.signal);
 vi.stubGlobal('fetch',vi.fn(async(_url:string,{signal}:{signal:AbortSignal})=>{
  const body=new ReadableStream({start(controller){
   signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true});
  }});
  return new Response(body);
 }));
 const response=await apiFetch('/api/ledger');
 expect(timeout).toHaveBeenCalledWith(transferWaitMs);
 await vi.advanceTimersByTimeAsync(responseWaitMs);
 const read=expect(response.json()).rejects.toMatchObject({name:'TimeoutError'});
 deadline.abort(new DOMException('Transfer stalled','TimeoutError'));
 await read;
});

it.each([{status:403},{status:0,type:'opaqueredirect'}])('prioritizes a gateway denial over transport failure: %o',async denied=>{
 const send=vi.fn().mockRejectedValueOnce(Error('Offline')).mockResolvedValueOnce(denied);
 vi.stubGlobal('fetch',send);
 await expect(loadHousehold()).rejects.toBeInstanceOf(SessionExpired);
 expect(send.mock.calls[1][1].redirect).toBe('manual');
});
