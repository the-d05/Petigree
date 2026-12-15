import {describe,it,expect} from 'vitest';
import {angularDelta,adjustRing,snapRing} from './radial';
describe('radial selector',()=>{
 it('continues clockwise across twelve o clock',()=>expect(angularDelta(2*Math.PI-.1,.1)).toBeCloseTo(.2));
 it('does not wrap full portion to zero',()=>expect(adjustRing(8,2*Math.PI-.1,.1)).toBe(8));
 it('does not wrap zero to full',()=>expect(adjustRing(0,.1,2*Math.PI-.1)).toBe(0));
 it('snaps to eighths',()=>expect(snapRing(5.6)).toBe(6));
});
