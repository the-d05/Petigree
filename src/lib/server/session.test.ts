import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {Store} from './store';
import {createSession,revokeSession,validSession,sessionMaxAge} from './session';

let db:Store;
vi.mock('./db',()=>({database:()=>db}));
beforeEach(()=>{db=new Store(':memory:');});
afterEach(()=>{vi.useRealTimers();db.close();});
it('rotates only the calling session and preserves independent device sign-ins',()=>{
 const secret=crypto.randomUUID();
 const first=createSession(secret),second=createSession(secret);
 const replacement=createSession(secret,first);
 expect(validSession(first,secret)).toBe(false);
 expect(validSession(second,secret)).toBe(true);
 expect(validSession(replacement,secret)).toBe(true);
 revokeSession(replacement);
 expect(validSession(replacement,secret)).toBe(false);
 expect(validSession(second,secret)).toBe(true);
 expect(JSON.stringify(db.setting('sessions',[]))).not.toContain(second);
});
it('rejects a damaged binding and expires at the session deadline',()=>{
 vi.useFakeTimers();
 const secret=crypto.randomUUID(),token=createSession(secret);
 const time=Date.now();
 vi.setSystemTime(time+sessionMaxAge*1000-1);
 expect(validSession(token,secret)).toBe(true);
 vi.setSystemTime(time+sessionMaxAge*1000);
 expect(validSession(token,secret)).toBe(false);
 const replacement=createSession(secret);
 db.setSetting('sessions',db.setting<{binding:string}[]>('sessions',[]).map(row=>({...row,binding:'bad'})));
 expect(validSession(replacement,secret)).toBe(false);
});

import {sessionRemainingMs} from './session';
it('exposes only the time left on the current authenticated session, including late opt-in',()=>{
 vi.useFakeTimers();
 const secret=crypto.randomUUID(),token=createSession(secret);
 expect(sessionRemainingMs(token,secret)).toBe(sessionMaxAge*1000);
 vi.advanceTimersByTime(sessionMaxAge*1000-1000);
 expect(sessionRemainingMs(token,secret)).toBe(1000);
 expect(sessionRemainingMs(token,crypto.randomUUID())).toBe(0);
 expect(sessionRemainingMs(undefined,secret)).toBe(0);
 revokeSession(token);
 expect(sessionRemainingMs(token,secret)).toBe(0);
});
