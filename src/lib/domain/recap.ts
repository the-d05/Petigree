import { localDay } from './calendar';
import { foodLabels, type FoodRecord } from './feeding';
import type { Meal } from './nutrition';

const meals: Record<Meal, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', fourth: 'Fourth Meal', bonus: 'Bonus'
};

function quantity(value: number, pieces = false) {
  const unit = pieces ? 'piece' : 'serving';
  return Number(value.toPrecision(12)) + ' ' + unit + (value === 1 ? '' : 's');
}

/** Records belong to the active pet. Historical versions may use different serving units. */
export function feedingRecap(records: readonly FoodRecord[], zone: string, day: string) {
  let latest: FoodRecord | undefined;
  let latestTime = -Infinity;
  const dry = new Map<string, number>();

  for (const record of records) {
    const time = Date.parse(record.servedAt);
    // Use serving history's deterministic tie-break, independent of replay order.
    if (time > latestTime || (time === latestTime && latest && record.id.localeCompare(latest.id) < 0)) {
      latest = record;
      latestTime = time;
    }
    if (record.food.category !== 'dry' || record.finalizedAt) continue;
    const accounted = (record.consumed ?? 0) + record.discarded + record.unresolved;
    const remaining = record.offered - accounted;
    if (remaining > 0) dry.set(record.food.id, (dry.get(record.food.id) ?? 0) + remaining);
  }

  if (!latest) return null;
  const date = localDay(latest.servedAt, zone);
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true
  }).format(latestTime);
  const pieces = latest.food.category === 'chase';
  const amount = (value: number) => quantity(value, pieces);
  const consumed = latest.consumed === null || latest.confidence === 'unknown'
    ? 'Intake unknown'
    : (latest.confidence === 'observed' ? 'Observed intake ' : 'Assumed intake ') + amount(latest.consumed);

  return {
    servedAt: latest.servedAt,
    meal: meals[latest.meal],
    when: date === day ? time : date + ' · ' + time,
    category: foodLabels[latest.food.category],
    offered: amount(latest.offered),
    consumed,
    discarded: latest.discarded ? amount(latest.discarded) : null,
    unresolved: latest.unresolved ? amount(latest.unresolved) : null,
    outstandingDry: Array.from(dry, ([version, value]) => ({ version, amount: quantity(value) }))
  };
}
