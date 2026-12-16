import {afterEach,expect,it,vi} from 'vitest';
import {checkFiles} from './offline-files';

vi.mock('$app/env',()=>({version:'synthetic-build'}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('does not report offline files when worker access is absent or denied',async()=>{
 vi.stubGlobal('navigator',{});
 expect(await checkFiles()).toBe('unavailable');
 vi.stubGlobal('navigator',{get serviceWorker(){throw Error('blocked');}});
 expect(await checkFiles()).toBe('unavailable');
});

it('requests an inspection by default and limits repair to the current build',async()=>{
 const postMessage=vi.fn((_:unknown,[port]:MessagePort[])=>port.postMessage('present'));
 vi.stubGlobal('navigator',{serviceWorker:{controller:{postMessage}}});
 expect(await checkFiles()).toBe('present');
 expect(await checkFiles(true)).toBe('present');
 expect(postMessage.mock.calls.map(([message])=>message)).toEqual([false,true].map(repair=>({
  type:'petigree-offline-files',version:'synthetic-build',repair
 })));
});

it('ignores responses from replaced workers and rejects unknown status',async()=>{
 const workers={controller:{postMessage(_:unknown,[port]:MessagePort[]){port.postMessage('present');}}};
 vi.stubGlobal('navigator',{serviceWorker:workers});
 const previous=checkFiles();
 workers.controller={postMessage(_, [port]){port.postMessage('unexpected');}};
 expect(await previous).toBe('outdated');
 expect(await checkFiles()).toBe('failed');
});

it('times out without retrying or repairing when an older worker ignores the check',async()=>{
 vi.useFakeTimers();
 const postMessage=vi.fn();
 vi.stubGlobal('navigator',{serviceWorker:{controller:{postMessage}}});
 const result=checkFiles();
 await vi.advanceTimersByTimeAsync(4000);
 expect(await result).toBe('failed');
 expect(postMessage).toHaveBeenCalledOnce();
});
