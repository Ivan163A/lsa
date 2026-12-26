import { describe, expect, it } from 'vitest';
import {
  balancesBeforeDate,
  childcarePeriod,
  childcareUsage,
  cleanRow,
  computeMonth,
  computeMonthFull,
  computePriorMonthContext,
  computeToPartFromInput,
  computeVlSummary,
  dayTakeHours,
  daysInMonth,
  deductBalance,
  escHtml,
  fmtDeadHM,
  fmtTakeHM,
  isValidYMD,
  layerAllMonths,
  mergeAllMonthRows,
  normTimeStr,
  openingDeadFor,
  parseClock,
  rowSig
} from '../src/lib/calc';
import { buildExportCSV, CSV_HEADER_ZH, CSV_SAMPLE_ZH, parseImportCSV } from '../src/lib/csv';
import { translateText } from '../src/lib/i18n';
import type { DayRow, MonthRecord } from '../src/lib/types';

function makeDay(overrides: Partial<DayRow> & { date: string }): DayRow {
  return {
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
  };
}

describe('time parsing and XSS sanitization', () => {
  it('parses HHMM, H:MM, and rejects invalid clocks', () => {
    expect(parseClock('0930')).toBe(570);
    expect(parseClock('930')).toBe(570);
    expect(parseClock('09:30')).toBe(570);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('999')).toBeNull();
    expect(normTimeStr('7:30')).toBe('0730');
    expect(normTimeStr('07:30')).toBe('0730');
    expect(normTimeStr('730')).toBe('0730');
    expect(normTimeStr('24:00')).toBe('');
    expect(normTimeStr('"><img src=x onerror=alert(1)>')).toBe('');
  });

  it('strips invalid values and normalizes row fields', () => {
    const cleaned = cleanRow({
      in: '07:30',
      out: '"><script>alert(1)</script>',
      take: '2.5',
      type: 'BAD<script>' as never,
      part: '"><img src=x>' as never,
      deductFrom: 'evil' as never,
      overseas: 1,
      u: 12345.9
    });
    expect(cleaned).toEqual({
      in: '0730',
      out: '',
      take: '2.5',
      type: 'work',
      part: '',
      deductFrom: 'both',
      overseas: 1,
      u: 12345
    });
    expect(cleanRow({ take: '0' }).take).toBe('');
    expect(cleanRow({ take: '-3' }).take).toBe('');
  });

  it('escapes HTML special chars', () => {
    expect(escHtml(`<a href="x" onclick='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;'
    );
  });

  it('formats take HM without :60 overflow', () => {
    expect(fmtTakeHM(1.999)).toBe('2:00');
    expect(fmtTakeHM(2.5)).toBe('2:30');
    expect(fmtTakeHM(0)).toBe('');
    expect(fmtTakeHM(-1)).toBe('');
  });

  it('clamps deadHM negative values and rounds :60', () => {
    expect(fmtDeadHM(-2, 'en')).toBe('0h 0m');
    expect(fmtDeadHM(-2, 'zh')).toBe('0小時0分');
    expect(fmtDeadHM(1.999, 'zh')).toBe('2小時0分');
  });

  it('validates real calendar dates strictly', () => {
    expect(isValidYMD('2025-02-31')).toBe(false);
    expect(isValidYMD('2024-02-29')).toBe(true);
    expect(isValidYMD('2025-02-29')).toBe(false);
    expect(isValidYMD('2026-12-25')).toBe(true);
    expect(isValidYMD('2026-13-01')).toBe(false);
  });
});

describe('LSA, OT, deductions, and retainHours rules', () => {
  it('computes daily take hours by leave type', () => {
    expect(dayTakeHours({ type: 'VL', take: '2', part: '' })).toBe(0);
    expect(dayTakeHours({ type: 'CC', take: '4', part: '' })).toBe(0);
    expect(dayTakeHours({ type: 'MT', take: '3', part: 'custom' })).toBe(0);
    expect(dayTakeHours({ type: 'TO', part: '' })).toBe(9.6);
    expect(dayTakeHours({ type: 'TO', part: 'AM', take: '' })).toBe(4.8);
    expect(dayTakeHours({ type: 'TO', part: 'AM', take: '2.5' })).toBe(2.5);
    expect(dayTakeHours({ type: 'work', take: '1.5' })).toBe(1.5);
  });

  it('deducts dead/live balances consistently across modes', () => {
    expect(deductBalance(3, 5, 6, 'dead')).toEqual({ dead: 0, live: 2, fromDead: 3, fromLive: 3, short: 0 });
    expect(deductBalance(3, 5, 6, 'both')).toEqual({ dead: 0, live: 2, fromDead: 3, fromLive: 3, short: 0 });
    expect(deductBalance(5, 2, 6, 'live-first')).toEqual({ dead: 1, live: 0, fromDead: 4, fromLive: 2, short: 0 });
    expect(deductBalance(5, 2, 6, 'live')).toEqual({ dead: 5, live: 0, fromDead: 0, fromLive: 2, short: 4 });
    expect(deductBalance(1, 1, 5, 'both')).toEqual({ dead: 0, live: 0, fromDead: 1, fromLive: 1, short: 3 });
  });

  it('enforces cross-month rolling 24h LSA and ignores _prefs', () => {
    const cloudMonths: MonthRecord[] = [
      { month: '_prefs', rows: [{ date: '_vl', u: 999 }] },
      { month: '2026-11', rows: [makeDay({ date: '2026-11-30', wd: 'Mon', in: '2000', out: '0900' })] }
    ];
    const all = layerAllMonths([], cloudMonths, {});
    expect(all.some((m) => m.month === '_prefs')).toBe(false);

    const decRows = [makeDay({ date: '2026-12-01', wd: 'Tue', in: '0730', out: '2100' })];
    const seeded = computeMonth(decRows, all, true);
    expect(seeded[0].effH).toBe(1);
    expect(seeded[0].lsa).toBe(false);

    const unseeded = computeMonth(decRows, all, false);
    expect(unseeded[0].lsa).toBe(true);
  });

  it('earns 0 OT on VL AM/PM shifts', () => {
    const res = computeMonth([makeDay({ date: '2026-12-03', wd: 'Thu', in: '0730', out: '2106', type: 'VL', part: 'AM' })]);
    expect(res[0].otH).toBe(0);
  });

  it('deducts retainHours from payable live clock, clamps overflow, and carries into next month dead clock', () => {
    const decRows = daysInMonth('2026-12');
    decRows[0] = makeDay({ date: '2026-12-01', wd: 'Tue', in: '0730', out: '2106' }); // OT 4h, LSA 1

    const normal = computeMonthFull(decRows, '2026-12', 10, 1.5, 30000, []);
    expect(normal.ot.rawLiveRemain).toBe(4);
    expect(normal.ot.effectiveRetain).toBe(1.5);
    expect(normal.ot.payLive).toBe(2.5);
    expect(normal.ot.otPay).toBe(428);
    expect(normal.ot.totalRemain).toBe(14);
    expect(normal.lsa.mealAmount).toBe(152);

    const clamped = computeMonthFull(decRows, '2026-12', 10, 10, 30000, []);
    expect(clamped.ot.effectiveRetain).toBe(4);
    expect(clamped.ot.payLive).toBe(0);
    expect(clamped.ot.otPay).toBe(0);

    const novMonths: MonthRecord[] = [
      {
        month: '2026-11',
        rows: [
          makeDay({ date: '2026-11-01', wd: 'Sun', in: '0730', out: '2106' }),
          { date: '_meta', retain: 1.5, u: 1 }
        ]
      }
    ];
    expect(openingDeadFor('2026-12', 10, novMonths)).toBe(11.5);

    novMonths[0].rows[1] = { date: '_meta', retain: 10, u: 2 };
    expect(openingDeadFor('2026-12', 10, novMonths)).toBe(14);
  });

  it('computes 3-month prior context in one pass matching uncached computeMonthFull', () => {
    const oct = daysInMonth('2026-10');
    oct[30] = makeDay({ date: '2026-10-31', wd: 'Sat', in: '2000', out: '0900' }); // LSA, 13h -> OT 3h
    const nov = daysInMonth('2026-11');
    nov[0] = makeDay({ date: '2026-11-01', wd: 'Sun', in: '0730', out: '2100' }); // rolling 24h clamps effH to 1h (no LSA), OT 3.5h
    nov[29] = makeDay({ date: '2026-11-30', wd: 'Mon', in: '2000', out: '0900' }); // LSA -> seeds 2026-12-01
    const dec = daysInMonth('2026-12');
    dec[0] = makeDay({ date: '2026-12-01', wd: 'Tue', in: '0730', out: '2100' }); // rolling 24h clamps effH to 1h

    const priorMonths: MonthRecord[] = [
      { month: '2026-10', rows: [...oct, { date: '_meta', retain: 1.5, u: 1 }] },
      { month: '2026-11', rows: [...nov, { date: '_meta', retain: 2, u: 2 }] }
    ];
    const prior = computePriorMonthContext('2026-12', 5, priorMonths);
    expect(prior.openingDead).toBe(8.5);
    expect(prior.prevTail.prevLSA).toBe(true);

    const withPrior = computeMonthFull(dec, '2026-12', 5, 0, 30000, priorMonths, prior);
    const withoutPrior = computeMonthFull(dec, '2026-12', 5, 0, 30000, priorMonths);
    expect(withPrior).toEqual(withoutPrior);
    expect(withPrior.days[0].effH).toBe(1);
    expect(withPrior.days[0].lsa).toBe(false);
  });

  it('computes TO AM/PM from clock input with OT-day fallback and rejects >576m', () => {
    const okRes = computeToPartFromInput({ part: 'AM', in: '0730', out: '2106' }, '', '09:30');
    expect(okRes).toEqual({ ok: true, take: '2', nextIn: '0930', nextOut: undefined });

    const invalid = computeToPartFromInput({ part: 'AM', in: '0730', out: '2106' }, '', '20:00');
    expect(invalid.ok).toBe(false);
  });

  it('computes balances before a given date', () => {
    const rows = [
      makeDay({ date: '2026-12-01', in: '0730', out: '2106' }), // +4h
      makeDay({ date: '2026-12-02', type: 'TO', part: '', deductFrom: 'dead' })
    ];
    expect(balancesBeforeDate('2026-12-02', rows, '2026-12', 10, [])).toEqual({ dead: 10, live: 4 });
  });
});

describe('VL, Childcare, rowSig, and layering', () => {
  it('layers local backups vs cloud and prevents double-counting cleared CC', () => {
    const localBackups: MonthRecord[] = [
      {
        month: '2026-10',
        rows: [makeDay({ date: '2026-10-01', type: 'VL' }), makeDay({ date: '2026-10-02', type: 'CC' })]
      }
    ];
    const cloudMonths: MonthRecord[] = [
      {
        month: '2026-10',
        rows: [makeDay({ date: '2026-10-01', type: 'work' }), makeDay({ date: '2026-10-02', type: 'CC' })]
      },
      { month: '2026-12', rows: [makeDay({ date: '2026-12-05', type: 'CC' })] }
    ];
    const liveRows = [makeDay({ date: '2026-12-05', type: 'work' })];

    const nonDirtyMerged = mergeAllMonthRows(layerAllMonths(localBackups, cloudMonths, {}), liveRows);
    expect(nonDirtyMerged.find((r) => r.date === '2026-10-01')?.type).toBe('work');
    expect(childcarePeriod('2025-06-01', '2026-10-02')).toBe(1);
    expect(childcareUsage('2025-06-01', nonDirtyMerged).total).toBe(1);

    const dirtyMerged = mergeAllMonthRows(layerAllMonths(localBackups, cloudMonths, { '2026-10': true }), liveRows);
    expect(dirtyMerged.find((r) => r.date === '2026-10-01')?.type).toBe('VL');
  });

  it('includes deductFrom and overseas in rowSig', () => {
    expect(rowSig(makeDay({ date: '2026-12-01', type: 'TO', deductFrom: 'dead' }))).not.toBe(
      rowSig(makeDay({ date: '2026-12-01', type: 'TO', deductFrom: 'live-first' }))
    );
    expect(rowSig(makeDay({ date: '2026-12-01', overseas: 0 }))).not.toBe(
      rowSig(makeDay({ date: '2026-12-01', overseas: 1 }))
    );
  });

  it('computes VL summary including overseas union and capReached', () => {
    const summary = computeVlSummary(
      {
        start: '2026-01-01',
        base: 60,
        yearly: 22,
        cap: 66,
        overseasPeriods: [{ from: '2026-01-01', to: '2026-01-03' }]
      },
      [
        makeDay({ date: '2026-01-02', overseas: 1 }), // overlaps period
        makeDay({ date: '2026-01-05', overseas: 1 }), // distinct overseas day
        makeDay({ date: '2026-02-01', type: 'VL', part: 'AM' }), // 0.5 used
        makeDay({ date: '2027-01-10', type: 'VL', part: '' }) // 1 planned
      ],
      '2026-12-26'
    );
    expect(summary.overseasDays).toBe(4);
    expect(summary.used).toBe(0.5);
    expect(summary.planned).toBe(1);
    expect(summary.capReached).toBe(true);
    expect(summary.balance).toBe(66);
  });
});

describe('CSV and I18N', () => {
  it('round-trips 18-column CSV and sanitizes inputs', () => {
    expect(CSV_HEADER_ZH.split(',').length).toBe(18);
    const parsed = parseImportCSV(CSV_SAMPLE_ZH);
    expect(parsed.months).toEqual(['2026-12']);
    expect(parsed.byMonth['2026-12'][0]).toMatchObject({ date: '2026-12-01', in: '0730', out: '2106', type: 'work' });

    const days = computeMonthFull(
      [makeDay({ date: '2026-12-01', in: '0730', out: '2106' })],
      '2026-12',
      0,
      0,
      30000,
      []
    ).days;
    const exported = buildExportCSV(days, 'zh');
    expect(exported.startsWith('\ufeff')).toBe(true);
    expect(exported.split('\n')[0].replace('\ufeff', '').split(',').length).toBe(18);
  });

  it('translates all key Traditional Chinese strings cleanly and idempotently', () => {
    const cases = [
      '不足12小時',
      '不足12小時 (10.5h)',
      '⚠ 死鐘＋生鐘累計 60 小時，已超過 59.5 小時',
      '當日扣減餘額不足，欠 2小時30分',
      '定義：滾動 24 小時期間內有效工作滿 12 小時，即可申領一次膳食津貼。',
      '定義：滾動 24 小時期間內有效工作要滿 12 小時，先可以申領一次膳食津貼；未達標則不可申領。',
      '喺「⚙️」頁註冊登入，紀錄就會同步上雲端，換裝置自動載入。',
      '死鐘、基本月薪、保留生鐘喺「超時」頁入一次就記住。',
      '未設定 Supabase（見 README.md），而家係離線模式。',
      'TO AM：扣減 2小時30分（合併扣減（固定優先，不足再扣生鐘））；同日上班時間保留顯示',
      '距爆假 100 天（2027-04-04） · 已排未放 2 天',
      '海外課程不累積：5 日',
      '已達積存上限（爆假）',
      '已留 1.5h → 下月死鐘',
      '已儲存到此裝置 ✓',
      '餘額不足，欠 2 小時 10 分',
      '離線模式，修改已暫存本機'
    ];
    for (const c of cases) {
      const out = translateText(c, 'en');
      expect(/[\u4e00-\u9fff]/.test(out), `Leftover CJK in ${c} => ${out}`).toBe(false);
      expect(translateText(out, 'en')).toBe(out);
    }
  });
});
