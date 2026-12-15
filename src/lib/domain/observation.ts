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

// Only compare active, explicitly recorded values. These cues never change plans.
export function reviewPrompts(care:readonly {at:string;kind:string;weightKg?:number;observation?:Observation}[]){
 const ordered=[...care].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const weights=ordered.flatMap(r=>r.kind==='weight'&&r.weightKg!==undefined?[r.weightKg]:[]).slice(-3);
 const appetite=ordered.flatMap(r=>r.kind==='observation'&&r.observation?.appetite?[r.observation.appetite]:[]).slice(-3);
 const prompts:string[]=[];
 if(weights.length>=2&&weights.at(-1)!==weights.at(-2))
  prompts.push('Review recent weights (kg): '+weights.join(' → '));
 if(appetite.length>=2&&(appetite.at(-1)!=='usual'||appetite.at(-2)!=='usual'))
  prompts.push('Review recent appetite: '+appetite.join(' → '));
 return prompts;
}
