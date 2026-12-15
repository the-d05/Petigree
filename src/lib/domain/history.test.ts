import {describe,it,expect} from 'vitest';
import {dailyHistory,historyTrends} from './history';
import type {Serving} from './nutrition';
const entry:Serving={id:'a',food:{id:'test',category:'pate',kcalPerServing:40,adequacy:'complete',verified:true},meal:'dinner',servedAt:'2026-01-02T02:00:00Z',offered:1,consumed:1,discarded:0,confidence:'observed'};
describe('calendar history',()=>{
 it('attributes UTC timestamps to the configured local day',()=>{const h=dailyHistory([entry],['2026-01-01'],'America/New_York','2026-01-02',1);expect(h[0]).toMatchObject({day:'2026-01-01',completeLog:true,reliable:true,kcal:40});});
 it('never treats a missing day as complete',()=>expect(dailyHistory([],['2026-01-01'],'America/New_York','2026-01-02',1)[0].completeLog).toBe(false));
 it('requires explicit completeness even for observed meals',()=>expect(dailyHistory([entry],[],'America/New_York','2026-01-02',1)[0].completeLog).toBe(false));
 it('withholds trends when history is incomplete',()=>expect(historyTrends([entry],[],'America/New_York','2026-01-02').every(x=>x.trend===null)).toBe(true));
});

import {previousDays} from './calendar';
it('includes leap day and excludes today from annual coverage',()=>{
 const today='2025-02-28',days=previousDays(today,365);
 expect(days[0]).toBe('2024-02-29');
 const records=days.map(day=>({...entry,servedAt:day+'T12:00:00Z'}));
 const annual=historyTrends([...records,{...entry,servedAt:today+'T12:00:00Z',confidence:'assumed'}],days,'UTC',today);
 expect(annual.at(-1)).toMatchObject({days:365,usable:365,missing:0,estimated:0,trend:{averageKcal:40}});
 records[1].confidence='assumed';
 const partial=historyTrends(records.slice(1),days.slice(3),'UTC',today);
 expect(partial.at(-1)).toMatchObject({days:365,usable:362,missing:1,estimated:1,trend:null});
 expect(partial.find(t=>t.days===90)?.trend?.averageKcal).toBe(40);
});
