import {observationLines} from '$lib/domain/observation';
import {getProfile} from '$lib/server/profile';
import {careRecords} from '$lib/server/care';
import {database} from '$lib/server/db';
import {dailyHistory,summarizePeriods,describePeriod} from '$lib/domain/history';
import {validMarks} from '$lib/server/completeness';
import {localDay} from '$lib/domain/calendar';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const GET=()=>{
 const profile=getProfile(),now=new Date().toISOString(),ledger=database().read();
 const date=(v:string)=>new Date(v).toLocaleString('en-US',{timeZone:profile.zone});
 const care=[...careRecords()].sort((a,b)=>b.at.localeCompare(a.at));
 const records=Object.values(ledger.records);
 const history=dailyHistory(records,validMarks(),profile.zone,localDay(now,profile.zone),365);
 const daily=history.slice(-30);
 const summaries=summarizePeriods(history).map(t=>'<li>'+esc(describePeriod(t))+'</li>').join('');
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Petigree care report</title><style>body{font:15px system-ui;max-width:900px;margin:2rem auto;padding:1rem;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}p{white-space:pre-wrap}@media print{a{display:none}body{margin:0}}</style><h1>'+esc(profile.name)+' — care report</h1><p>Generated '+esc(date(now))+' ('+esc(profile.zone)+'). Household records, not a veterinary diagnosis. Print using your browser.</p><a href="/">Return to Petigree</a><h2>Care history</h2><table><thead><tr><th>Date</th><th>Type and title</th><th>Recorded details</th><th>Next due</th></tr></thead><tbody>'+care.map(r=>'<tr><td>'+esc(date(r.at))+'</td><td>'+esc(r.kind+' / '+r.title)+'</td><td><p>'+esc([r.weightKg!==undefined?r.weightKg+' kg':'',r.bcs!==undefined?'BCS '+r.bcs+'/9':'',r.notes,...observationLines(r.observation)].filter(Boolean).join('\n'))+'</p></td><td>'+esc(r.dueAt?date(r.dueAt):'')+'</td></tr>').join('')+'</tbody></table><h2>Feeding summaries through yesterday</h2><ul>'+summaries+'</ul><h2>Prior 30-day recorded feeding</h2><p>Recorded energy only; incomplete days and unverified intake are not nutritional evidence.</p><table><thead><tr><th>Date</th><th>Recorded kcal</th><th>Supplemental kcal</th><th>Record quality</th></tr></thead><tbody>'+daily.map(d=>'<tr><td>'+esc(d.day)+'</td><td>'+esc(d.recorded?d.kcal:'Not logged')+'</td><td>'+esc(d.recorded?d.supplemental:'Not logged')+'</td><td>'+esc(!d.recorded?'No records':d.reliable&&d.completeLog?'Complete observed records':d.reliable?'Observed records; not marked complete':'Incomplete or uncertain')+'</td></tr>').join('')+'</tbody></table></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
};
