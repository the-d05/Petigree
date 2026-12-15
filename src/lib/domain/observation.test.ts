import {it,expect} from 'vitest';
import {reviewPrompts} from './observation';
it('compares recent explicit readings chronologically and ignores missing fields',()=>{
 const weight={kind:'weight',at:'2026-01-01T02:00:00Z',weightKg:4};
 const meal={kind:'observation',at:weight.at,observation:{appetite:'usual'}};
 const later='2026-01-03T00:00:00Z';
 expect(reviewPrompts([weight,meal,{at:later,kind:'observation'}])).toEqual([]);
 expect(reviewPrompts([weight,meal,{...weight,at:later},{...meal,at:later}])).toEqual([]);
 expect(reviewPrompts([{...weight,at:later,weightKg:4.1},{...meal,at:later,observation:{appetite:'lower'}},meal,weight]))
  .toEqual(['Review recent weights (kg): 4 → 4.1','Review recent appetite: usual → lower']);
});
