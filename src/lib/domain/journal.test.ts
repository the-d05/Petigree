import {expect,it} from 'vitest';
import type {FoodRecord} from './feeding';
import {careWindow,historyPage,servingHistory} from './journal';

const zone='America/New_York';
const observation={kind:'observation',at:'2024-03-10T04:30:00Z',observation:{appetite:'usual',foodWaterMl:0}};
it('counts distinct household dates and separates missing estimates from explicit zero',()=>{
 const day='2024-03-15';
 const summary=careWindow([observation,{...observation,at:'2024-03-10T04:45:00Z'},
  {...observation,at:'2024-03-09T04:59:59Z',observation:{foodWaterMl:12}},
  {...observation,at:'2024-03-16T04:00:00Z',observation:{foodWaterMl:14}}],zone,day,7);
 expect(summary).toMatchObject({start:'2024-03-09',moistureDays:1,moistureMl:0,weightDays:0});
 expect(summary.categories[0]).toEqual({key:'appetite',days:1,counts:[{value:'usual',count:2}]});
 expect(careWindow([observation],zone,'2024-03-16',7).moistureMl).toBeNull();
});
it('uses ordered weight endpoints and preserves the actual number of measured days',()=>{
 const a={kind:'weight',weightKg:4,at:'2024-02-29T20:15:00Z'};
 const b={...a,weightKg:4.1,at:'2025-02-27T14:30:00Z'};
 const summary=careWindow([b,a],zone,'2025-02-27',365);
 expect(summary).toMatchObject({start:'2024-02-29',weightDays:2,first:{weightKg:4},latest:{weightKg:4.1}});
 expect(careWindow([b,a],zone,'2025-02-27',90).weightDays).toBe(1);
});
it('pages stable serving IDs by instant and applies the household date before pagination',()=>{
 const base:FoodRecord={id:'old',petId:'default',food:{id:'test',category:'pate',kcalPerServing:null,adequacy:'unknown',verified:false},
  meal:'breakfast',servedAt:'2024-03-10T04:45:00Z',offered:1,consumed:null,confidence:'unknown',discarded:0,unresolved:0,finalizedAt:null,observedAt:null};
 const rows=[base,...Array.from({length:50},(_,i)=>({...base,id:String(i),servedAt:'2024-03-10T01:00:00-05:00'}))];
 const ordered=servingHistory(rows,zone,'');
 expect(rows[0]).toBe(base);
 expect(historyPage(ordered,0).items).toHaveLength(25);
 expect(historyPage(ordered,99).items).toEqual([base]);
 expect(new Set([0,1,2].flatMap(n=>historyPage(ordered,n).items.map(r=>r.id))).size).toBe(51);
 expect(servingHistory(rows,zone,'2024-03-09')).toEqual([base]);
 expect(historyPage([],2)).toMatchObject({index:0,last:0,items:[]});
});

it('matches the previous history comparator for long mixed-offset histories without mutating input',()=>{
 const rows=Array.from({length:36530},(_,i)=>({
  id:String(i).padStart(6,'0'),
  servedAt:new Date(Date.UTC(2015,0,1)+((i*7919)%36530)*21600000).toISOString()
 } as FoodRecord));
 rows.push({...rows[0],id:'tie-z',servedAt:'2014-12-31T19:00:00-05:00'},
  {...rows[0],id:'tie-a'});
 const original=[...rows];
 const reference=[...rows].sort((a,b)=>Date.parse(b.servedAt)-Date.parse(a.servedAt)||a.id.localeCompare(b.id));
 expect(servingHistory(rows,zone,'').map(r=>r.id)).toEqual(reference.map(r=>r.id));
 expect(rows).toEqual(original);
 expect(servingHistory(rows,zone,'2014-12-31').map(r=>r.id))
  .toEqual(reference.filter(r=>r.servedAt===rows[0].servedAt||r.id==='tie-z').map(r=>r.id));
});
