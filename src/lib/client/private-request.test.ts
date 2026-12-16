import {it,expect,vi,afterEach} from 'vitest';
import {privateRequest} from './private-request';
import {SessionExpired} from './outbox';
afterEach(()=>vi.unstubAllGlobals());
it('waits for local revocation on a denied write and preserves conflict responses and transport failures',async()=>{
 const conflict=new Response(null,{status:409});
 const denied=new Response(null,{status:401});
 const offline=new TypeError('Offline');
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(conflict).mockRejectedValueOnce(offline).mockResolvedValueOnce(denied));
 const expire=vi.fn(async()=>{});
 const write=()=>privateRequest(expire)('/api/care',{method:'POST'});
 expect(await write()).toBe(conflict);
 await expect(write()).rejects.toBe(offline);
 expect(expire).not.toHaveBeenCalled();
 await expect(write()).rejects.toBeInstanceOf(SessionExpired);
 expect(expire).toHaveBeenCalledOnce();
});
