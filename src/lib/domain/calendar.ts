// Keep only the last household zone. Reject unknown zones before caching.
let formatter:Intl.DateTimeFormat|undefined;
let lastZone:string|undefined;
/** Attribution by serving date is an estimate, not an ingestion timestamp. */
export function localDay(instant: string, zone: string): string {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid instant');
  if(!formatter||zone!==lastZone){
    formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
    lastZone=zone;
  }
  const parts=formatter.formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return [part('year'),part('month'),part('day')].join('-');
}
export function previousDays(day: string, count: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(count) || count < 0 || count > 366) throw new Error('Invalid calendar range');
  const date = new Date(day+'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==day) throw new Error('Invalid calendar day');
  return Array.from({length:count},(_,i)=>new Date(date.getTime()-(i+1)*86400000).toISOString().slice(0,10)).reverse();
}
