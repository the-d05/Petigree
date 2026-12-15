export const options={
 appetite:['lower','usual','higher'],
 preference:['avoided','accepted','preferred'],
 participation:['none','partial','full'],
 enrichment:['declined','participated']
} as const;
export const keys=Object.keys(options) as (keyof typeof options)[];
export type Observation=Partial<Record<keyof typeof options,string>> & {foodWaterMl?:number};
export function observationLines(value?:Observation){
 if(!value)return [];
 const lines=keys.flatMap(k=>value[k]?[k+': '+value[k]]:[]);
 if(value.foodWaterMl!==undefined)lines.push('Estimated food moisture: '+value.foodWaterMl+' mL (excludes drinking water)');
 return lines;
}
