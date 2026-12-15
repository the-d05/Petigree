export function localMinute(instant:string,zone:string){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(instant));
 const get=(type:string)=>parts.find(p=>p.type===type)!.value;
 return get('year')+'-'+get('month')+'-'+get('day')+'T'+get('hour')+':'+get('minute');
}

// Calendar intervals preserve the instructed wall time, even across DST.
export function nextReminder(due:string,days:number,zone:string){
 const date=new Date(localMinute(due,zone)+'Z');
 date.setUTCDate(date.getUTCDate()+days);
 return date.toISOString().slice(0,16);
}

export function dueInstant(input:string,zone:string){
 const naive=Date.parse(input+'Z');
 const matches=new Set<string>();
 // Sample both sides of a possible offset transition and round trip candidates.
 for(const h of [-36,0,36]){
  const probe=naive+h*3600000;
  const offset=Date.parse(localMinute(new Date(probe).toISOString(),zone)+'Z')-probe;
  const candidate=new Date(naive-offset).toISOString();
  if(localMinute(candidate,zone)===input)matches.add(candidate);
 }
 if(matches.size!==1)throw Error('This reminder time is skipped or repeated in '+zone+'. Choose an unambiguous local time.');
 return [...matches][0];
}
