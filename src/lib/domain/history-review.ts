// A history response describes one ledger, profile and set of confirmations.
// The final value changes even if a second client marks and clears the same day.
export const historyHeader='x-petigree-history';
export function historyStamp(revision:number,profileRevision:number,version:string){
 return [revision,profileRevision,version].join(':');
}
export function matchesHistory(stamp:string|null,revision:number,profileRevision:number){
 if(!stamp)return false;
 const prefix=historyStamp(revision,profileRevision,'');
 return stamp.startsWith(prefix)&&/^(initial|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.test(stamp.slice(prefix.length));
}
