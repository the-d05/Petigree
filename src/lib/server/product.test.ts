import {it,expect} from 'vitest';
import {estimateUnit} from '../domain/calibration';
import {product} from './product';
const base={id:'demo',name:'Demo',category:'chase',kcalPerServing:null,adequacy:'unknown',verified:false,source:'',servingUnit:'piece'};
const measured={...base,sampleGrams:25,sampleCount:10,kcalPerKg:4000,servingGrams:2.5,kcalPerServing:10};
it('keeps legacy profiles and missing energy intact',()=>{
 expect(product.parse(base)).toEqual(base);
 expect(estimateUnit({sampleGrams:25,sampleCount:10})).toEqual({grams:2.5,energy:null});
});
it('checks label measurements and whole unit constraints',()=>{
 expect(product.parse(measured)).toEqual(measured);
 expect(estimateUnit(measured)).toEqual({grams:2.5,energy:10});
 for(const changes of [{sampleGrams:0},{sampleCount:-1},{sampleCount:1.5},{sampleCount:undefined},{servingGrams:3},{dailyLimit:0.1},{kcalPerServing:11},{kcalPerKg:Infinity},{nutrients:'Fat 1%'},{verifiedOn:'2026-02-30'}])
  expect(product.safeParse({...measured,...changes}).success).toBe(false);
});
