import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {lifetimeHeader,localDeadline,sessionMaxAge,validTrust} from '../domain/session-policy';
import {sessionWindow} from './session-window';

beforeEach(()=>{
 vi.useFakeTimers();
 vi.stubGlobal('navigator',{onLine:true});
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('rejects malformed and oversized budgets and charges time in transit to the session',()=>{
 const now=Date.now();
 for(const value of [null,'','0','-10','100.5',' 200','1e4',String(sessionMaxAge*1000+1)]){
  expect(localDeadline(value,now)).toBe(0);
 }
 expect(validTrust(now+sessionMaxAge*1000+1,now)).toBe(false);
 expect(validTrust(now,now)).toBe(false);
 const lock=vi.fn(),access=sessionWindow(lock,vi.fn());
 expect(access.observe(new Response(null,{headers:{[lifetimeHeader]:'5000'}}),now-3000)).toBe(true);
 expect(access.expires).toBe(now+2000);
 expect(access.limit(now+10000)).toBe(true);
 vi.advanceTimersByTime(1999);
 expect(lock).not.toHaveBeenCalled();
 vi.advanceTimersByTime(1);
 expect(lock).toHaveBeenCalledOnce();
 expect(access.limit(Date.now()+6000)).toBe(false);
});
it('locks on resume even when timeout callbacks have not run',()=>{
 const lock=vi.fn(),access=sessionWindow(lock,vi.fn());
 access.limit(Date.now()+1000);
 vi.setSystemTime(Date.now()+1001);
 expect(access.check()).toBe(false);
 expect(lock).toHaveBeenCalledOnce();
});
it('does not prolong access when the wall clock moves backwards',()=>{
 const lock=vi.fn(),access=sessionWindow(lock,vi.fn());
 access.limit(Date.now()+1000);
 vi.setSystemTime(Date.now()-10000);
 vi.advanceTimersByTime(1000);
 expect(lock).toHaveBeenCalledOnce();
});
it('probes only once on repeated resume events, keeps the deadline on failure and locks on revocation',async()=>{
 const lock=vi.fn(),deny=vi.fn(async()=>{});
 const access=sessionWindow(lock,deny);
 const expires=Date.now()+5000;
 access.limit(expires);
 const fetch=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(new Response(null,{status:401}));
 vi.stubGlobal('fetch',fetch);
 await Promise.all([access.verify(),access.verify()]);
 expect(fetch).toHaveBeenCalledOnce();
 expect(access.expires).toBe(expires);
 expect(deny).not.toHaveBeenCalled();
 await access.verify();
 expect(deny).toHaveBeenCalledOnce();
 expect(access.check()).toBe(false);
 expect(lock).not.toHaveBeenCalled();
});
