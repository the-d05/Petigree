export const labelFields = {
 manufacturer:'Manufacturer', recipe:'Recipe', region:'Region or formulation',
 lifeStage:'Life stage', nutrients:'Nutrient values with units', analysisBasis:'Analysis basis',
 instructions:'Label instructions', barcode:'Barcode', measuredOn:'Measurement date', verifiedOn:'Verification date'
} as const;

export type LabelDetails = Partial<Record<keyof typeof labelFields,string>> & {
 dailyLimit?:number;
 servingGrams?:number;
 sampleGrams?:number;
 sampleCount?:number;
 kcalPerKg?:number;
};

export function estimateUnit({sampleCount,sampleGrams,kcalPerKg}:LabelDetails){
 if(!sampleCount||!Number.isSafeInteger(sampleCount)||sampleCount<1||
    !sampleGrams||!Number.isFinite(sampleGrams)||sampleGrams<=0)return null;
 const grams=sampleGrams/sampleCount;
 if(!grams)return null;
 const energy=kcalPerKg===undefined?null:grams*kcalPerKg/1000;
 if(energy!==null&&(!Number.isFinite(energy)||energy<=0))return null;
 return {grams,energy};
}
