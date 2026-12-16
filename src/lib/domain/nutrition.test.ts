import {describe,it,expect} from 'vitest';
import {summarize,rollingTrend} from './nutrition';
import type {Serving} from './nutrition';
const base:Serving={id:'s',food:{id:'v',category:'dry',kcalPerServing:40,adequacy:'complete',verified:true},meal:'breakfast',servedAt:'2026-01-01T12:00:00Z',offered:1,consumed:null,discarded:0,confidence:'unknown'};
describe('nutrition uncertainty',()=>{
 it('counts available food without claiming ingestion',()=>{const n=summarize([base]);expect(n.kcal).toBe(0);expect(n.outstanding).toBe(40);expect(n.reliable).toBe(false);});
 it('separates assumed intake',()=>{const n=summarize([{...base,consumed:1,confidence:'assumed',finalizedAt:base.servedAt}]);expect(n.assumed).toBe(40);expect(n.observed).toBe(0);expect(n.reliable).toBe(false);});
 it('does not count unresolved leftovers as available',()=>{const n=summarize([{...base,consumed:.75,confidence:'observed',unresolved:.25,finalizedAt:base.servedAt}]);expect(n.observed).toBe(30);expect(n.unresolvedKcal).toBe(10);expect(n.outstanding).toBe(0);});
 it('does not invent calories',()=>{const n=summarize([{...base,food:{...base.food,kcalPerServing:null}}]);expect(n.unknownEnergyCount).toBe(1);expect(n.supplementalFraction).toBeNull();});
 it('weights supplemental calories by energy',()=>{expect(rollingTrend([{day:'2026-01-01',completeLog:true,reliable:true,kcal:100,supplemental:20},{day:'2026-01-02',completeLog:true,reliable:true,kcal:200,supplemental:10}],2)?.supplementalFraction).toBe(.1);});
 it('excludes incomplete history',()=>{expect(rollingTrend([{day:'2026-01-01',completeLog:false,reliable:true,kcal:100,supplemental:20}],1)).toBeNull();});
});
it('withholds weighted trends when finite daily energies overflow their sum',()=>{
 const days=['2026-01-01','2026-01-02'].map(day=>({day,kcal:Number.MAX_VALUE,supplemental:1,reliable:true,completeLog:true}));
 expect(rollingTrend(days,2)).toBeNull();
});
