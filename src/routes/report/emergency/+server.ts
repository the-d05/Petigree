import {getProfile} from '#lib/server/profile';
import {careRecords} from '#lib/server/care';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const GET=()=>{
 const profile=getProfile(),records=[...careRecords()].sort((a,b)=>b.at.localeCompare(a.at));
 const date=(v:string)=>new Date(v).toLocaleString('en-US',{timeZone:profile.zone});
 const groups=[['Latest recorded weight',records.filter(r=>r.kind==='weight').slice(0,1)],['Medication administration history',records.filter(r=>r.kind==='medication')],['Vaccination history',records.filter(r=>r.kind==='vaccination')],['Veterinary visits and recorded instructions',records.filter(r=>r.kind==='vet')]] as const;
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Petigree emergency summary</title><style>body{font:16px system-ui;max-width:780px;margin:2rem auto;padding:1rem}li{white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:1rem}@media print{a{display:none}}</style><h1>'+esc(profile.name)+' · Emergency summary</h1><p>Generated '+esc(date(new Date().toISOString()))+'. Household history only. Not a current medication list, diagnosis or dosing instruction. Confirm with the treating veterinarian; missing entries do not establish absence.</p><a href="/">Return to Petigree</a>'+groups.map(([title,entries])=>'<h2>'+esc(title)+'</h2>'+(entries.length?'<ul>'+entries.map(r=>'<li>'+esc(date(r.at)+' · '+r.title+(r.weightKg!==undefined?' · '+r.weightKg+' kg':'')+'\n'+r.notes)+'</li>').join('')+'</ul>':'<p>Not recorded</p>')).join('')+'</html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
};
