import { expect, it } from 'vitest';
import type { FoodRecord } from './feeding';
import { feedingRecap } from './recap';

const zone = 'America/New_York';
const day = '2026-01-02';
const record: FoodRecord = {
  id: 'demo-1', petId: 'demo', meal: 'dinner', servedAt: '2026-01-02T00:25:00Z',
  food: { id: 'demo-tin', category: 'pate', verified: false, adequacy: 'unknown', kcalPerServing: null },
  offered: 1, consumed: null, confidence: 'unknown', discarded: 0, unresolved: 0,
  finalizedAt: null, observedAt: null
};

it('omits an empty recap rather than implying a feeding', () => {
  expect(feedingRecap([], zone, day)).toBeNull();
});

it('uses serving time, household day and the latest record even after an older correction', () => {
  const correction = { ...record, id: 'demo-2', servedAt: '2026-01-01T18:30:00-05:00', observedAt: '2026-01-02T12:00:00Z' };
  expect(feedingRecap([record, correction], zone, day)).toMatchObject({
    meal: 'Dinner', when: '2026-01-01 · 7:25 PM', category: 'Paté',
    offered: '1 serving', consumed: 'Intake unknown', discarded: null, unresolved: null
  });
  expect(feedingRecap([record], zone, '2026-01-01')?.when).toBe('7:25 PM');
});

it('keeps observed zero, assumed intake, discard and unresolved portions distinct', () => {
  const closed = { ...record, finalizedAt: '2026-01-02T11:00:00Z', discarded: .25 };
  expect(feedingRecap([{ ...closed, consumed: 0, confidence: 'observed', unresolved: .75 }], zone, day))
    .toMatchObject({ consumed: 'Observed intake 0 servings', discarded: '0.25 servings', unresolved: '0.75 servings' });
  expect(feedingRecap([{ ...closed, consumed: .75, confidence: 'assumed' }], zone, day)?.consumed)
    .toBe('Assumed intake 0.75 servings');
});

it('uses pieces for treats and resolves simultaneous offers consistently', () => {
  const treat: FoodRecord = { ...record, id: 'a', food: { ...record.food, category: 'chase', id: 'demo-pieces' },
    offered: 3, consumed: 1, discarded: 2, confidence: 'observed', finalizedAt: record.servedAt };
  const result = feedingRecap([record, treat], zone, day);
  expect(result).toMatchObject({ offered: '3 pieces', consumed: 'Observed intake 1 piece', discarded: '2 pieces' });
  expect(feedingRecap([treat, record], zone, day)).toEqual(result);
});

it('sums open dry balances across days only within the same version, even with unknown energy', () => {
  const dry: FoodRecord = { ...record, meal: 'bonus', food: { ...record.food, category: 'dry', id: 'old' } };
  const recap = feedingRecap([
    dry,
    { ...dry, id: 'b', servedAt: '2026-01-02T12:00:00Z', consumed: .5, confidence: 'observed', discarded: .125 },
    { ...dry, id: 'c', food: { ...dry.food, id: 'new' }, discarded: .25 },
    { ...dry, id: 'd', food: { ...dry.food, id: 'empty' }, consumed: 1, confidence: 'observed' },
    { ...dry, id: 'e', finalizedAt: dry.servedAt, unresolved: 1 }
  ], zone, day);
  expect(recap?.outstandingDry).toEqual([
    { version: 'old', amount: '1.375 servings' }, { version: 'new', amount: '0.75 servings' }
  ]);
});
