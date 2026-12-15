import {database} from '#lib/server/db';
const cell=(value:unknown)=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
export const GET=()=>{
 const rows=[['id','pet_id','food_version','category','meal','served_at','offered','consumed','confidence','discarded','unresolved','observed_at','finalized_at','kcal_per_unit']];
 for(const r of Object.values(database().read().records))rows.push([r.id,r.petId,r.food.id,r.food.category,r.meal,r.servedAt,String(r.offered),String(r.consumed??''),r.confidence,String(r.discarded),String(r.unresolved),r.observedAt??'',r.finalizedAt??'',String(r.food.kcalPerServing??'')]);
 return new Response(rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n',{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="petigree-feeding.csv"','Cache-Control':'no-store'}});
};
