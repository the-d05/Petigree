import type {Meal} from './nutrition';
export const scheduledMeals=['breakfast','lunch','dinner','fourth'] as const;
export type ScheduledMeal=typeof scheduledMeals[number];
export type MealWindows=Record<ScheduledMeal,{start:string;end:string}>;
export const defaultWindows:MealWindows={breakfast:{start:'03:30',end:'06:00'},lunch:{start:'12:00',end:'13:00'},dinner:{start:'17:00',end:'18:00'},fourth:{start:'21:00',end:'23:00'}};
export const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
export function validWindows(w:MealWindows){return scheduledMeals.every((m,i)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(w[m].start)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(w[m].end)&&minutes(w[m].start)<minutes(w[m].end)&&(i===0||minutes(w[scheduledMeals[i-1]].end)<=minutes(w[m].start)));}
export function elapsedAt(minute:number,w:MealWindows):Meal[]{return scheduledMeals.filter(m=>minute>=minutes(w[m].end));}
