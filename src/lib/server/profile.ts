import {product} from './product';
import {z} from 'zod';
import {defaultWindows,validWindows} from '#lib/domain/meal-windows';
import {database} from './db';
const window=z.object({start:z.string(),end:z.string()}).strict();
const windows=z.object({breakfast:window,lunch:window,dinner:window,fourth:window}).strict().refine(validWindows,'Meal windows must be ordered and non-overlapping').default(defaultWindows);
const categories=['pate','dry','chase','lickable'] as const;
export const profileSchema=z.object({
 preference:z.object({kcal:z.number().finite().positive().optional(),moistureChoice:z.enum(['pate','lickable']).optional()}).strict().optional(),
 revision:z.number().int().nonnegative().default(0),name:z.string().min(1).max(100),zone:z.string().min(1).max(100).refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true}catch{return false}},'Invalid timezone'),target:z.object({min:z.number().finite().positive(),max:z.number().finite().positive(),source:z.string().trim().max(1000).default('')}).refine(v=>v.max>=v.min,'Invalid reference range').nullable().default(null),mealWindows:windows,treatLimit:z.number().int().min(2).max(50).default(30),foods:z.object({pate:product,dry:product,chase:product,lickable:product}).strict()}).strict().superRefine((p,ctx)=>{
 const kcal=p.preference?.kcal;
 if(kcal!==undefined&&(!p.target||kcal<p.target.min||kcal>p.target.max))ctx.addIssue({code:'custom',path:['preference','kcal'],message:'Choose kcal within the reference range'});
 for(const c of categories)if(p.foods[c].category!==c)ctx.addIssue({code:z.ZodIssueCode.custom,path:['foods',c],message:'Category mismatch'});});
export type Profile=z.infer<typeof profileSchema>;
export const initialProfile:Profile={revision:0,name:'My pet',zone:'America/New_York',target:null,mealWindows:defaultWindows,treatLimit:30,foods:Object.fromEntries(categories.map(category=>[category,{id:category+'-unconfigured',name:category,category,kcalPerServing:null,adequacy:'unknown',verified:false,source:'',servingUnit:category==='chase'?'piece':category==='dry'?'1/8 cup':'serving'}])) as Profile['foods']};
export function getProfile():Profile{return profileSchema.parse(database().setting('profile',initialProfile));}
export class ProfileConflict extends Error {}
export function saveProfile(input:unknown):Profile{
 const next=profileSchema.parse(input);
 const db=database();
 return db.transaction(()=>{
  const old=getProfile();
  if(next.revision!==old.revision)throw new ProfileConflict();
  next.revision++;
  if(next.target&&!next.target.source)throw Error('Nutritional reference requires provenance');
  for(const c of categories){
   const a=old.foods[c],b=next.foods[c];
   const {id:oldId,...oldValues}=a,{id:newId,...newValues}=b;
   b.id=JSON.stringify(oldValues)===JSON.stringify(newValues)?oldId:crypto.randomUUID();
  }
  const catalog=productHistory();
  for(const p of [...Object.values(old.foods),...Object.values(next.foods)])if(!catalog.some(v=>v.product.id===p.id))catalog.push({product:p,recordedAt:new Date().toISOString()});
  db.setSetting('product-history',catalog);
  db.setSetting('profile',next);
  return next;
 });
}

export function productHistory(){return database().setting<{product:Profile['foods'][typeof categories[number]];recordedAt:string}[]>('product-history',[]);}
