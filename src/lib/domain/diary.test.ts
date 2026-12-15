import {it,expect} from 'vitest';
import {diary} from './diary';
import {emptyLedger,execute,reverseEvent} from './feeding';
it('orders care and feeding by local date and retains reversed quantities',()=>{
 const at='2026-01-02T02:00:00Z';
 const served=execute(emptyLedger(),{type:'serve',id:'s',petId:'default',meal:'breakfast',offered:1,
 food:{id:'v',category:'pate',adequacy:'unknown',verified:false,kcalPerServing:null}},'e',at,0);
 const ledger=reverseEvent(served,'e','undo',at,1);
 const entries=diary(ledger,[{kind:'weight',title:'Check',at:'2026-01-02T01:00:00Z'}],'America/New_York','2026-01-01');
 expect(entries.map(e=>e.revision)).toEqual([0,1,2]);
 expect(entries[2].title).toContain('reversal of #1');
 expect(entries[2].details[0]).toContain('consumed unknown → absent');
 expect(diary(ledger,[],'UTC','2026-01-01')).toEqual([]);
});
