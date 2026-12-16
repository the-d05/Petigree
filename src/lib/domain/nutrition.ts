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
  unresolved?: number;
  confidence?: 'unknown' | 'observed' | 'assumed';
  finalizedAt?: string | null;
}
export function summarize(servings: readonly Serving[]) {
  let observed = 0, assumed = 0, supplemental = 0, unknownAdequacy = 0;
  let outstanding = 0, unresolvedKcal = 0, unverifiedKcal = 0, unknownEnergyCount = 0;
  let reliable = true;
  for (const s of servings) {
    const c = s.food.kcalPerServing;
    if (c === null || !Number.isFinite(c) || c < 0) {
      unknownEnergyCount++; reliable = false; continue;
    }
    const consumed = (s.consumed ?? 0) * c;
    const unresolved = s.unresolved ?? 0;
    const remaining = Math.max(0, s.offered - (s.consumed ?? 0) - s.discarded - unresolved);
    if (s.finalizedAt) unresolvedKcal += remaining*c;
    else outstanding += remaining*c;
    unresolvedKcal += unresolved*c;
    if (s.confidence === 'assumed') { assumed += consumed; reliable = false; }
    else if (s.confidence === 'observed') observed += consumed;
    else { assumed += consumed; reliable = false; }
    if (!s.food.verified) { unverifiedKcal += consumed; reliable = false; }
    if (s.consumed === null || unresolved > 0 || remaining > 0) reliable = false;
    if (s.food.adequacy === 'supplemental') supplemental += consumed;
    if (s.food.adequacy === 'unknown') { unknownAdequacy += consumed; reliable = false; }
  }
  const kcal = observed + assumed;
  return { kcal, observed, assumed, supplemental, unknownAdequacy, outstanding,
    unresolvedKcal, unverifiedKcal, unknownEnergyCount, reliable,
    projectedKcal: kcal + outstanding,
    supplementalFraction: unknownEnergyCount===0 && unknownAdequacy===0 && kcal>0 ? supplemental/kcal : null };
}
export interface DailyTotal { day: string; completeLog: boolean; reliable: boolean; kcal: number; supplemental: number }
export function rollingTrend(days: readonly DailyTotal[], expectedDays: number) {
  const usable = days.length === expectedDays && new Set(days.map(d => d.day)).size === expectedDays &&
    days.every(d => d.completeLog && d.reliable && Number.isFinite(d.kcal) && d.kcal > 0 && Number.isFinite(d.supplemental) && d.supplemental >= 0 && d.supplemental <= d.kcal);
  if (!usable || expectedDays <= 0) return null;
  const kcal = days.reduce((sum,d) => sum+d.kcal,0);
  const supplemental=days.reduce((sum,d)=>sum+d.supplemental,0);
  if(!Number.isFinite(kcal)||!Number.isFinite(supplemental))return null;
  return { averageKcal: kcal/expectedDays, supplementalFraction:supplemental/kcal };
}
export const allowedCategories: Record<Meal, readonly Category[]> = {
  breakfast: ['pate','dry','lickable'], lunch: ['pate','chase','lickable'],
  dinner: ['pate','chase','lickable'], fourth: ['pate','dry','lickable'],
  bonus: ['dry','chase','lickable']
};
