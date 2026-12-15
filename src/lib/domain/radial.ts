/** Angle increment in radians, normalized to the shortest direction. */
export function angularDelta(previous:number,next:number){return Math.atan2(Math.sin(next-previous),Math.cos(next-previous));}
export function adjustRing(position:number,previous:number,next:number,max=8){
 return Math.max(0,Math.min(max,position+angularDelta(previous,next)*max/(2*Math.PI)));
}
export function snapRing(position:number,max=8){return Math.max(0,Math.min(max,Math.round(position)));}
