import {afterEach,expect,it,vi} from 'vitest';
import {emptyLedger} from '../domain/feeding';
import {replaceReviewed,SessionExpired} from './outbox';
import {commitReview} from './review-session';

vi.mock('./outbox',async importActual=>({
 ...await importActual<typeof import('./outbox')>(),replaceReviewed:vi.fn()
}));
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks();});

const current={base:emptyLedger(),entries:[
 {eventId:'keep',at:'2026-12-16T12:00:00Z',expected:0,reverse:'original'},
 {eventId:'discard',at:'2026-12-16T12:00:01Z',expected:1,reverse:'missing'}
]};

it('stops before reading the ledger if access ends while waiting for another tab',async()=>{
 let active=true;
 const fetch=vi.fn();
 vi.stubGlobal('fetch',fetch);
 vi.stubGlobal('navigator',{locks:{request:(_key:string,work:()=>Promise<unknown>)=>{
  active=false;
  return work();
 }}});
 expect(await commitReview(current,['discard'],()=>active)).toBeUndefined();
 expect(fetch).not.toHaveBeenCalled();
 expect(replaceReviewed).not.toHaveBeenCalled();
});

it.each(['headers','body'])('keeps every entry if the session ends during response %s',async stage=>{
 let active=true;
 vi.stubGlobal('navigator',{});
 const response=Response.json(current.base);
 const json=vi.spyOn(response,'json').mockImplementation(async()=>{active=false;return current.base;});
 vi.stubGlobal('fetch',async()=>{if(stage==='headers')active=false;return response;});
 expect(await commitReview(current,['discard'],()=>active)).toBeUndefined();
 expect(json).toHaveBeenCalledTimes(stage==='headers'?0:1);
 expect(replaceReviewed).not.toHaveBeenCalled();
});

it('propagates confirmed denials and refuses a newer server revision before discarding',async()=>{
 vi.stubGlobal('navigator',{});
 vi.stubGlobal('fetch',vi.fn()
  .mockResolvedValueOnce(new Response(null,{status:401}))
  .mockResolvedValueOnce(Response.json({...current.base,revision:1})));
 await expect(commitReview(current,['discard'],()=>true)).rejects.toBeInstanceOf(SessionExpired);
 await expect(commitReview(current,['discard'],()=>true)).rejects.toThrow('Server history changed');
 expect(replaceReviewed).not.toHaveBeenCalled();
});

it('passes a live session guard through to the queue transaction',async()=>{
 vi.stubGlobal('navigator',{});
 vi.stubGlobal('fetch',async()=>Response.json(current.base));
 let active=true;
 const allowed=()=>active;
 expect(await commitReview(current,['discard'],allowed)).toEqual(current.base);
 expect(replaceReviewed).toHaveBeenCalledWith(current.entries,current.base,['discard'],allowed);
 active=false;
 expect(vi.mocked(replaceReviewed).mock.calls[0][3]()).toBe(false);
});
