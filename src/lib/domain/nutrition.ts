export type Category = 'pate' | 'dry' | 'chase' | 'lickable';
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'fourth' | 'bonus';
export type Adequacy = 'complete' | 'supplemental' | 'unknown';
export interface FoodVersion {
  id: string;
  category: Category;
  kcalPerServing: number | null;
  adequacy: Adequacy;
  verified: boolean;
}
export interface Serving {
  id: string;
  food: FoodVersion;
  meal: Meal;
  servedAt: string;
  offered: number;
  consumed: number | null;
  discarded: number;
}
export function summarize(servings: readonly Serving[]) {
  let kcal = 0, supplemental = 0, unknownAdequacy = 0, outstanding = 0;
  let reliable = true;
  for (const s of servings) {
    const c = s.food.kcalPerServing;
    if (c === null || !Number.isFinite(c) || c < 0 || !s.food.verified || s.consumed === null) { reliable = false; continue; }
    kcal += s.consumed * c;
    outstanding += Math.max(0, s.offered - s.consumed - s.discarded) * c;
    if (s.food.adequacy === 'supplemental') supplemental += s.consumed * c;
    if (s.food.adequacy === 'unknown') { unknownAdequacy += s.consumed * c; reliable = false; }
  }
  return { kcal, supplemental, unknownAdequacy, outstanding, reliable,
    supplementalFraction: reliable && kcal > 0 ? supplemental / kcal : null };
}
export interface DailyTotal { day: string; completeLog: boolean; reliable: boolean; kcal: number; supplemental: number }
export function rollingTrend(days: readonly DailyTotal[], expectedDays: number) {
  const usable = days.length === expectedDays && new Set(days.map(d => d.day)).size === expectedDays &&
    days.every(d => d.completeLog && d.reliable && Number.isFinite(d.kcal) && d.kcal > 0 && Number.isFinite(d.supplemental) && d.supplemental >= 0 && d.supplemental <= d.kcal);
  if (!usable || expectedDays <= 0) return null;
  const kcal = days.reduce((sum,d) => sum+d.kcal,0);
  return { averageKcal: kcal/expectedDays, supplementalFraction: days.reduce((sum,d)=>sum+d.supplemental,0)/kcal };
}
export const allowedCategories: Record<Meal, readonly Category[]> = {
  breakfast: ['pate','dry','lickable'], lunch: ['pate','chase','lickable'],
  dinner: ['pate','chase','lickable'], fourth: ['pate','dry','lickable'],
  bonus: ['dry','chase','lickable']
};
