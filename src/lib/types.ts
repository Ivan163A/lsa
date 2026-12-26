export type DayType = 'work' | 'TO' | 'MT' | 'VL' | 'CC';
export type DayPart = '' | 'AM' | 'PM' | 'custom';
export type DeductMode = 'dead' | 'live' | 'live-first' | 'both';
export type ThemeId = 'paper' | 'ios' | 'material' | 'muji' | 'iosdark';
export type TabId = 'stats' | 'ot' | 'vl' | 'settings';
export type Lang = 'zh' | 'en';
export type Weekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface CleanDayFields {
  in: string;
  out: string;
  take: string;
  type: DayType;
  part: DayPart;
  deductFrom: DeductMode;
  overseas: 0 | 1;
  u: number;
}

export interface DayRow extends CleanDayFields {
  date: string;
  wd: Weekday;
}

export interface MonthMetaRow {
  date: '_meta';
  retain?: number;
  u?: number;
}

export type StoredMonthRow = DayRow | MonthMetaRow | (Partial<DayRow> & { date: string; retain?: number; u?: number });

export interface MonthRecord {
  month: string;
  rows: StoredMonthRow[];
}

export interface MonthBackup {
  rows: DayRow[];
  retain: number;
  retainU: number;
  at: number;
}

export interface ComputedDayBase {
  r: DayRow;
  startDT: Date | null;
  endDT: Date | null;
  effStartDT: Date | null;
  effH: number | null;
  lsa: boolean;
  count: number | null;
  pct: '' | '100%' | '50%';
  status: string;
  workH: number;
  otH: number;
}

export interface ComputedDay extends ComputedDayBase {
  takeTotal: number;
  deadRemain: number;
  liveRemain: number;
  totalRemain: number;
  deductShort: number;
  overLimit: boolean;
}

export interface OtSummary {
  openingDead: number;
  deadRemain: number;
  rawLiveRemain: number;
  effectiveRetain: number;
  payLive: number;
  totalRemain: number;
  monthOT: number;
  monthTake: number;
  monthFromLive: number;
  otPay: number;
  overLimit: boolean;
}

export interface LsaSummary {
  total: number;
  full: number;
  half: number;
  workedDays: number;
  mealAmount: number;
}

export interface MonthComputed {
  days: ComputedDay[];
  ot: OtSummary;
  lsa: LsaSummary;
}

export interface PriorMonthTail {
  prevLSA: boolean;
  prevStartDT: Date | null;
}

export interface PriorMonthContext {
  openingDead: number;
  prevTail: PriorMonthTail;
}

export interface OverseasPeriod {
  from: string;
  to: string;
}

export interface VlSettings {
  start?: string;
  base?: number;
  yearly?: number;
  cap?: number;
  overseasPeriods?: OverseasPeriod[];
}

export interface VlSummary {
  balance: number;
  remain: number;
  fillDays: number;
  fillDate: string;
  used: number;
  planned: number;
  overseasDays: number;
  capReached: boolean;
}

export interface ChildcareUsage {
  used: [number, number, number];
  total: number;
}

export interface PendingStash {
  months?: Record<string, MonthBackup>;
  dirtyMonths?: Record<string, boolean>;
  deadHours?: number;
  deadU?: number;
  totalSalary?: number;
  salaryU?: number;
  settingsDirty?: boolean;
  vl?: VlSettings;
  vlU?: number;
  childDob?: string;
  childDobU?: number;
  prefsDirty?: boolean;
  localDirty?: boolean;
  savedAt?: number;
}

export interface AlmanacInfo {
  lunarText: string;
  yi: string[];
  ji: string[];
}

export interface BalancePair {
  dead: number;
  live: number;
}

export interface DeductResult {
  dead: number;
  live: number;
  fromDead: number;
  fromLive: number;
  short: number;
}

export interface CsvImportParsed {
  byMonth: Record<string, (CleanDayFields & { date: string })[]>;
  months: string[];
}
