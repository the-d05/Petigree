import {it,expect} from 'vitest';
import {matchesHistory,historyStamp} from './history-review';

it('accepts only confirmations bound to the active ledger and profile',()=>{
 for(const version of ['initial','2063d9d2-8a24-4c83-813d-bcd7d82b00bf']){
  const value=historyStamp(4,5,version);
  expect(matchesHistory(value,4,5)).toBe(true);
  expect(matchesHistory(value,4,50)).toBe(false);
  expect(matchesHistory(value,3,5)).toBe(false);
 }
 for(const value of [null,'4:5:','4:5:initial:stale','4:5:alternate','4:5:------------------------------------'])
  expect(matchesHistory(value,4,5)).toBe(false);
});

import {readHistorySequence} from './history-review';
it('accepts only canonical nonnegative safe journal counters',()=>{
 expect(readHistorySequence('0')).toBe(0);
 expect(readHistorySequence('42')).toBe(42);
 for(const raw of [null,'','01','1.5','1e3','9007199254740992','-1',' 1'])
  expect(readHistorySequence(raw)).toBeUndefined();
});
