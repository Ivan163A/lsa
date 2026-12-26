import { CFG, WD, WD_ZH, YMD_RE, YM_RE } from './constants';
import type {
  BalancePair,
  ChildcareUsage,
  CleanDayFields,
  ComputedDay,
  ComputedDayBase,
  DayPart,
  DayRow,
  DayType,
  DeductMode,
  DeductResult,
  Lang,
  LsaSummary,
  MonthBackup,
  MonthComputed,
  MonthRecord,
  OtSummary,
  PriorMonthContext,
  PriorMonthTail,
  StoredMonthRow,
  VlSettings,
  VlSummary,
  Weekday
} from './types';

export function escHtml(s: unknown): string {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseTime(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const raw = String(v).trim();
  const cm = raw.match(/^(\d{1,2}):(\d{1,2})$/);
  if (cm) {
    const h = parseInt(cm[1], 10);
    const m = parseInt(cm[2], 10);
    if (h > 23 || m > 59) return null;
    return h * 60 + m;
  }
  if (!/^\d{1,4}$/.test(raw)) return null;
  if (raw.length <= 2) {
    const n = parseInt(raw, 10);
    if (n <= 23) return n * 60;
    if (n <= 59) return n; // legacy 00:24–00:59 (e.g. "30")
    return null;
  }
  const s = raw.padStart(4, '0');
  const h = parseInt(s.slice(0, 2), 10);
  const m = parseInt(s.slice(2, 4), 10);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function normTimeStr(v: unknown): string {
  const m = parseTime(v);
  if (m === null) return '';
  return String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0');
}

export function cleanRow(x: Partial<CleanDayFields> | Record<string, unknown> | null | undefined): CleanDayFields {
  if (!x || typeof x !== 'object') {
    return { in: '', out: '', take: '', type: 'work', part: '', deductFrom: 'both', overseas: 0, u: 0 };
  }
  const n = (s: unknown): string => {
    const v = parseFloat(String(s ?? ''));
    return isFinite(v) && v > 0 ? String(v) : '';
  };
  const rawType = String(x.type ?? 'work');
  const type: DayType = (['work', 'TO', 'MT', 'VL', 'CC'] as const).includes(rawType as DayType)
    ? (rawType as DayType)
    : 'work';
  const rawPart = String(x.part ?? '');
  const part: DayPart = (['', 'AM', 'PM', 'custom'] as const).includes(rawPart as DayPart)
    ? (rawPart as DayPart)
    : '';
  const rawDeduct = String(x.deductFrom ?? 'both');
  const deductFrom: DeductMode = (['dead', 'live', 'live-first', 'both'] as const).includes(rawDeduct as DeductMode)
    ? (rawDeduct as DeductMode)
    : 'both';
  const rawU = Number(x.u);
  return {
    in: normTimeStr(x.in),
    out: normTimeStr(x.out),
    take: n(x.take),
    type,
    part,
    deductFrom,
    overseas: x.overseas ? 1 : 0,
    u: isFinite(rawU) && rawU > 0 ? Math.floor(rawU) : 0
  };
}

export function parseHM(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (s.includes(':')) {
    const [a, b] = s.split(':');
    const h = parseInt(a, 10);
    const m = b === '' ? 0 : parseInt(b, 10);
    if (!isFinite(h) || !isFinite(m) || h < 0 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  const h = parseFloat(s);
  return isFinite(h) && h >= 0 ? Math.round(h * 60) : null;
}

export function parseClock(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^\d{3,4}$/.test(s)) return parseTime(s);
  const m = parseHM(s);
  return m !== null && m < 1440 ? m : null;
}

export function fmtHM(mins: number | null): string {
  if (mins === null) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function fmtDT(dt: Date | null): string {
  if (!dt) return '';
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const h = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${m}-${d} ${h}:${mi}`;
}

export function fmtTakeHM(hours: unknown): string {
  const totalMin = Math.round((parseFloat(String(hours ?? '')) || 0) * 60);
  if (totalMin <= 0) return '';
  return Math.floor(totalMin / 60) + ':' + String(totalMin % 60).padStart(2, '0');
}

export function fmtDur(hours: number, lang: Lang = 'zh'): string {
  const m = Math.round(hours * 60);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (lang === 'en') return `${h}h${rem ? String(rem).padStart(2, '0') + 'm' : ''}`;
  return `${h}小時${rem ? String(rem).padStart(2, '0') + '分' : ''}`;
}

export function fmtDeadHM(v: unknown, lang: Lang = 'zh'): string {
  const x = Math.max(0, parseFloat(String(v ?? '')) || 0);
  let h = Math.floor(x);
  let m = Math.round((x - h) * 60);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  return lang === 'en' ? `${h}h ${m}m` : `${h}小時${m}分`;
}

export function isValidYMD(s: unknown): boolean {
  const str = String(s ?? '');
  if (!YMD_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() + 1 === m && dt.getDate() === d;
}

export function todayYMD(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA');
}

export function currentMonthYM(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function toDT(dateStr: string, mins: number): Date {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, mo - 1, d, 0, 0, 0, 0);
  dt.setMinutes(mins);
  return dt;
}

export function prevYmOf(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYM(ym: string, offset: number): string {
  const y = +ym.slice(0, 4);
  const m = +ym.slice(5, 7) - 1 + offset;
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function daysInMonth(ym: string): DayRow[] {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const arr: DayRow[] = [];
  for (let d = 1; d <= last; d++) {
    const ds = `${ym}-${String(d).padStart(2, '0')}`;
    const wd: Weekday = WD[new Date(y, m - 1, d).getDay()];
    arr.push({
      date: ds,
      wd,
      in: '',
      out: '',
      take: '',
      type: 'work',
      part: '',
      deductFrom: 'both',
      overseas: 0,
      u: 0
    });
  }
  return arr;
}

export function isTOFullRow(r: Partial<DayRow> | null | undefined): boolean {
  return !!(r && r.type === 'TO' && !r.part);
}

export function dayTakeHours(r: Partial<DayRow> | null | undefined): number {
  if (!r || r.type === 'MT' || r.type === 'CC' || r.type === 'VL') return 0;
  const take = Math.max(0, parseFloat(String(r.take ?? '')) || 0);
  if (r.type === 'TO') {
    if (r.part === 'AM' || r.part === 'PM') return take > 0 ? take : 4.8;
    if (r.part === 'custom') return take;
    return CFG.standardDay;
  }
  return take;
}

export function deductBalance(
  dead: number,
  live: number,
  take: number,
  mode: DeductMode | string = 'both'
): DeductResult {
  const m = mode || 'both';
  let fromDead = 0;
  let fromLive = 0;
  const d = Math.max(0, dead);
  const l = Math.max(0, live);
  if (m === 'live-first') {
    fromLive = Math.min(l, take);
    fromDead = Math.min(d, take - fromLive);
  } else if (m === 'live') {
    fromLive = Math.min(l, take);
  } else {
    fromDead = Math.min(d, take);
    fromLive = Math.min(l, take - fromDead);
  }
  const r2 = (v: number) => Math.round(v * 60000) / 60000;
  return {
    dead: r2(dead - fromDead),
    live: r2(live - fromLive),
    fromDead: r2(fromDead),
    fromLive: r2(fromLive),
    short: r2(Math.max(0, take - fromDead - fromLive))
  };
}

export function rowSig(r: Partial<DayRow> | null | undefined): string {
  if (!r) return '|||work||both|0';
  return [
    r.in || '',
    r.out || '',
    r.take || '',
    r.type || 'work',
    r.part || '',
    r.deductFrom || 'both',
    r.overseas ? 1 : 0
  ].join('|');
}

export function daySigKey(r: Partial<DayRow> | null | undefined): string {
  return `${rowSig(r)}|${r && r.u ? r.u : 0}`;
}

export function rowHasData(r: Partial<DayRow> | null | undefined): boolean {
  return !!(r && (r.in || r.out || r.take || r.overseas || (r.type && r.type !== 'work')));
}

export function shouldUpsertDayRow(
  r: Partial<DayRow>,
  syncedDaySigs: Record<string, string | undefined>
): boolean {
  const date = r.date;
  if (!date || date[0] === '_') return false;
  if (syncedDaySigs[date] === daySigKey(r)) return false;
  return rowHasData(r) || syncedDaySigs[date] !== undefined || (r.u || 0) > 0;
}

export function mergeMonthRows(
  localRows: DayRow[],
  cloudRows: StoredMonthRow[] | null | undefined,
  localFallbackU: number,
  cloudFallbackU: number
): DayRow[] {
  const cm: Record<string, StoredMonthRow> = {};
  for (const cr of cloudRows || []) {
    if (cr && cr.date && cr.date[0] !== '_') cm[cr.date] = cr;
  }
  return (localRows || []).map((lr) => {
    const cr = cm[lr.date];
    if (!cr) return lr;
    const lu = lr.u || (rowHasData(lr) ? localFallbackU || 0 : 0);
    const cu = (cr.u && cr.u > 0 ? cr.u : 0) || (rowHasData(cr as Partial<DayRow>) ? cloudFallbackU || 0 : 0);
    if (rowSig(lr) === rowSig(cr as Partial<DayRow>)) return { ...lr, u: Math.max(lu, cu) };
    return cu > lu ? { ...lr, ...cleanRow(cr as Record<string, unknown>), u: cu } : { ...lr, u: lu };
  });
}

export function mergePendingBackup(ym: string, pend: Partial<MonthBackup>, local: Partial<MonthBackup>): MonthBackup {
  const base = daysInMonth(ym);
  const fill = (bk: Partial<MonthBackup>): DayRow[] => {
    const map: Record<string, DayRow> = {};
    for (const r of bk.rows || []) {
      if (r && r.date) map[r.date] = r;
    }
    return base.map((r) => (map[r.date] ? { ...r, ...cleanRow(map[r.date]) } : r));
  };
  const pAt = isFinite(Number(pend.at)) && Number(pend.at) > 0 ? Math.floor(Number(pend.at)) : 0;
  const lAt = isFinite(Number(local.at)) && Number(local.at) > 0 ? Math.floor(Number(local.at)) : 0;
  const merged = mergeMonthRows(fill(local), fill(pend), lAt, pAt);
  const pRU = isFinite(Number(pend.retainU)) && Number(pend.retainU) > 0 ? Math.floor(Number(pend.retainU)) : 0;
  const lRU = isFinite(Number(local.retainU)) && Number(local.retainU) > 0 ? Math.floor(Number(local.retainU)) : 0;
  const usePend = pRU > lRU || (pRU === lRU && pAt >= lAt);
  return {
    rows: merged,
    retain: usePend ? Math.max(0, parseFloat(String(pend.retain ?? 0)) || 0) : Math.max(0, parseFloat(String(local.retain ?? 0)) || 0),
    retainU: Math.max(pRU, lRU),
    at: Math.max(pAt, lAt) || Date.now()
  };
}

export function layerAllMonths(
  localBackups: MonthRecord[],
  cloudMonths: MonthRecord[],
  dirtyMonths: Record<string, boolean>
): MonthRecord[] {
  const map: Record<string, MonthRecord> = {};
  for (const m of localBackups) {
    if (m && YM_RE.test(m.month) && !dirtyMonths[m.month]) map[m.month] = m;
  }
  for (const m of cloudMonths) {
    if (m && YM_RE.test(m.month)) map[m.month] = m;
  }
  for (const m of localBackups) {
    if (m && YM_RE.test(m.month) && dirtyMonths[m.month]) map[m.month] = m;
  }
  return Object.values(map);
}

export function mergeAllMonthRows(allMonths: MonthRecord[], liveRows: DayRow[]): DayRow[] {
  const byDate: Record<string, DayRow> = {};
  const add = (r: StoredMonthRow | DayRow | null | undefined) => {
    if (r && r.date && r.date[0] !== '_') {
      byDate[r.date] = r as DayRow;
    }
  };
  for (const m of allMonths) {
    for (const r of m.rows || []) add(r);
  }
  for (const r of liveRows) add(r);
  return Object.values(byDate);
}

export function computeMonth(
  dayRows: DayRow[],
  allMonths: MonthRecord[] = [],
  seedPrev = true,
  depth = 0,
  initialSeed?: PriorMonthTail
): ComputedDayBase[] {
  let prevStartDT: Date | null = null;
  let prevLSA = false;

  if (initialSeed !== undefined) {
    prevLSA = initialSeed.prevLSA;
    prevStartDT = initialSeed.prevStartDT;
  } else if (seedPrev && depth < 12) {
    const first = dayRows.find((r) => r.date && r.date[0] !== '_');
    if (first) {
      const pym = prevYmOf(first.date.slice(0, 7));
      const pm = allMonths.find((m) => m.month === pym);
      if (pm) {
        const prows = pm.rows.filter((r): r is DayRow => !!r && !!r.date && r.date[0] !== '_');
        const pres = computeMonth(prows, allMonths, true, depth + 1);
        const lastDay = pres[pres.length - 1];
        if (lastDay && lastDay.lsa) {
          prevLSA = true;
          prevStartDT = lastDay.effStartDT;
        }
      }
    }
  }

  let count = 0;
  const out: ComputedDayBase[] = [];

  for (const r of dayRows) {
    const toFullDay = r.type === 'TO' && !r.part;
    const hideTimes = toFullDay || ((r.type === 'VL' || r.type === 'CC') && r.part !== 'AM' && r.part !== 'PM');
    const inM = hideTimes ? null : parseTime(r.in);
    const outM = hideTimes ? null : parseTime(r.out);
    const has = inM !== null && outM !== null && inM !== outM;

    if (!has) {
      out.push({
        r,
        startDT: null,
        endDT: null,
        effStartDT: null,
        effH: null,
        lsa: false,
        count: null,
        pct: '',
        status: toFullDay ? 'TO 全日：不可申領 🍱' : '',
        workH: 0,
        otH: 0
      });
      prevStartDT = null;
      prevLSA = false;
      continue;
    }

    const startDT = toDT(r.date, inM);
    let endDT = toDT(r.date, outM);
    if (endDT <= startDT) endDT = new Date(endDT.getTime() + 86400000);

    let effStartDT = startDT;
    if (prevLSA && prevStartDT) {
      const nextWindow = new Date(prevStartDT.getTime() + 86400000);
      if (nextWindow > effStartDT) effStartDT = nextWindow;
    }

    const windowEnd = new Date(effStartDT.getTime() + 86400000);
    const effEnd = endDT < windowEnd ? endDT : windowEnd;
    let effH = (effEnd.getTime() - effStartDT.getTime()) / 3600000;
    if (effH < 0) effH = 0;
    effH = Math.round(effH * 100) / 100;

    const lsa = effH >= 12 && !toFullDay;
    if (lsa) count++;

    const pct: '' | '100%' | '50%' = lsa ? (count <= 10 ? '100%' : '50%') : '';
    const status = lsa ? '可申領 🍱' : toFullDay ? 'TO 全日：不可申領 🍱' : `不足12小時 (${effH}h)`;

    const workMin = Math.round((endDT.getTime() - startDT.getTime()) / 60000);
    const workH = Math.round((workMin / 60) * 100) / 100;
    const takeH = Math.max(0, parseFloat(r.take) || 0);
    const otH =
      r.type === 'MT' || r.type === 'TO' || r.type === 'VL' || r.type === 'CC' || takeH > 0
        ? 0
        : workMin > 576
          ? Math.floor((workMin - 576) / 30) / 2
          : 0;

    out.push({
      r,
      startDT,
      endDT,
      effStartDT,
      effH,
      lsa,
      count: lsa ? count : null,
      pct,
      status,
      workH,
      otH
    });

    prevStartDT = effStartDT;
    prevLSA = lsa;
  }

  return out;
}

export function computePriorMonthContext(
  ym: string,
  baseDeadHours: number,
  allMonths: MonthRecord[]
): PriorMonthContext {
  let dead = Math.max(0, baseDeadHours || 0);
  const sorted = allMonths
    .filter((m) => YM_RE.test(m.month) && m.month < ym)
    .sort((a, b) => a.month.localeCompare(b.month));

  let prevYm: string | null = null;
  let tail: PriorMonthTail = { prevLSA: false, prevStartDT: null };

  for (const m of sorted) {
    const dayRows = m.rows.filter((r): r is DayRow => !!r && !!r.date && r.date[0] !== '_');
    const meta = m.rows.find((r) => r && r.date === '_meta') as { retain?: number } | undefined;
    const seed: PriorMonthTail =
      prevYm !== null && prevYmOf(m.month) === prevYm ? tail : { prevLSA: false, prevStartDT: null };
    const res = computeMonth(dayRows, allMonths, false, 0, seed);
    let liveRemain = 0;
    for (const o of res) {
      liveRemain += o.otH;
      const dd = deductBalance(dead, liveRemain, dayTakeHours(o.r), o.r.deductFrom);
      dead = dd.dead;
      liveRemain = dd.live;
    }
    const retain = Math.min(Math.max(0, parseFloat(String(meta?.retain ?? 0)) || 0), Math.max(0, liveRemain));
    dead += retain;
    prevYm = m.month;
    const lastDay = res[res.length - 1];
    tail =
      lastDay && lastDay.lsa
        ? { prevLSA: true, prevStartDT: lastDay.effStartDT }
        : { prevLSA: false, prevStartDT: null };
  }

  return {
    openingDead: Math.round(dead * 60000) / 60000,
    prevTail: prevYm !== null && prevYmOf(ym) === prevYm ? tail : { prevLSA: false, prevStartDT: null }
  };
}

export function openingDeadFor(ym: string, baseDeadHours: number, allMonths: MonthRecord[]): number {
  return computePriorMonthContext(ym, baseDeadHours, allMonths).openingDead;
}

export function computeMonthFull(
  dayRows: DayRow[],
  ym: string,
  baseDeadHours: number,
  retainHours: number,
  totalSalary: number,
  allMonths: MonthRecord[],
  precomputedPrior?: PriorMonthContext
): MonthComputed {
  const prior = precomputedPrior ?? computePriorMonthContext(ym, baseDeadHours, allMonths);
  const base = computeMonth(dayRows, allMonths, false, 0, prior.prevTail);
  const openingDead = prior.openingDead;
  let deadRemain = openingDead;
  let liveRemain = 0;
  let monthOT = 0;
  let monthTake = 0;
  let monthFromLive = 0;

  const days: ComputedDay[] = base.map((o) => {
    liveRemain += o.otH;
    monthOT += o.otH;
    const take = dayTakeHours(o.r);
    monthTake += take;
    const dd = deductBalance(deadRemain, liveRemain, take, o.r.deductFrom);
    deadRemain = dd.dead;
    liveRemain = dd.live;
    monthFromLive += dd.fromLive;
    const totalR = Math.round((deadRemain + liveRemain) * 100) / 100;
    return {
      ...o,
      takeTotal: Math.round(take * 100) / 100,
      deadRemain: Math.round(deadRemain * 100) / 100,
      liveRemain: Math.round(liveRemain * 100) / 100,
      totalRemain: totalR,
      deductShort: dd.short,
      overLimit: totalR > CFG.balanceLimit
    };
  });

  const effectiveRetain = Math.min(Math.max(0, retainHours || 0), Math.max(0, liveRemain));
  const payLive = Math.max(0, Math.round((liveRemain - effectiveRetain) * 60000) / 60000);
  const totalRemain = Math.round((deadRemain + liveRemain) * 100) / 100;
  const otPay = Math.max(0, Math.floor((payLive * Math.max(0, totalSalary || 0)) / CFG.otDivisor));

  const ot: OtSummary = {
    openingDead,
    deadRemain: Math.round(deadRemain * 100) / 100,
    rawLiveRemain: Math.round(liveRemain * 100) / 100,
    effectiveRetain: Math.round(effectiveRetain * 100) / 100,
    payLive: Math.round(payLive * 100) / 100,
    totalRemain,
    monthOT: Math.round(monthOT * 100) / 100,
    monthTake: Math.round(monthTake * 100) / 100,
    monthFromLive: Math.round(monthFromLive * 100) / 100,
    otPay,
    overLimit: totalRemain > CFG.balanceLimit
  };

  const totalLsa = base.filter((o) => o.lsa).length;
  const full = Math.min(totalLsa, 10);
  const half = Math.max(0, totalLsa - 10);
  const lsa: LsaSummary = {
    total: totalLsa,
    full,
    half,
    workedDays: base.filter((o) => o.startDT !== null).length,
    mealAmount: full * CFG.mealFull + half * CFG.mealHalf
  };

  return { days, ot, lsa };
}

export function balancesBeforeDate(
  date: string,
  dayRows: DayRow[],
  ym: string,
  baseDeadHours: number,
  allMonths: MonthRecord[],
  precomputedPrior?: PriorMonthContext
): BalancePair {
  const prior = precomputedPrior ?? computePriorMonthContext(ym, baseDeadHours, allMonths);
  let dead = prior.openingDead;
  let live = 0;
  const res = computeMonth(dayRows, allMonths, false, 0, prior.prevTail);
  for (const o of res) {
    if (o.r.date >= date) break;
    live += o.otH;
    const dd = deductBalance(dead, live, dayTakeHours(o.r), o.r.deductFrom);
    dead = dd.dead;
    live = dd.live;
  }
  return {
    dead: Math.round(dead * 100) / 100,
    live: Math.round(live * 100) / 100
  };
}

export interface ToPartResult {
  ok: true;
  take: string;
  nextIn?: string;
  nextOut?: string;
}

export interface ToPartError {
  ok: false;
  message: string;
}

export function computeToPartFromInput(
  row: Pick<DayRow, 'part' | 'in' | 'out'>,
  takeInput: string,
  clockInput: string
): ToPartResult | ToPartError {
  const takeV = takeInput.trim();
  const clockV = clockInput.trim();
  let mins: number | null = null;
  let nextIn: string | undefined;
  let nextOut: string | undefined;

  if (takeV) {
    mins = parseHM(takeV);
  } else if (clockV) {
    const c = parseClock(clockV);
    if (c === null) {
      return { ok: false, message: '時間格式唔啱，例 9 或 9:30' };
    }
    const hhmm = String(Math.floor(c / 60)).padStart(2, '0') + String(c % 60).padStart(2, '0');
    if (row.part === 'AM') {
      const outM = parseTime(row.out);
      const candStart = outM !== null ? outM - 576 : null;
      const normal = candStart !== null && candStart >= 360 && candStart <= 600 ? candStart : CFG.defaultStartMin;
      mins = c - normal;
      if (mins > 0) nextIn = hhmm;
    } else {
      const inM = parseTime(row.in);
      const normal = inM !== null ? inM + 576 : CFG.defaultEndMin;
      mins = normal - c;
      if (mins > 0) nextOut = hhmm;
    }
  }

  if (mins === null || mins <= 0 || mins > 576) {
    return { ok: false, message: '放取時數要大過0、最多9小時36分；格式例 2 或 2:30' };
  }

  return { ok: true, take: String(mins / 60), nextIn, nextOut };
}

export function toStatusText(r: Partial<DayRow>, lang: Lang = 'zh'): string {
  const src =
    r.deductFrom === 'dead'
      ? '扣固定超時時數，不足自動補扣生鐘'
      : r.deductFrom === 'live-first'
        ? '先扣生鐘，不足扣固定（已確認補扣）'
        : r.deductFrom === 'live'
          ? '只扣當月超時時數（生鐘）'
          : '合併扣減（固定優先，不足再扣生鐘）';
  if (r.part === 'AM' || r.part === 'PM') {
    return `TO ${r.part}：扣減 ${fmtDur(dayTakeHours(r), lang)}（${src}）${r.in || r.out ? '；同日上班時間保留顯示' : ''}`;
  }
  if (r.part === 'custom') {
    return `TO（舊自訂資料）：扣減 ${fmtDur(dayTakeHours(r), lang)}（${src}）`;
  }
  return `TO 全日：扣減 9小時36分（${src}，實際精準扣減，按分鐘計算）${r.in || r.out ? '；同日上班＋TO，時間欄保留' : ''}`;
}

export function cleanVlObj(v: unknown): VlSettings {
  if (!v || typeof v !== 'object') return {};
  const obj = v as Record<string, unknown>;
  const out: VlSettings = {};
  if (typeof obj.start === 'string' && obj.start) out.start = obj.start;
  if (obj.base != null && isFinite(parseFloat(String(obj.base)))) out.base = parseFloat(String(obj.base));
  if (obj.yearly != null && isFinite(parseFloat(String(obj.yearly)))) out.yearly = parseFloat(String(obj.yearly));
  if (obj.cap != null && isFinite(parseFloat(String(obj.cap)))) out.cap = parseFloat(String(obj.cap));
  if (Array.isArray(obj.overseasPeriods)) {
    out.overseasPeriods = obj.overseasPeriods
      .filter(
        (p): p is { from: string; to: string } =>
          !!p &&
          typeof p === 'object' &&
          typeof (p as Record<string, unknown>).from === 'string' &&
          typeof (p as Record<string, unknown>).to === 'string' &&
          !!(p as Record<string, unknown>).from &&
          !!(p as Record<string, unknown>).to &&
          String((p as Record<string, unknown>).to) >= String((p as Record<string, unknown>).from)
      )
      .map((p) => ({ from: p.from, to: p.to }));
  }
  return out;
}

export function localVlHasData(v: VlSettings | null | undefined): boolean {
  return !!(
    v &&
    (v.start ||
      v.base ||
      (Array.isArray(v.overseasPeriods) && v.overseasPeriods.length > 0) ||
      (v.yearly != null && v.yearly !== 22) ||
      (v.cap != null && v.cap !== 66))
  );
}

export function computeVlSummary(
  v: VlSettings,
  allRows: DayRow[],
  todayStr: string = todayYMD()
): VlSummary {
  const start = v.start ? new Date(`${v.start}T12:00:00`) : new Date(`${todayStr}T12:00:00`);
  const today = new Date(`${todayStr}T12:00:00`);
  const days = Math.max(0, Math.round((today.getTime() - start.getTime()) / 86400000));
  const yearly = v.yearly != null && isFinite(Number(v.yearly)) && Number(v.yearly) > 0 ? Number(v.yearly) : 22;
  const cap = v.cap != null && isFinite(Number(v.cap)) && Number(v.cap) > 0 ? Number(v.cap) : 66;
  const base = v.base != null && isFinite(Number(v.base)) ? Number(v.base) : 0;
  const startStr = v.start || todayStr;

  let used = 0;
  let planned = 0;
  for (const r of allRows) {
    if (r.type === 'VL' && r.date >= startStr) {
      const amt = r.part === 'AM' || r.part === 'PM' ? 0.5 : 1;
      if (r.date <= todayStr) used += amt;
      else planned += amt;
    }
  }

  const ovPeriods = Array.isArray(v.overseasPeriods) ? v.overseasPeriods : [];
  const ovSet = new Set<string>();
  const startMs = new Date(`${startStr}T12:00:00`).getTime();
  const todayMs = today.getTime();
  for (const pr of ovPeriods) {
    if (!pr.from || !pr.to) continue;
    let dMs = Math.max(new Date(`${pr.from}T12:00:00`).getTime(), startMs);
    const endMs = Math.min(new Date(`${pr.to}T12:00:00`).getTime(), todayMs);
    while (dMs <= endMs) {
      ovSet.add(new Date(dMs).toLocaleDateString('en-CA'));
      dMs += 86400000;
    }
  }
  for (const r of allRows) {
    if (r.overseas && r.date >= startStr && r.date <= todayStr) ovSet.add(r.date);
  }
  const overseasDays = ovSet.size;
  const balance = Math.min(cap, base + (Math.max(0, days - overseasDays) * yearly) / 365 - used);
  const remain = Math.max(0, cap - balance);
  const capReached = remain <= 0;
  const fillDays = capReached || !yearly ? 0 : Math.ceil(remain / (yearly / 365));
  const fillDate = new Date(today.getTime() + fillDays * 86400000).toLocaleDateString('en-CA');

  return {
    balance,
    remain,
    fillDays,
    fillDate,
    used,
    planned,
    overseasDays,
    capReached
  };
}

export function childcarePeriod(dob: string, dateStr: string): number {
  if (!dob) return -1;
  const b = new Date(`${dob}T12:00:00`);
  const d = new Date(`${dateStr}T12:00:00`);
  let age = d.getFullYear() - b.getFullYear();
  const ann = new Date(b);
  ann.setFullYear(b.getFullYear() + age);
  if (d < ann) age--;
  return age;
}

export function childcareUsage(dob: string, allRows: DayRow[], excludeDate: string | null = null): ChildcareUsage {
  const used: [number, number, number] = [0, 0, 0];
  let total = 0;
  const seen = new Set<string>();
  for (const r of allRows) {
    if (!r || r.type !== 'CC' || r.date === excludeDate || seen.has(r.date)) continue;
    seen.add(r.date);
    const p = childcarePeriod(dob, r.date);
    if (p >= 0 && p < 3) {
      used[p]++;
      total++;
    }
  }
  return { used, total };
}

export function childcareStatusText(
  dob: string,
  allRows: DayRow[],
  lang: Lang,
  warnUndercount: boolean
): string {
  if (!dob) return lang === 'en' ? '👶 Childcare: child DOB not set' : '👶 育兒假：未設定子女出生日期';
  const u = childcareUsage(dob, allRows, null);
  if (lang === 'en') {
    return (
      [0, 1, 2].map((i) => `${i}–${i + 1}y: ${u.used[i]}/3`).join(' | ') +
      ` (${u.total}/9)` +
      (warnUndercount ? ' ⚠ may undercount' : '')
    );
  }
  return (
    [0, 1, 2].map((i) => `${i}-${i + 1}歲: ${u.used[i]}/3`).join('｜') +
    `（共 ${u.total}/9）` +
    (warnUndercount ? ' ⚠可能少計' : '')
  );
}

export function isMissingColumnError(err: { code?: string; message?: string; details?: string; hint?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  if (code === '42703' || code === 'PGRST204') return true;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`;
  return /(dead_u|salary_u)/.test(msg) && /(does not exist|could not find|schema cache)/i.test(msg);
}

export function cloudFieldTime(fieldU: unknown, otherU: unknown, fallbackU: number, dirtyLocalU: number): number {
  const f = Number(fieldU);
  if (isFinite(f) && f > 0) return Math.floor(f);
  const o = Number(otherU);
  if (dirtyLocalU > 0 && isFinite(o) && o > 0) return 0;
  return isFinite(fallbackU) && fallbackU > 0 ? fallbackU : 0;
}

export function legacyLocalFieldWins(localU: number, cloudU: number): boolean {
  return localU > 0 && localU >= cloudU;
}
