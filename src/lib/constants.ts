import type { TabId, ThemeId, Weekday } from './types';

export const CFG = {
  mealFull: 152,
  mealHalf: 76,
  otDivisor: 175,
  balanceLimit: 59.5,
  standardDay: 9.6,
  defaultStartMin: 450, // 07:30
  defaultEndMin: 1026   // 17:06 (07:30 + 9h36m)
} as const;

export const SUPABASE_URL = 'https://jicqnyvckbvxhafjnaxk.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_OiXileAKcQdjpSoFSCAYiw_NBu_yCpj';

export const YM_RE = /^\d{4}-\d{2}$/;
export const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export const WD: readonly Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WD_ZH: Record<Weekday, string> = {
  Sun: '日',
  Mon: '一',
  Tue: '二',
  Wed: '三',
  Thu: '四',
  Fri: '五',
  Sat: '六'
};

export const TABS: readonly TabId[] = ['stats', 'ot', 'vl', 'settings'];

export const THEME_META_COLORS: Record<ThemeId, string> = {
  paper: '#f3ead3',
  ios: '#f2f2f7',
  material: '#fef7ff',
  muji: '#fbfaf7',
  iosdark: '#000000'
};

export const THEMES: ReadonlyArray<{ id: ThemeId; dot: string; label: string }> = [
  { id: 'paper', dot: '#d9c08a', label: '仿書紙' },
  { id: 'ios', dot: '#007aff', label: 'iOS 淺色' },
  { id: 'material', dot: '#6750a4', label: 'Android Material You' },
  { id: 'muji', dot: '#7f0019', label: '無印簡約' },
  { id: 'iosdark', dot: '#000000', label: 'iOS 深色' }
];

export const VALID_THEMES: readonly ThemeId[] = ['ios', 'material', 'iosdark', 'paper', 'muji'];

export const SETTINGS_COLS_FULL = 'dead_hours,total_salary,dead_u,salary_u,updated_at';
export const SETTINGS_COLS_BASE = 'dead_hours,total_salary,updated_at';
