import { describe, expect, it } from 'vitest';
import {
  cloudFieldTime,
  daySigKey,
  isMissingColumnError,
  legacyLocalFieldWins,
  mergeMonthRows,
  mergePendingBackup,
  shouldUpsertDayRow
} from '../src/lib/calc';
import type { DayRow } from '../src/lib/types';

const row = (overrides: Partial<DayRow> & { date: string }): DayRow => ({
  wd: 'Tue',
  in: '',
  out: '',
  take: '',
  type: 'work',
  part: '',
  deductFrom: 'both',
  overseas: 0,
  u: 0,
  ...overrides
});

describe('Supabase sync & merge conflict helpers', () => {
  it('detects missing dead_u / salary_u column errors for legacy fallback', () => {
    expect(isMissingColumnError({ code: '42703' })).toBe(true);
    expect(isMissingColumnError({ code: 'PGRST204' })).toBe(true);
    expect(isMissingColumnError({ message: 'column dead_u does not exist' })).toBe(true);
    expect(isMissingColumnError({ code: '42501', message: 'permission denied' })).toBe(false);
  });

  it('resolves cloud field timestamps safely when one field lacks per-field stamp', () => {
    expect(cloudFieldTime(500, 900, 1000, 400)).toBe(500);
    expect(cloudFieldTime(0, 900, 1000, 400)).toBe(0);
    expect(cloudFieldTime(0, 900, 1000, 0)).toBe(1000);
    expect(cloudFieldTime(0, 0, 1000, 400)).toBe(1000);
  });

  it('applies legacy timestamp rule properly', () => {
    expect(legacyLocalFieldWins(0, 1000)).toBe(false);
    expect(legacyLocalFieldWins(999, 1000)).toBe(false);
    expect(legacyLocalFieldWins(1000, 1000)).toBe(true);
    expect(legacyLocalFieldWins(1500, 1000)).toBe(true);
  });

  it('merges month rows per day without wiping filled cloud days with blank local rows', () => {
    const local = [
      row({ date: '2026-12-01', in: '0730', out: '2106', u: 200 }),
      row({ date: '2026-12-02', u: 0 }) // untouched blank local day
    ];
    const cloud = [
      row({ date: '2026-12-01', in: '0830', out: '1806', u: 100 }),
      row({ date: '2026-12-02', in: '0730', out: '2106', u: 150 })
    ];
    const merged = mergeMonthRows(local, cloud, 9999, 0);
    expect(merged[0].in).toBe('0730');
    expect(merged[1].in).toBe('0730');
  });

  it('merges pending backup retain hours using retainU first then backup timestamp', () => {
    const merged = mergePendingBackup(
      '2026-12',
      { rows: [row({ date: '2026-12-01', in: '0730', out: '2106', u: 200 })], retain: 2, retainU: 500, at: 500 },
      { rows: [row({ date: '2026-12-01', in: '0830', out: '1806', u: 100 })], retain: 1, retainU: 400, at: 600 }
    );
    expect(merged.retain).toBe(2);
    expect(merged.retainU).toBe(500);
    expect(merged.rows[0].in).toBe('0730');
  });

  it('filters lsa_days diff upserts strictly', () => {
    const emptyUnstamped = row({ date: '2026-12-01', u: 0 });
    const filled = row({ date: '2026-12-02', in: '0730', out: '2106', u: 100 });
    const clearedStamped = row({ date: '2026-12-03', u: 300 });
    const synced: Record<string, string | undefined> = {
      '2026-12-02': daySigKey(filled),
      '2026-12-04': '0730|2106||work||both|0|100'
    };
    const clearedPreviouslySynced = row({ date: '2026-12-04', u: 0 });

    expect(shouldUpsertDayRow(emptyUnstamped, synced)).toBe(false);
    expect(shouldUpsertDayRow(filled, synced)).toBe(false);
    expect(shouldUpsertDayRow(clearedStamped, synced)).toBe(true);
    expect(shouldUpsertDayRow(clearedPreviouslySynced, synced)).toBe(true);
    expect(shouldUpsertDayRow(row({ date: '_meta', u: 10 }), synced)).toBe(false);
  });
});
