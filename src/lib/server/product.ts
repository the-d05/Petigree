import {z} from 'zod';
import {estimateUnit} from '../domain/calibration';
const categories=['pate','dry','chase','lickable'] as const;
const text=z.string().trim().max(1000).optional();
const date=z.union([z.iso.date(),z.literal('')]).optional();
const positive=z.number().finite().positive().optional();
export const product=z.object({
 manufacturer:text,recipe:text,region:text,lifeStage:text,nutrients:text,analysisBasis:text,
 instructions:text,barcode:text,verifiedOn:date,measuredOn:date,
 dailyLimit:z.number().int().nonnegative().optional(),
 servingGrams:positive,sampleGrams:positive,sampleCount:z.number().int().positive().optional(),kcalPerKg:positive,
 id:z.string().min(1).max(128),name:z.string().min(1).max(160),category:z.enum(categories),kcalPerServing:z.number().finite().nonnegative().nullable(),adequacy:z.enum(['complete','supplemental','unknown']),verified:z.boolean(),source:z.string().max(2048),servingUnit:z.string().min(1).max(80)}).strict().superRefine((p,ctx)=>{
 if(p.nutrients?.trim()&&!p.analysisBasis?.trim())ctx.addIssue({code:'custom',message:'Include the analysis basis'});
 if(p.sampleGrams!==undefined||p.sampleCount!==undefined){
  const estimate=estimateUnit(p);
  if(!estimate||estimate.grams!==p.servingGrams||(estimate.energy!==null&&estimate.energy!==p.kcalPerServing))
   ctx.addIssue({code:'custom',message:'Invalid or inconsistent measured calibration'});
 }
}).refine(p=>!p.verified||(p.kcalPerServing!==null&&p.adequacy!=='unknown'&&p.source.trim().length>0),'Verified products require energy, adequacy and provenance');
