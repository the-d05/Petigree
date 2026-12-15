import { describe,it,expect } from 'vitest';
import { localDay,previousDays } from './calendar';
describe('local calendar',()=>{
 it('assigns UTC midnight to correct local date',()=>expect(localDay('2026-01-02T01:00:00Z','America/New_York')).toBe('2026-01-01'));
 it('handles daylight savings boundary',()=>expect(localDay('2026-03-09T04:01:00Z','America/New_York')).toBe('2026-03-09'));
 it('returns consecutive completed days',()=>expect(previousDays('2026-03-01',2)).toEqual(['2026-02-27','2026-02-28']));
 it('rejects invalid dates',()=>expect(()=>previousDays('2026-02-30',3)).toThrow());
});
