import type { RealtimeChannel, User } from '@supabase/supabase-js';
import {
  balancesBeforeDate,
  childcarePeriod,
  childcareStatusText,
  childcareUsage,
  cleanRow,
  cleanVlObj,
  cloudFieldTime,
  computeMonthFull,
  computePriorMonthContext,
  computeToPartFromInput,
  computeVlSummary,
  currentMonthYM,
  daySigKey,
  daysInMonth,
  isMissingColumnError,
  isValidYMD,
  layerAllMonths,
  legacyLocalFieldWins,
  localVlHasData,
  mergeAllMonthRows,
  mergeMonthRows,
  mergePendingBackup,
  normTimeStr,
  parseTime,
  rowHasData,
  rowSig,
  shiftYM,
  shouldUpsertDayRow,
  todayYMD
} from '../lib/calc';
import {
  CFG,
  SETTINGS_COLS_BASE,
  SETTINGS_COLS_FULL,
  THEME_META_COLORS,
  VALID_THEMES,
  YM_RE
} from '../lib/constants';
import { buildExportCSV, parseImportCSV, triggerCsvDownload } from '../lib/csv';
import { translateText } from '../lib/i18n';
import { getAlmanacInfo, loadLunar } from '../lib/lunar';
import { lsDel, lsGet, lsKeys, lsSet } from '../lib/storage';
import {
  authRedirectUrl,
  getSupabaseSync,
  hasStoredSupabaseSession,
  isSupabaseConfigured,
  loadSupabase
} from '../lib/supabase';
import type {
  AlmanacInfo,
  ComputedDay,
  DayPart,
  DayRow,
  DayType,
  DeductMode,
  Lang,
  MonthBackup,
  MonthComputed,
  MonthRecord,
  PendingStash,
  PriorMonthContext,
  StoredMonthRow,
  TabId,
  ThemeId,
  VlSettings,
  VlSummary
} from '../lib/types';

function readInitialTheme(): ThemeId {
  const saved = lsGet('lsa_theme', '');
  return VALID_THEMES.includes(saved as ThemeId) ? (saved as ThemeId) : 'ios';
}

function readInitialLang(): Lang {
  return lsGet('lsa_lang', 'zh') === 'en' ? 'en' : 'zh';
}

function readInitialVl(): VlSettings {
  try {
    return cleanVlObj(JSON.parse(lsGet('lsa_vl', '{}') || '{}'));
  } catch {
    return {};
  }
}

export class AppStore {
  // === Core UI & preference state ===
  lang = $state<Lang>(readInitialLang());
  theme = $state<ThemeId>(readInitialTheme());
  activeTab = $state<TabId | null>(null);
  themeMenuOpen = $state(false);
  csvMenuOpen = $state(false);

  // === Date / Month / Schedule state ===
  activeMonth = $state<string>(currentMonthYM());
  selectedDate = $state<string>(todayYMD());
  rows = $state<DayRow[]>([]);
  retainHours = $state<number>(0);
  retainU = $state<number>(0);

  // === Settings & Prefs ===
  deadHours = $state<number>(Math.max(0, parseFloat(lsGet('lsa_dead_hours', '0')) || 0));
  totalSalary = $state<number>(Math.max(0, parseFloat(lsGet('lsa_total_salary', '0')) || 0));
  deadU = $state<number>(parseInt(lsGet('lsa_dead_u', '0'), 10) || 0);
  salaryU = $state<number>(parseInt(lsGet('lsa_salary_u', '0'), 10) || 0);
  settingsDirty = $state<boolean>(lsGet('lsa_settings_dirty', '') === '1');
  setupDone = $state<boolean>(!!lsGet('lsa_setup_done', ''));
  setupUnlocked = $state<boolean>(false);

  vl = $state<VlSettings>(readInitialVl());
  vlU = $state<number>(parseInt(lsGet('lsa_vl_u', '0'), 10) || 0);
  childDob = $state<string>(lsGet('lsa_child_dob', ''));
  childDobU = $state<number>(parseInt(lsGet('lsa_child_dob_u', '0'), 10) || 0);
  prefsDirty = $state<boolean>(lsGet('lsa_prefs_dirty', '') === '1');

  // === Cross-month & sync state ===
  prevMonthsData = $state<MonthRecord[]>([]);
  prevLoaded = $state<boolean>(false);
  dirtyMonths = $state<Record<string, boolean>>({});
  nonActiveBackupRev = $state<number>(0);

  currentUser = $state<User | null>(null);
  syncStatus = $state<string>('');
  saveRunning = $state<boolean>(false);
  lastSavedAt = $state<number>(0);
  saveToastVisible = $state<boolean>(false);
  nowTick = $state<number>(Date.now());
  todayStr = $state<string>(todayYMD());

  // === Modals & transient editor UI ===
  tutorialOpen = $state<boolean>(false);
  setupDialogOpen = $state<boolean>(false);
  calDialogOpen = $state<boolean>(false);
  claimDate = $state<string | null>(null);
  clearMonthYm = $state<string | null>(null);
  toFullDate = $state<string | null>(null);
  toFullShortText = $state<string>('');
  vlPickerDate = $state<string | null>(null);
  importDialogOpen = $state<boolean>(false);
  quickEditOpen = $state<boolean>(false);
  showMobileBreak = $state<boolean>(false);
  leaveOpen = $state<boolean>(false);
  leaveType = $state<DayType | null>(null);
  lunarLoaded = $state<boolean>(false);

  // === Derived computations (single-pass, memoized by Svelte 5) ===
  nonActiveLocalList = $derived.by((): MonthRecord[] => {
    void this.nonActiveBackupRev;
    const active = this.activeMonth;
    return Object.values(this._backupCache).filter((m) => m.month !== active);
  });

  nonActiveMonths = $derived<MonthRecord[]>(
    layerAllMonths(
      this.nonActiveLocalList,
      this.prevMonthsData.filter((m) => m.month !== this.activeMonth),
      this.dirtyMonths
    )
  );

  priorContext = $derived<PriorMonthContext>(
    computePriorMonthContext(this.activeMonth, this.deadHours, this.nonActiveMonths)
  );

  mergedAllRows = $derived<DayRow[]>(mergeAllMonthRows(this.nonActiveMonths, this.rows));

  monthComputed = $derived<MonthComputed>(
    computeMonthFull(
      this.rows,
      this.activeMonth,
      this.deadHours,
      this.retainHours,
      this.totalSalary,
      this.nonActiveMonths,
      this.priorContext
    )
  );

  selectedDay = $derived<ComputedDay | null>(
    this.monthComputed.days.find((d) => d.r.date === this.selectedDate) ?? null
  );

  vlSummary = $derived<VlSummary>(
    computeVlSummary(this.vl, this.mergedAllRows, this.todayStr)
  );

  mobileMetrics = $derived.by(() => {
    const meal = this.monthComputed.lsa.mealAmount;
    const live = this.monthComputed.ot.payLive;
    const otPay = this.monthComputed.ot.otPay;
    const pay = otPay + meal + (this.totalSalary || 0);
    const day = this.selectedDay;
    const dayAmt = day
      ? Math.round(
          (day.otH * (this.totalSalary || 0)) / CFG.otDivisor +
            (day.lsa ? ((day.count ?? 0) <= 10 ? CFG.mealFull : CFG.mealHalf) : 0)
        )
      : 0;
    return {
      pay,
      otPay,
      meal,
      live,
      dayAmt
    };
  });

  almanac = $derived<AlmanacInfo | null>(
    this.lunarLoaded ? getAlmanacInfo(this.selectedDate) : null
  );

  isLocalDirty = $derived<boolean>(!!this.dirtyMonths[this.activeMonth]);
  anyMonthDirty = $derived<boolean>(Object.keys(this.dirtyMonths).some((k) => this.dirtyMonths[k]));
  isSyncBusyOrDirty = $derived<boolean>(
    this.saveRunning || this.isLocalDirty || this.settingsDirty || this.prefsDirty
  );

  // === Internal non-reactive sync coordination ===
  private _initialized = false;
  private _authInitPromise: Promise<void> | null = null;
  private _backupCache: Record<string, MonthRecord> = Object.create(null);
  private _buildSeq = 0;
  private _manualSignOut = false;
  private _saveEditGen = 0;
  private _saveTimer: ReturnType<typeof setTimeout> | null = null;
  private _settingsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private _prefsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private _saveToastTimer: ReturnType<typeof setTimeout> | null = null;
  private _rtTimer: ReturnType<typeof setTimeout> | null = null;
  private _pollInterval: ReturnType<typeof setInterval> | null = null;
  private _saveMarkInterval: ReturnType<typeof setInterval> | null = null;
  private _setupTimer: ReturnType<typeof setInterval> | null = null;
  private _channel: RealtimeChannel | null = null;
  private _authUnsub: (() => void) | null = null;
  private _settingsColsMissing = false;
  private _settingsSaveRunning = false;
  private _settingsSaveQueued = false;
  private _settingsSaveWaiters: Array<(ok: boolean) => void> = [];
  private _prefsSaveRunning = false;
  private _prefsSaveQueued = false;
  private _prefsSaveWaiters: Array<(ok: boolean) => void> = [];
  private _saveQueue: Array<{ ym: string; uid: string; resolvers: Array<(ok: boolean) => void> }> = [];
  private _syncedDaySigs: Record<string, string | undefined> = Object.create(null);
  private _lastSelfWriteAt = 0;
  private _prevSig: string | null = null;
  private _setSig: string | null = null;
  private _prefsSig: string | null = null;
  private _missingUploadedFor: string | null = null;
  private _clearMonthOpener: HTMLElement | null = null;
  private _windowCleanup: Array<() => void> = [];

  private hydrateBackupCache(): void {
    const cache: Record<string, MonthRecord> = Object.create(null);
    for (const k of lsKeys()) {
      if (!k.startsWith('lsa_backup_') || !YM_RE.test(k.slice(11))) continue;
      const ym = k.slice(11);
      try {
        const bk = JSON.parse(lsGet(k, 'null') || 'null') as Partial<MonthBackup> | null;
        if (bk && Array.isArray(bk.rows)) {
          cache[ym] = {
            month: ym,
            rows: [...bk.rows, { date: '_meta', retain: bk.retain || 0, u: bk.retainU || 0 }]
          };
        }
      } catch {
        // ignore corrupt local backup
      }
    }
    this._backupCache = cache;
    this.nonActiveBackupRev++;
  }

  tr(text: string): string {
    return translateText(text, this.lang);
  }

  init(): void {
    if (this._initialized) return;
    this._initialized = true;

    this.applyThemeToDom(this.theme);
    this.applyLangToDom(this.lang);
    this.hydrateBackupCache();

    const now = new Date();
    const ym = currentMonthYM(now);
    const today = todayYMD(now);
    this.todayStr = today;
    this.activeMonth = ym;
    this.selectedDate = today;
    this.rows = daysInMonth(ym);
    this.retainHours = 0;
    this.retainU = 0;
    this.applyLocalBackup(ym);

    // Non-blocking lunar.js load after first paint
    void loadLunar().then((lib) => {
      if (lib) this.lunarLoaded = true;
    });

    if (!lsGet('lsa_tutorial_seen', '')) {
      this.tutorialOpen = true;
    }

    setTimeout(() => this.maybeShowSetup(), 800);
    this._setupTimer = setInterval(() => this.maybeShowSetup(), 3000);
    this._saveMarkInterval = setInterval(() => {
      this.nowTick = Date.now();
    }, 30000);
    this._pollInterval = setInterval(() => this.refreshCloud(), 20000);

    const onVis = () => {
      if (!document.hidden) {
        this.todayStr = todayYMD();
        this.refreshCloud();
      }
    };
    const onFocus = () => this.refreshCloud();
    const onOnline = () => {
      this.ensureRealtimeChannel();
      this.refreshCloud();
    };
    const onOffline = () => {
      if (this.currentUser) {
        this.syncStatus = '離線模式，修改已暫存本機';
      }
    };
    const onDocClick = () => {
      this.themeMenuOpen = false;
      this.csvMenuOpen = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (this.clearMonthYm !== null) {
          e.preventDefault();
          this.cancelClearMonth();
        } else if (this.themeMenuOpen || this.csvMenuOpen) {
          this.themeMenuOpen = false;
          this.csvMenuOpen = false;
        }
        return;
      }
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        if (document.querySelector('dialog[open]') || document.querySelector('.overlay-backdrop')) return;
        const active = document.activeElement;
        if (active && active.closest('input, textarea, select, [contenteditable]')) return;
        e.preventDefault();
        void this.stepDay(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    this._windowCleanup.push(() => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    });

    // Scroll to active day card on desktop returning visits
    if (lsGet('lsa_tutorial_seen', '') && window.innerWidth > 700) {
      setTimeout(() => {
        const card = document.getElementById('todayCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 500);
    }

    if (isSupabaseConfigured && hasStoredSupabaseSession()) {
      void this.ensureAuthInitialized();
    }
  }

  destroy(): void {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (this._settingsRetryTimer) {
      clearTimeout(this._settingsRetryTimer);
      this._settingsRetryTimer = null;
    }
    if (this._prefsRetryTimer) {
      clearTimeout(this._prefsRetryTimer);
      this._prefsRetryTimer = null;
    }
    if (this._saveToastTimer) {
      clearTimeout(this._saveToastTimer);
      this._saveToastTimer = null;
    }
    if (this._rtTimer) {
      clearTimeout(this._rtTimer);
      this._rtTimer = null;
    }
    if (this._pollInterval) clearInterval(this._pollInterval);
    if (this._saveMarkInterval) clearInterval(this._saveMarkInterval);
    if (this._setupTimer) clearInterval(this._setupTimer);
    if (this._authUnsub) this._authUnsub();
    const sb = getSupabaseSync();
    if (this._channel && sb) {
      void sb.removeChannel(this._channel);
      this._channel = null;
    }
    this._windowCleanup.forEach((fn) => fn());
    this._windowCleanup = [];
  }

  // === Theme / Language / Tabs ===
  applyThemeToDom(t: ThemeId): void {
    if (typeof document === 'undefined') return;
    document.body.dataset.theme = t;
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', THEME_META_COLORS[t] || '#2563eb');
    const sbMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (sbMeta) sbMeta.setAttribute('content', t === 'iosdark' ? 'black-translucent' : 'default');
  }

  setTheme(t: ThemeId): void {
    this.theme = t;
    lsSet('lsa_theme', t);
    this.applyThemeToDom(t);
    this.themeMenuOpen = false;
  }

  applyLangToDom(l: Lang): void {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = l === 'en' ? 'en' : 'zh-HK';
    document.title = l === 'en' ? '🍱 Calculator' : '🍱 計算器';
  }

  toggleLang(): void {
    this.lang = this.lang === 'en' ? 'zh' : 'en';
    lsSet('lsa_lang', this.lang);
    this.applyLangToDom(this.lang);
  }

  setTab(tab: TabId | null, allowToggleClose = true): void {
    if (allowToggleClose && tab !== null && this.activeTab === tab) {
      this.activeTab = null;
    } else {
      this.activeTab = tab;
    }
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('vl-mode', this.activeTab === 'vl');
    }
  }

  toggleQuickEdit(): void {
    this.quickEditOpen = !this.quickEditOpen;
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('qe-open', this.quickEditOpen);
    }
  }

  // === Tutorial & First-time setup ===
  closeTutorial(): void {
    this.tutorialOpen = false;
    lsSet('lsa_tutorial_seen', '1');
    setTimeout(() => this.maybeShowSetup(), 200);
  }

  maybeShowSetup(): void {
    if (this.setupDone || lsGet('lsa_setup_done', '')) {
      this.setupDone = true;
      if (this._setupTimer) {
        clearInterval(this._setupTimer);
        this._setupTimer = null;
      }
      return;
    }
    if (this.totalSalary > 0 || parseFloat(lsGet('lsa_salary', '0')) > 0) {
      this.setupDone = true;
      lsSet('lsa_setup_done', '1');
      if (this._setupTimer) {
        clearInterval(this._setupTimer);
        this._setupTimer = null;
      }
      return;
    }
    if (!lsGet('lsa_tutorial_seen', '')) return;
    if (!this.setupDialogOpen) this.setupDialogOpen = true;
  }

  saveSetup(salaryRaw: string | number, deadRaw: string | number): boolean {
    const sal = Math.max(0, parseFloat(String(salaryRaw)) || 0);
    const dead = Math.max(0, parseFloat(String(deadRaw)) || 0);
    if (sal <= 0) {
      alert(this.tr('請填寫基本月薪'));
      return false;
    }
    const now = Date.now();
    this.totalSalary = sal;
    this.salaryU = now;
    this.deadHours = dead;
    this.deadU = now;
    this.settingsDirty = true;
    this.setupDone = true;
    this.setupUnlocked = false;
    lsSet('lsa_total_salary', String(sal));
    lsSet('lsa_salary_u', String(now));
    lsSet('lsa_dead_hours', String(dead));
    lsSet('lsa_dead_u', String(now));
    lsSet('lsa_settings_dirty', '1');
    lsSet('lsa_setup_done', '1');
    if (this._setupTimer) {
      clearInterval(this._setupTimer);
      this._setupTimer = null;
    }
    this.setupDialogOpen = false;
    void this.saveSettingsToCloud();
    return true;
  }

  // === Local backups & dirty tracking ===
  private markMonthDirty(ym: string): void {
    if (!ym) return;
    this.dirtyMonths = { ...this.dirtyMonths, [ym]: true };
  }

  private clearMonthDirty(ym: string): void {
    if (!ym || !this.dirtyMonths[ym]) return;
    const next = { ...this.dirtyMonths };
    delete next[ym];
    this.dirtyMonths = next;
  }

  private persistCurrentBackup(): void {
    const ym = this.activeMonth;
    const payload: MonthBackup = {
      rows: this.rows.map((r) => ({ ...r })),
      retain: this.retainHours,
      retainU: this.retainU,
      at: Date.now()
    };
    lsSet(`lsa_backup_${ym}`, JSON.stringify(payload));
    this._backupCache[ym] = {
      month: ym,
      rows: [...payload.rows, { date: '_meta', retain: payload.retain, u: payload.retainU }]
    };
  }

  private applyLocalBackup(ym: string): void {
    try {
      const bk = JSON.parse(lsGet(`lsa_backup_${ym}`, 'null') || 'null') as Partial<MonthBackup> | null;
      if (bk && Array.isArray(bk.rows)) {
        const bkAt = isFinite(Number(bk.at)) && Number(bk.at) > 0 ? Math.floor(Number(bk.at)) : 0;
        const map = Object.fromEntries(bk.rows.filter((r) => r && r.date).map((r) => [r.date, r]));
        this.rows = this.rows.map((r) => {
          const hit = map[r.date];
          if (!hit) return r;
          const merged: DayRow = { ...r, ...cleanRow(hit) };
          if (!merged.u && bkAt && rowHasData(merged)) merged.u = bkAt;
          return merged;
        });
        this.retainHours = Math.max(0, parseFloat(String(bk.retain ?? 0)) || 0);
        this.retainU = isFinite(Number(bk.retainU)) && Number(bk.retainU) > 0 ? Math.floor(Number(bk.retainU)) : 0;
      }
    } catch {
      // ignore corrupt backup
    }
  }

  private markSaved(): void {
    const now = Date.now();
    this.lastSavedAt = now;
    this.nowTick = now;
    this.saveToastVisible = true;
    if (this._saveToastTimer) {
      clearTimeout(this._saveToastTimer);
      this._saveToastTimer = null;
    }
    this._saveToastTimer = setTimeout(() => {
      this._saveToastTimer = null;
      this.saveToastVisible = false;
    }, 3000);
  }

  private commitMutation(): void {
    this.persistCurrentBackup();
    this.markSaved();
    this.scheduleSave();
  }

  // === Month navigation & day selection ===
  async buildMonth(targetYm?: string, targetDate?: string): Promise<void> {
    const seq = ++this._buildSeq;
    let ym = targetYm ?? this.activeMonth;
    if (!YM_RE.test(ym)) {
      ym = this.activeMonth || currentMonthYM();
      return;
    }

    const monthChanged = this.activeMonth !== ym;
    if (this.activeMonth && monthChanged && this.dirtyMonths[this.activeMonth] && this.currentUser) {
      const prevUid = this.currentUser.id;
      const prevYm = this.activeMonth;
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      await this.saveToCloud(prevYm);
      if (seq !== this._buildSeq) return;
      if (this.currentUser && this.currentUser.id !== prevUid) return;
    }

    this.activeMonth = ym;
    this.rows = daysInMonth(ym);
    this.retainHours = 0;
    this.retainU = 0;
    this.applyLocalBackup(ym);
    if (monthChanged) {
      this.nonActiveBackupRev++;
    }

    const today = todayYMD();
    this.todayStr = today;
    this.selectedDate =
      targetDate && targetDate.startsWith(ym) ? targetDate : today.startsWith(ym) ? today : `${ym}-01`;
    this.leaveOpen = false;
    this.leaveType = null;

    void this.loadFromCloud();
    void this.loadDaysFromCloud(ym);
  }

  selectDay(date: string, scroll = true): void {
    this.selectedDate = date;
    this.leaveOpen = false;
    this.leaveType = null;
    this.calDialogOpen = false;
    if (scroll) {
      setTimeout(() => {
        const card = document.getElementById('todayCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    }
  }

  async stepDay(delta: number): Promise<void> {
    const d = new Date(`${this.selectedDate}T12:00:00`);
    d.setDate(d.getDate() + delta);
    const ds = d.toLocaleDateString('en-CA');
    const ym = ds.slice(0, 7);
    if (ym !== this.activeMonth) {
      await this.buildMonth(ym, ds);
    } else {
      this.selectDay(ds, false);
    }
  }

  async goToday(): Promise<void> {
    const t = todayYMD();
    this.todayStr = t;
    const ym = t.slice(0, 7);
    if (ym !== this.activeMonth) {
      await this.buildMonth(ym, t);
      setTimeout(() => {
        const card = document.getElementById('todayCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    } else {
      this.selectDay(t, true);
    }
  }

  // === Day mutations ===
  private updateRow(date: string, updater: (r: DayRow) => void): boolean {
    const idx = this.rows.findIndex((x) => x.date === date);
    if (idx < 0) return false;
    const copy: DayRow = { ...this.rows[idx] };
    const before = rowSig(copy);
    updater(copy);
    if (rowSig(copy) === before) return false;
    copy.u = Date.now();
    this.rows[idx] = copy;
    this.commitMutation();
    return true;
  }

  setStart(date: string, val: string): void {
    const nv = normTimeStr(val);
    if (!nv) return;
    this.updateRow(date, (r) => {
      r.in = nv;
    });
  }

  setEnd(date: string, val: string): void {
    const nv = normTimeStr(val);
    if (!nv) return;
    this.updateRow(date, (r) => {
      r.out = nv;
    });
  }

  editTime(date: string, field: 'in' | 'out', val: string): void {
    const trimmed = val.trim();
    this.updateRow(date, (r) => {
      if (trimmed === '') {
        r[field] = '';
        return;
      }
      const parsed = parseTime(trimmed);
      if (parsed !== null) {
        r[field] = String(Math.floor(parsed / 60)).padStart(2, '0') + String(parsed % 60).padStart(2, '0');
      }
    });
  }

  setTake(date: string, val: string): void {
    const trimmed = val.trim();
    const v = parseFloat(trimmed);
    this.updateRow(date, (r) => {
      r.take = trimmed === '' || !isFinite(v) || v <= 0 ? '' : String(v);
    });
  }

  setDayType(date: string, type: DayType): void {
    this.updateRow(date, (r) => {
      if (r.part === 'custom') r.take = '';
      r.type = type;
      r.part = '';
      if (type === 'work') {
        r.deductFrom = 'both';
        this.leaveOpen = false;
      }
    });
  }

  toggleLeave(): void {
    this.leaveOpen = !this.leaveOpen;
    if (!this.leaveOpen) this.leaveType = null;
  }

  chooseLeaveType(date: string, type: DayType): void {
    this.leaveType = type;
    if (type === 'VL') {
      this.vlPickerDate = date;
      return;
    }
    if (type === 'CC') {
      this.setChildcare(date);
    }
  }

  setLeave(date: string, type: DayType, part: DayPart = ''): void {
    this.updateRow(date, (r) => {
      if (!(type === 'TO' && r.type === 'TO' && r.part === part)) r.take = '';
      if (!(type === 'TO' && !part)) r.deductFrom = 'both';
      r.type = type;
      r.part = part;
    });
  }

  setMTCustom(date: string, rawHours: string): boolean {
    const v = parseFloat(rawHours);
    if (!(v > 0)) {
      alert(this.tr('入時數'));
      return false;
    }
    this.updateRow(date, (r) => {
      r.type = 'MT';
      r.part = 'custom';
      r.take = String(v);
      r.deductFrom = 'both';
    });
    return true;
  }

  confirmTOPart(date: string, takeInput: string, clockInput: string): boolean {
    const row = this.rows.find((x) => x.date === date);
    if (!row) return false;
    const res = computeToPartFromInput(row, takeInput, clockInput);
    if (!res.ok) {
      alert(this.tr(res.message));
      return false;
    }
    this.updateRow(date, (r) => {
      if (res.nextIn) r.in = res.nextIn;
      if (res.nextOut) r.out = res.nextOut;
      r.take = res.take;
      r.deductFrom = r.deductFrom || 'both';
    });
    return true;
  }

  openTOFull(date: string): void {
    this.toFullDate = date;
    const b = balancesBeforeDate(date, this.rows, this.activeMonth, this.deadHours, this.nonActiveMonths, this.priorContext);
    const tot = b.dead + b.live;
    if (tot < CFG.standardDay) {
      const sh = Math.round((CFG.standardDay - tot) * 60);
      this.toFullShortText = `餘額不足，欠 ${Math.floor(sh / 60)} 小時 ${sh % 60} 分`;
    } else {
      this.toFullShortText = '';
    }
  }

  closeTOFull(): void {
    this.toFullDate = null;
    this.toFullShortText = '';
  }

  confirmTOFull(mode: 'dead' | 'live'): void {
    const date = this.toFullDate;
    if (!date) return;
    const b = balancesBeforeDate(date, this.rows, this.activeMonth, this.deadHours, this.nonActiveMonths, this.priorContext);
    const tot = Math.round((b.dead + b.live) * 100) / 100;
    if (tot < CFG.standardDay) {
      const sh = Math.round((CFG.standardDay - tot) * 60);
      this.toFullShortText = `餘額不足，欠 ${Math.floor(sh / 60)} 小時 ${sh % 60} 分`;
      return;
    }
    let finalMode: DeductMode = mode;
    if (mode === 'live' && b.live < CFG.standardDay) {
      const short = Math.round((CFG.standardDay - b.live) * 100) / 100;
      const ok = confirm(
        this.tr(
          `當月活期餘額（生鐘）只有 ${b.live} 小時，不足扣 TO 全日 9小時36分。\n是否同意先扣完生鐘，再用固定超時時數補扣不足的 ${short} 小時？\n（取消＝唔提交，可改揀其他扣減方式）`
        )
      );
      if (!ok) return;
      finalMode = 'live-first';
    }
    this.updateRow(date, (r) => {
      r.type = 'TO';
      r.part = '';
      r.take = '';
      r.deductFrom = finalMode;
    });
    this.closeTOFull();
  }

  confirmVLRange(start: string, startPart: DayPart, end: string | null, endPart: DayPart): void {
    if (!start) return;
    const finalEnd = end || start;
    const now = Date.now();
    this.rows = this.rows.map((r) => {
      if (r.date < start || r.date > finalEnd) return r;
      const part: DayPart =
        r.date === start && r.date === finalEnd
          ? startPart
          : r.date === start
            ? startPart
            : r.date === finalEnd
              ? endPart
              : '';
      return {
        ...r,
        type: 'VL',
        take: '',
        deductFrom: 'both',
        part,
        in: part ? r.in : '',
        out: part ? r.out : '',
        u: now
      };
    });
    this.vlPickerDate = null;
    this.leaveType = null;
    this.leaveOpen = false;
    this.commitMutation();
  }

  closeVlPicker(): void {
    this.vlPickerDate = null;
    this.leaveType = null;
  }

  getChildcareStatus(dateStr?: string): string {
    void dateStr;
    return childcareStatusText(
      this.childDob,
      this.mergedAllRows,
      this.lang,
      !!this.currentUser && !this.prevLoaded
    );
  }

  editChildDob(): void {
    const dob = prompt(this.tr('修改子女出生日期（YYYY-MM-DD）'), this.childDob);
    if (!dob) return;
    if (!isValidYMD(dob)) {
      alert(this.tr('出生日期格式唔啱'));
      return;
    }
    this.childDob = dob;
    lsSet('lsa_child_dob', dob);
    this.markChildDobDirty();
  }

  setChildcare(date: string): void {
    let dob = this.childDob;
    if (!dob) {
      const entered = prompt(this.tr('首次育兒假：輸入子女出生日期（YYYY-MM-DD）'), '');
      if (!entered) return;
      if (!isValidYMD(entered)) {
        alert(this.tr('出生日期格式唔啱'));
        return;
      }
      dob = entered;
      this.childDob = dob;
      lsSet('lsa_child_dob', dob);
      this.markChildDobDirty();
    }
    const row = this.rows.find((x) => x.date === date);
    if (!row) return;
    if (row.type !== 'CC') {
      const p = childcarePeriod(dob, date);
      const u = childcareUsage(dob, this.mergedAllRows, date);
      if (p < 0 || p >= 3) {
        alert(
          `${this.tr('育兒假只限子女0至3歲期間，本日不在週期內，已阻擋。')}\n${this.getChildcareStatus(date)}`
        );
        return;
      }
      if (u.used[p] >= 3) {
        alert(
          `${this.tr(`本週期（${p}–${p + 1}歲）已用滿3天，不可跨週期累積，已阻擋。`)}\n${this.getChildcareStatus(date)}`
        );
        return;
      }
      if (u.total >= 9) {
        alert(this.tr('育兒假總上限9天已用滿，已阻擋。'));
        return;
      }
    }
    this.updateRow(date, (r) => {
      r.type = 'CC';
      r.part = '';
      r.take = '';
      r.in = '';
      r.out = '';
      r.deductFrom = 'both';
    });
    this.leaveType = null;
  }

  clearDay(date: string): void {
    this.updateRow(date, (r) => {
      r.in = '';
      r.out = '';
      r.type = 'work';
      r.take = '';
      r.part = '';
      r.deductFrom = 'both';
      r.overseas = 0;
    });
  }

  openClearMonthConfirm(): void {
    this._clearMonthOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.clearMonthYm = this.activeMonth;
  }

  cancelClearMonth(): void {
    if (this.clearMonthYm === null) return;
    this.clearMonthYm = null;
    const opener = this._clearMonthOpener;
    this._clearMonthOpener = null;
    setTimeout(() => opener?.focus?.(), 0);
  }

  confirmClearMonth(): void {
    const ym = this.clearMonthYm;
    this.cancelClearMonth();
    if (!ym || ym !== this.activeMonth) return;
    const now = Date.now();
    this.rows = this.rows.map((r) => ({
      ...r,
      in: '',
      out: '',
      take: '',
      type: 'work',
      part: '',
      deductFrom: 'both',
      overseas: 0,
      u: now
    }));
    this.retainHours = 0;
    this.retainU = now;
    this.commitMutation();
  }

  quickSet(field: 'in' | 'out', val: string): void {
    const nv = normTimeStr(val);
    if (!nv) return;
    this.updateRow(this.selectedDate, (r) => {
      r[field] = nv;
      if (r.type !== 'work') {
        r.type = 'work';
        r.part = '';
        r.deductFrom = 'both';
      }
    });
  }

  quickLeave(type: 'TO' | 'VL' | 'work'): void {
    if (type === 'TO') {
      this.openTOFull(this.selectedDate);
      return;
    }
    if (type === 'VL') {
      this.updateRow(this.selectedDate, (r) => {
        r.type = 'VL';
        r.part = '';
        r.take = '';
        r.in = '';
        r.out = '';
        r.deductFrom = 'both';
      });
      return;
    }
    this.setDayType(this.selectedDate, 'work');
  }

  // === OT / Dead / Salary / VL settings ===
  onRetainChange(val: string | number): void {
    this.retainHours = Math.max(0, parseFloat(String(val)) || 0);
    this.retainU = Date.now();
    this.commitMutation();
  }

  onDeadChange(val: string | number): void {
    this.deadHours = Math.max(0, parseFloat(String(val)) || 0);
    this.deadU = Date.now();
    this.settingsDirty = true;
    lsSet('lsa_dead_hours', String(this.deadHours));
    lsSet('lsa_dead_u', String(this.deadU));
    lsSet('lsa_settings_dirty', '1');
    void this.saveSettingsToCloud();
  }

  onSalaryChange(val: string | number): void {
    this.totalSalary = Math.max(0, parseFloat(String(val)) || 0);
    this.salaryU = Date.now();
    this.settingsDirty = true;
    lsSet('lsa_total_salary', String(this.totalSalary));
    lsSet('lsa_salary_u', String(this.salaryU));
    lsSet('lsa_settings_dirty', '1');
    void this.saveSettingsToCloud();
  }

  saveVlSettings(next: { start: string; base: string | number; yearly: string | number; cap: string | number }): void {
    const cleaned = cleanVlObj({
      start: next.start,
      base: parseFloat(String(next.base)) || 0,
      yearly: parseFloat(String(next.yearly)) || 22,
      cap: parseFloat(String(next.cap)) || 66,
      overseasPeriods: this.vl.overseasPeriods || []
    });
    this.vl = cleaned;
    lsSet('lsa_vl', JSON.stringify(cleaned));
    this.markVlDirty();
  }

  addOverseas(from: string, to: string): boolean {
    if (!from || !to || to < from) {
      alert(this.tr('請入正確海外課程開始同結束日期'));
      return false;
    }
    const periods = [...(this.vl.overseasPeriods || []), { from, to }];
    const cleaned = cleanVlObj({ ...this.vl, overseasPeriods: periods });
    this.vl = cleaned;
    lsSet('lsa_vl', JSON.stringify(cleaned));
    this.markVlDirty();
    return true;
  }

  delOverseas(index: number): void {
    const periods = [...(this.vl.overseasPeriods || [])];
    periods.splice(index, 1);
    const cleaned = cleanVlObj({ ...this.vl, overseasPeriods: periods });
    this.vl = cleaned;
    lsSet('lsa_vl', JSON.stringify(cleaned));
    this.markVlDirty();
  }

  private markVlDirty(): void {
    this.vlU = Date.now();
    this.prefsDirty = true;
    lsSet('lsa_vl_u', String(this.vlU));
    lsSet('lsa_prefs_dirty', '1');
    void this.savePrefsToCloud();
  }

  private markChildDobDirty(): void {
    this.childDobU = Date.now();
    this.prefsDirty = true;
    lsSet('lsa_child_dob_u', String(this.childDobU));
    lsSet('lsa_prefs_dirty', '1');
    void this.savePrefsToCloud();
  }

  // === CSV ===
  exportCSV(): void {
    const content = buildExportCSV(this.monthComputed.days, this.lang);
    triggerCsvDownload(content, `LSA_${this.activeMonth || '2026-12'}.csv`);
  }

  async importCSVText(rawText: string): Promise<void> {
    try {
      const { byMonth, months } = parseImportCSV(rawText, Date.now());
      const target = prompt(this.tr('匯入到邊個月？(YYYY-MM)'), months[0]);
      if (!target) return;
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(target)) {
        alert('YYYY-MM');
        return;
      }
      const offset =
        +target.slice(0, 4) * 12 +
        +target.slice(5, 7) -
        (+months[0].slice(0, 4) * 12 + +months[0].slice(5, 7));
      let applied = 0;
      let skipped = 0;

      for (const srcYm of months) {
        const destYm = shiftYM(srcYm, offset);
        await this.buildMonth(destYm);
        const now = Date.now();
        const updates = new Map<string, ReturnType<typeof cleanRow>>();
        for (const r of byMonth[srcYm]) {
          const destDate = `${destYm}-${r.date.slice(8)}`;
          if (this.rows.some((x) => x.date === destDate)) {
            updates.set(destDate, cleanRow(r));
            applied++;
          } else {
            skipped++;
          }
        }
        if (updates.size > 0) {
          this.rows = this.rows.map((r) => {
            const u = updates.get(r.date);
            return u ? { ...r, ...u, u: now } : r;
          });
          this.commitMutation();
        }
      }

      if (months.length > 1) {
        await this.buildMonth(target);
      }
      alert(
        `${this.tr('已匯入')} ${applied} ${this.tr('日到')} ${target}` +
          (skipped ? this.tr(`（${skipped} 日超出目標月份日數，已略過）`) : '')
      );
    } catch {
      alert(this.tr('CSV 格式唔啱'));
    }
  }

  // === Auth ===
  async signInGitHub(): Promise<void> {
    if (!isSupabaseConfigured) {
      alert(this.tr('未設定 Supabase：請先填入 SUPABASE_URL 同 SUPABASE_ANON_KEY'));
      return;
    }
    await this.ensureAuthInitialized();
    const sb = await loadSupabase();
    if (!sb) {
      alert(this.tr('未設定 Supabase：請先填入 SUPABASE_URL 同 SUPABASE_ANON_KEY'));
      return;
    }
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: authRedirectUrl() }
    });
    if (error) alert(this.tr(`登入失敗：${error.message}`));
  }

  async signUpEmail(email: string, password: string): Promise<void> {
    if (!isSupabaseConfigured) {
      alert(this.tr('未設定 Supabase'));
      return;
    }
    const em = email.trim();
    if (!em || password.length < 6) {
      alert(this.tr('請輸入電郵同最少 6 位密碼'));
      return;
    }
    await this.ensureAuthInitialized();
    const sb = await loadSupabase();
    if (!sb) {
      alert(this.tr('未設定 Supabase'));
      return;
    }
    const { data, error } = await sb.auth.signUp({
      email: em,
      password,
      options: { emailRedirectTo: authRedirectUrl() }
    });
    if (error) {
      alert(this.tr(`註冊失敗：${error.message}`));
      return;
    }
    alert(this.tr(data.session ? '註冊成功，已登入' : '註冊成功，請去電郵撳確認連結，再返嚟登入'));
  }

  async signInEmail(email: string, password: string): Promise<void> {
    if (!isSupabaseConfigured) {
      alert(this.tr('未設定 Supabase'));
      return;
    }
    const em = email.trim();
    if (!em || !password) {
      alert(this.tr('請輸入電郵同密碼'));
      return;
    }
    await this.ensureAuthInitialized();
    const sb = await loadSupabase();
    if (!sb) {
      alert(this.tr('未設定 Supabase'));
      return;
    }
    const { error } = await sb.auth.signInWithPassword({ email: em, password });
    if (error) alert(this.tr(`登入失敗：${error.message}`));
  }

  async signOut(): Promise<void> {
    const hasPending = () =>
      !!(
        this._saveTimer ||
        this.saveRunning ||
        this._saveQueue.length > 0 ||
        this._settingsSaveRunning ||
        this._prefsSaveRunning
      );
    if (this.currentUser && (this.isLocalDirty || this.settingsDirty || this.prefsDirty || this.anyMonthDirty || hasPending())) {
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      if (this._settingsRetryTimer) {
        clearTimeout(this._settingsRetryTimer);
        this._settingsRetryTimer = null;
      }
      if (this._prefsRetryTimer) {
        clearTimeout(this._prefsRetryTimer);
        this._prefsRetryTimer = null;
      }
      let ok = true;
      for (let round = 0; round < 5; round++) {
        if (!this.currentUser) break;
        if (this.isLocalDirty || this.anyMonthDirty || this.saveRunning || this._saveQueue.length > 0) {
          const months = new Set([this.activeMonth, ...Object.keys(this.dirtyMonths)]);
          for (const ym of months) {
            if (this.dirtyMonths[ym] || ym === this.activeMonth) {
              ok = (await this.saveToCloud(ym)) && ok;
            }
          }
        }
        if (this.settingsDirty || this._settingsSaveRunning) {
          ok = (await this.saveSettingsToCloud()) && ok;
        }
        if (this.prefsDirty || this._prefsSaveRunning) {
          ok = (await this.savePrefsToCloud()) && ok;
        }
        if (this._saveTimer) {
          clearTimeout(this._saveTimer);
          this._saveTimer = null;
          if (this.currentUser && (this.isLocalDirty || this.anyMonthDirty)) {
            const months = new Set([this.activeMonth, ...Object.keys(this.dirtyMonths)]);
            for (const ym of months) {
              if (this.dirtyMonths[ym] || ym === this.activeMonth) {
                ok = (await this.saveToCloud(ym)) && ok;
              }
            }
          }
        }
        if (!ok) break;
        if (!(this.isLocalDirty || this.settingsDirty || this.prefsDirty || this.anyMonthDirty || this._saveTimer)) break;
      }
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      const unsynced = !ok || this.isLocalDirty || this.settingsDirty || this.prefsDirty || this.anyMonthDirty;
      if (unsynced && !confirm(this.tr('有改動未能同步，登出會遺失。仍然登出？'))) {
        if (this.currentUser && (this.isLocalDirty || this.anyMonthDirty)) this.scheduleSave();
        return;
      }
    }
    this._manualSignOut = true;
    try {
      const sb = getSupabaseSync();
      if (sb) await sb.auth.signOut();
    } finally {
      setTimeout(() => {
        this._manualSignOut = false;
      }, 1000);
    }
  }

  ensureAuthInitialized(): Promise<void> {
    if (!isSupabaseConfigured) return Promise.resolve();
    if (!this._authInitPromise) {
      this._authInitPromise = this.initAuth();
    }
    return this._authInitPromise;
  }

  private async initAuth(): Promise<void> {
    const sb = await loadSupabase();
    if (!sb) {
      this._authInitPromise = null;
      return;
    }
    const { data } = await sb.auth.getSession();
    this.currentUser = data.session ? data.session.user : null;
    if (this.currentUser) {
      const restored = this.restorePendingForUser(this.currentUser.id);
      if (!(restored && this.dirtyMonths[this.activeMonth])) void this.loadFromCloud();
      void this.loadDeadFromCloud();
      void this.loadPrefsFromCloud();
      void this.loadPrevMonths();
      void this.loadDaysFromCloud(this.activeMonth);
      this.ensureRealtimeChannel();
      if (restored) {
        Object.keys(this.dirtyMonths).forEach((ym) => void this.saveToCloud(ym));
        if (this.settingsDirty) void this.saveSettingsToCloud();
        if (this.prefsDirty) void this.savePrefsToCloud();
      }
    }

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const newUser = session ? session.user : null;
      const prevId = this.currentUser?.id;
      const changed = newUser?.id !== prevId;
      const wasManual = this._manualSignOut;
      this._manualSignOut = false;
      let stashedUnsynced = false;

      if (changed) {
        if (this._saveTimer) {
          clearTimeout(this._saveTimer);
          this._saveTimer = null;
        }
        if (this._settingsRetryTimer) {
          clearTimeout(this._settingsRetryTimer);
          this._settingsRetryTimer = null;
        }
        if (this._prefsRetryTimer) {
          clearTimeout(this._prefsRetryTimer);
          this._prefsRetryTimer = null;
        }
        this._prevSig = null;
        this._setSig = null;
        this._prefsSig = null;
        this._missingUploadedFor = null;
        this._syncedDaySigs = Object.create(null);
        this.prevMonthsData = [];
        this.prevLoaded = false;

        if (this._channel) {
          void sb.removeChannel(this._channel);
          this._channel = null;
        }

        if (prevId) {
          if (!wasManual && (this.isLocalDirty || this.settingsDirty || this.prefsDirty || this.anyMonthDirty)) {
            this.stashPendingForUser(prevId);
            stashedUnsynced = true;
          }
          for (const k of lsKeys()) {
            if (
              k.startsWith('lsa_backup_') ||
              k === 'lsa_dead_hours' ||
              k === 'lsa_total_salary' ||
              k === 'lsa_dead_u' ||
              k === 'lsa_salary_u' ||
              k === 'lsa_settings_dirty' ||
              k === 'lsa_vl' ||
              k === 'lsa_vl_u' ||
              k === 'lsa_child_dob' ||
              k === 'lsa_child_dob_u' ||
              k === 'lsa_prefs_dirty' ||
              k === 'lsa_setup_done'
            ) {
              lsDel(k);
            }
          }
          this._backupCache = Object.create(null);
          this.deadHours = 0;
          this.totalSalary = 0;
          this.retainHours = 0;
          this.retainU = 0;
          this.deadU = 0;
          this.salaryU = 0;
          this.vl = {};
          this.vlU = 0;
          this.childDob = '';
          this.childDobU = 0;
          this.settingsDirty = false;
          this.prefsDirty = false;
          this.dirtyMonths = {};
          this.setupDone = false;
          this.setupUnlocked = false;
          this.rows = daysInMonth(this.activeMonth);
          this.nonActiveBackupRev++;
        }
      }

      this.currentUser = newUser;
      if (!newUser) {
        this.syncStatus = stashedUnsynced
          ? '登入狀態已失效，未同步改動已暫存於本機，重新登入後會自動同步'
          : '';
      }

      if (newUser && changed) {
        const restored = this.restorePendingForUser(newUser.id);
        setTimeout(() => {
          if (!(restored && this.dirtyMonths[this.activeMonth])) void this.loadFromCloud();
          void this.loadDeadFromCloud();
          void this.loadPrefsFromCloud();
          void this.loadPrevMonths();
          void this.loadDaysFromCloud(this.activeMonth);
          this.ensureRealtimeChannel();
          if (restored) {
            Object.keys(this.dirtyMonths).forEach((ym) => void this.saveToCloud(ym));
            if (this.settingsDirty) void this.saveSettingsToCloud();
            if (this.prefsDirty) void this.savePrefsToCloud();
          }
        }, 0);
      }
    });

    this._authUnsub = () => sub.subscription.unsubscribe();
  }

  private stashPendingForUser(uid: string): void {
    try {
      const months: Record<string, MonthBackup> = {};
      for (const k of lsKeys()) {
        if (!k.startsWith('lsa_backup_') || !YM_RE.test(k.slice(11))) continue;
        const bk = JSON.parse(lsGet(k, 'null') || 'null') as MonthBackup | null;
        if (bk && Array.isArray(bk.rows)) months[k.slice(11)] = bk;
      }
      months[this.activeMonth] = {
        rows: this.rows.map((r) => ({ ...r })),
        retain: this.retainHours,
        retainU: this.retainU,
        at: Date.now()
      };
      const payload: PendingStash = {
        months,
        dirtyMonths: { ...this.dirtyMonths, [this.activeMonth]: true },
        deadHours: this.deadHours,
        deadU: this.deadU,
        totalSalary: this.totalSalary,
        salaryU: this.salaryU,
        settingsDirty: this.settingsDirty,
        vl: cleanVlObj(this.vl),
        vlU: this.vlU,
        childDob: this.childDob,
        childDobU: this.childDobU,
        prefsDirty: this.prefsDirty,
        localDirty: this.isLocalDirty || this.anyMonthDirty,
        savedAt: Date.now()
      };
      lsSet(`lsa_pending_${uid}`, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  private restorePendingForUser(uid: string): boolean {
    try {
      const raw = lsGet(`lsa_pending_${uid}`, '');
      if (!raw) return false;
      const p = JSON.parse(raw) as PendingStash | null;
      lsDel(`lsa_pending_${uid}`);
      if (!p) return false;

      if (p.months) {
        for (const [ym, bk] of Object.entries(p.months)) {
          if (!YM_RE.test(ym) || !bk || !Array.isArray(bk.rows)) continue;
          let out: MonthBackup = bk;
          try {
            const local = JSON.parse(lsGet(`lsa_backup_${ym}`, 'null') || 'null') as Partial<MonthBackup> | null;
            if (local && Array.isArray(local.rows)) out = mergePendingBackup(ym, bk, local);
          } catch {
            // ignore
          }
          lsSet(`lsa_backup_${ym}`, JSON.stringify(out));
          this._backupCache[ym] = {
            month: ym,
            rows: [...out.rows, { date: '_meta', retain: out.retain || 0, u: out.retainU || 0 }]
          };
          if (ym === this.activeMonth) {
            const base = daysInMonth(ym);
            const map = Object.fromEntries(out.rows.map((r) => [r.date, r]));
            this.rows = base.map((r) => (map[r.date] ? { ...r, ...cleanRow(map[r.date]) } : r));
            this.retainHours = Math.max(0, parseFloat(String(out.retain)) || 0);
            this.retainU = isFinite(out.retainU) && out.retainU > 0 ? Math.floor(out.retainU) : 0;
          }
        }
        this.nonActiveBackupRev++;
      }

      const nextDirty: Record<string, boolean> = { ...this.dirtyMonths };
      if (p.dirtyMonths && typeof p.dirtyMonths === 'object') {
        for (const [ym, flag] of Object.entries(p.dirtyMonths)) {
          if (YM_RE.test(ym) && flag) nextDirty[ym] = true;
        }
      } else if (p.localDirty && p.months) {
        for (const ym of Object.keys(p.months)) {
          if (YM_RE.test(ym)) nextDirty[ym] = true;
        }
      }
      this.dirtyMonths = nextDirty;

      if (p.settingsDirty) {
        let pDeadU = isFinite(Number(p.deadU)) && Number(p.deadU) > 0 ? Number(p.deadU) : 0;
        let pSalU = isFinite(Number(p.salaryU)) && Number(p.salaryU) > 0 ? Number(p.salaryU) : 0;
        if (!(pDeadU > 0) && !(pSalU > 0)) {
          pDeadU = p.savedAt || Date.now();
          pSalU = pDeadU;
        }
        if (!(this.deadU > pDeadU)) {
          this.deadHours = Math.max(0, parseFloat(String(p.deadHours ?? 0)) || 0);
          this.deadU = pDeadU;
        }
        if (!(this.salaryU > pSalU)) {
          this.totalSalary = Math.max(0, parseFloat(String(p.totalSalary ?? 0)) || 0);
          this.salaryU = pSalU;
        }
        this.settingsDirty = true;
        lsSet('lsa_dead_hours', String(this.deadHours));
        lsSet('lsa_total_salary', String(this.totalSalary));
        lsSet('lsa_dead_u', String(this.deadU));
        lsSet('lsa_salary_u', String(this.salaryU));
        lsSet('lsa_settings_dirty', '1');
      }

      if (p.prefsDirty || localVlHasData(p.vl) || p.childDob) {
        let pVlU = isFinite(Number(p.vlU)) && Number(p.vlU) > 0 ? Number(p.vlU) : 0;
        let pDobU = isFinite(Number(p.childDobU)) && Number(p.childDobU) > 0 ? Number(p.childDobU) : 0;
        if (!(pVlU > 0) && localVlHasData(p.vl)) pVlU = p.savedAt || Date.now();
        if (!(pDobU > 0) && p.childDob) pDobU = p.savedAt || Date.now();
        if (pVlU > 0 && !(this.vlU > pVlU)) {
          this.vl = cleanVlObj(p.vl);
          this.vlU = pVlU;
          lsSet('lsa_vl', JSON.stringify(this.vl));
          lsSet('lsa_vl_u', String(this.vlU));
        }
        if (pDobU > 0 && !(this.childDobU > pDobU)) {
          this.childDob = p.childDob ? String(p.childDob) : '';
          this.childDobU = pDobU;
          if (this.childDob) lsSet('lsa_child_dob', this.childDob);
          else lsDel('lsa_child_dob');
          lsSet('lsa_child_dob_u', String(this.childDobU));
        }
        if (p.prefsDirty) {
          this.prefsDirty = true;
          lsSet('lsa_prefs_dirty', '1');
        }
      }

      if (p.localDirty || this.anyMonthDirty) this._saveEditGen++;
      return true;
    } catch {
      return false;
    }
  }

  // === Cloud sync: Settings ===
  private async readSettingsRow(uid: string) {
    const sb = getSupabaseSync();
    if (!sb) return { data: null, error: null, legacy: false };
    if (!this._settingsColsMissing) {
      const full = await sb
        .from('lsa_settings')
        .select(SETTINGS_COLS_FULL)
        .eq('user_id', uid)
        .maybeSingle();
      if (!(full.error && isMissingColumnError(full.error))) {
        return { data: full.data, error: full.error, legacy: false };
      }
      this._settingsColsMissing = true;
    }
    const base = await sb
      .from('lsa_settings')
      .select(SETTINGS_COLS_BASE)
      .eq('user_id', uid)
      .maybeSingle();
    return { data: base.data, error: base.error, legacy: true };
  }

  private async writeSettingsRow(
    uid: string,
    dead: number,
    sal: number,
    dU: number,
    sU: number,
    legacy: boolean
  ) {
    const sb = getSupabaseSync();
    if (!sb) return { error: new Error('no client') };
    const row: Record<string, unknown> = {
      user_id: uid,
      dead_hours: dead,
      total_salary: sal,
      updated_at: new Date().toISOString()
    };
    const useLegacy = legacy || this._settingsColsMissing;
    if (!useLegacy) {
      row.dead_u = dU;
      row.salary_u = sU;
    }
    let res = await sb.from('lsa_settings').upsert(row, { onConflict: 'user_id' });
    if (!useLegacy && res.error && isMissingColumnError(res.error)) {
      this._settingsColsMissing = true;
      delete row.dead_u;
      delete row.salary_u;
      res = await sb.from('lsa_settings').upsert(row, { onConflict: 'user_id' });
    }
    return res;
  }

  async saveSettingsToCloud(): Promise<boolean> {
    if (!getSupabaseSync() || !this.currentUser) return false;
    if (this._settingsSaveRunning) {
      this._settingsSaveQueued = true;
      return new Promise((resolve) => this._settingsSaveWaiters.push(resolve));
    }
    this._settingsSaveRunning = true;
    let lastOk = false;
    try {
      do {
        this._settingsSaveQueued = false;
        if (!this.currentUser) return false;
        const uid = this.currentUser.id;
        const snapDead = this.deadHours;
        const snapSal = this.totalSalary;
        const snapDeadU = this.deadU;
        const snapSalU = this.salaryU;
        let outDead = snapDead;
        let outSal = snapSal;
        let outDeadU = snapDeadU;
        let outSalU = snapSalU;
        let cDeadU = 0;
        let cSalU = 0;
        let err: { message?: string } | null = null;

        try {
          const cur = await this.readSettingsRow(uid);
          if (!this.currentUser || this.currentUser.id !== uid) return false;
          if (cur.error && cur.error.code !== 'PGRST116') {
            err = cur.error;
          } else if (cur.data && !cur.legacy) {
            const d = cur.data as Record<string, unknown>;
            const fallbackU = d.updated_at ? new Date(String(d.updated_at)).getTime() : 0;
            cDeadU = cloudFieldTime(d.dead_u, d.salary_u, fallbackU, snapDeadU);
            cSalU = cloudFieldTime(d.salary_u, d.dead_u, fallbackU, snapSalU);
            if (cDeadU > snapDeadU) {
              outDead = Math.max(0, parseFloat(String(d.dead_hours ?? 0)) || 0);
              outDeadU = cDeadU;
            }
            if (cSalU > snapSalU) {
              outSal = Math.max(0, parseFloat(String(d.total_salary ?? 0)) || 0);
              outSalU = cSalU;
            }
          } else if (cur.data && cur.legacy) {
            const d = cur.data as Record<string, unknown>;
            const cloudU = d.updated_at ? new Date(String(d.updated_at)).getTime() : 0;
            const cU = isFinite(cloudU) && cloudU > 0 ? cloudU : 0;
            cDeadU = cU;
            cSalU = cU;
            if (!legacyLocalFieldWins(snapDeadU, cU)) {
              outDead = Math.max(0, parseFloat(String(d.dead_hours ?? 0)) || 0);
              outDeadU = cU;
            }
            if (!legacyLocalFieldWins(snapSalU, cU)) {
              outSal = Math.max(0, parseFloat(String(d.total_salary ?? 0)) || 0);
              outSalU = cU;
            }
          }

          if (this.deadU !== snapDeadU && !(cDeadU > this.deadU)) {
            outDead = this.deadHours;
            outDeadU = this.deadU;
          }
          if (this.salaryU !== snapSalU && !(cSalU > this.salaryU)) {
            outSal = this.totalSalary;
            outSalU = this.salaryU;
          }
          if (!err) {
            this._lastSelfWriteAt = Date.now();
            const res = await this.writeSettingsRow(uid, outDead, outSal, outDeadU, outSalU, cur.legacy);
            err = res.error ?? null;
            if (!err) this._lastSelfWriteAt = Date.now();
          }
        } catch (e) {
          err = e instanceof Error ? e : { message: String(e) };
        }

        if (!this.currentUser || this.currentUser.id !== uid) return false;
        if (err) {
          this.settingsDirty = true;
          lsSet('lsa_settings_dirty', '1');
          if (this._settingsRetryTimer) {
            clearTimeout(this._settingsRetryTimer);
            this._settingsRetryTimer = null;
          }
          this._settingsRetryTimer = setTimeout(() => {
            this._settingsRetryTimer = null;
            if (this.currentUser?.id === uid && this.settingsDirty) void this.saveSettingsToCloud();
          }, 10000);
          this.syncStatus = `設定儲存失敗，10 秒後自動重試：${err.message || err}`;
          lastOk = false;
        } else {
          if (this.deadU !== snapDeadU && this.deadU > outDeadU) {
            this._settingsSaveQueued = true;
          } else if (outDeadU !== snapDeadU || outDead !== snapDead) {
            this.deadHours = outDead;
            this.deadU = outDeadU;
            lsSet('lsa_dead_hours', String(outDead));
            lsSet('lsa_dead_u', String(outDeadU));
          }
          if (this.salaryU !== snapSalU && this.salaryU > outSalU) {
            this._settingsSaveQueued = true;
          } else if (outSalU !== snapSalU || outSal !== snapSal) {
            this.totalSalary = outSal;
            this.salaryU = outSalU;
            lsSet('lsa_total_salary', String(outSal));
            lsSet('lsa_salary_u', String(outSalU));
          }
          if (this.deadU === outDeadU && this.salaryU === outSalU) {
            this.settingsDirty = false;
            lsDel('lsa_settings_dirty');
          } else {
            this._settingsSaveQueued = true;
          }
          this._setSig = JSON.stringify({
            dead_hours: outDead,
            total_salary: outSal,
            dead_u: outDeadU,
            salary_u: outSalU
          });
          lastOk = true;
          if (!this._settingsSaveQueued && !this.settingsDirty && !this.prefsDirty && !this.isLocalDirty && !this.saveRunning) {
            this.syncStatus = '已同步 ✓';
          }
        }
      } while (this._settingsSaveQueued && this.currentUser);
    } finally {
      this._settingsSaveRunning = false;
      const waiters = this._settingsSaveWaiters;
      this._settingsSaveWaiters = [];
      waiters.forEach((w) => {
        try {
          w(lastOk);
        } catch {
          // ignore
        }
      });
    }
    return lastOk;
  }

  async loadDeadFromCloud(): Promise<void> {
    if (!getSupabaseSync() || !this.currentUser) return;
    const uid = this.currentUser.id;
    const got = await this.readSettingsRow(uid);
    if (!this.currentUser || this.currentUser.id !== uid || got.error) return;
    if (!got.data) {
      if (this.settingsDirty || this.deadHours > 0 || this.totalSalary > 0) {
        void this.saveSettingsToCloud();
      }
      return;
    }
    const d = got.data as Record<string, unknown>;
    const fallbackU = d.updated_at ? new Date(String(d.updated_at)).getTime() : 0;
    const cDeadU = cloudFieldTime(d.dead_u, d.salary_u, fallbackU, this.settingsDirty ? this.deadU : 0);
    const cSalU = cloudFieldTime(d.salary_u, d.dead_u, fallbackU, this.settingsDirty ? this.salaryU : 0);
    let needPush = false;

    if (d.dead_hours !== null && d.dead_hours !== undefined) {
      if ((got.legacy && !(this.deadU > 0)) || !this.settingsDirty || cDeadU > this.deadU) {
        const v = Math.max(0, parseFloat(String(d.dead_hours)) || 0);
        if (v !== this.deadHours || cDeadU !== this.deadU) {
          this.deadHours = v;
          this.deadU = cDeadU;
        }
        lsSet('lsa_dead_hours', String(this.deadHours));
        lsSet('lsa_dead_u', String(this.deadU));
      } else if (this.deadU >= cDeadU) {
        needPush = true;
      }
    }
    if (d.total_salary !== null && d.total_salary !== undefined) {
      if ((got.legacy && !(this.salaryU > 0)) || !this.settingsDirty || cSalU > this.salaryU) {
        const v = Math.max(0, parseFloat(String(d.total_salary)) || 0);
        if (v !== this.totalSalary || cSalU !== this.salaryU) {
          this.totalSalary = v;
          this.salaryU = cSalU;
        }
        lsSet('lsa_total_salary', String(this.totalSalary));
        lsSet('lsa_salary_u', String(this.salaryU));
      } else if (this.salaryU >= cSalU) {
        needPush = true;
      }
    }
    if (this.settingsDirty && !needPush && this.deadU <= cDeadU && this.salaryU <= cSalU) {
      this.settingsDirty = false;
      lsDel('lsa_settings_dirty');
    }
    const sigS = JSON.stringify({
      dead_hours: this.deadHours,
      total_salary: this.totalSalary,
      dead_u: this.deadU,
      salary_u: this.salaryU
    });
    if (sigS === this._setSig && !needPush) return;
    this._setSig = sigS;
    if (needPush) void this.saveSettingsToCloud();
  }

  // === Cloud sync: Prefs (_prefs month: VL + Child DOB) ===
  async savePrefsToCloud(): Promise<boolean> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser) return false;
    if (this._prefsSaveRunning) {
      this._prefsSaveQueued = true;
      return new Promise((resolve) => this._prefsSaveWaiters.push(resolve));
    }
    this._prefsSaveRunning = true;
    let lastOk = false;
    try {
      do {
        this._prefsSaveQueued = false;
        if (!this.currentUser) return false;
        const uid = this.currentUser.id;
        const snapVl = cleanVlObj(this.vl);
        const snapDob = this.childDob;
        const snapVlU = this.vlU;
        const snapDobU = this.childDobU;
        let outVl = snapVl;
        let outDob = snapDob;
        let outVlU = snapVlU;
        let outDobU = snapDobU;
        let cVlU = 0;
        let cDobU = 0;
        let err: { message?: string } | null = null;

        try {
          const { data, error } = await sb
            .from('lsa_months')
            .select('rows,updated_at')
            .eq('user_id', uid)
            .eq('month', '_prefs')
            .maybeSingle();
          if (!this.currentUser || this.currentUser.id !== uid) return false;
          if (error && error.code !== 'PGRST116') {
            err = error;
          } else if (data && Array.isArray(data.rows)) {
            const fallbackU = data.updated_at ? new Date(data.updated_at).getTime() : 0;
            const rowsArr = data.rows as Array<Record<string, unknown>>;
            const vlEntry = rowsArr.find((r) => r && r.date === '_vl');
            const ccEntry = rowsArr.find((r) => r && r.date === '_cc');
            const rawVlU = vlEntry ? vlEntry.u : 0;
            const rawDobU = ccEntry ? ccEntry.u : 0;
            cVlU = cloudFieldTime(rawVlU, rawDobU, fallbackU, this.prefsDirty ? snapVlU : 0);
            cDobU = cloudFieldTime(rawDobU, rawVlU, fallbackU, this.prefsDirty ? snapDobU : 0);
            if (vlEntry && cVlU > snapVlU) {
              outVl = cleanVlObj(vlEntry.vl);
              outVlU = cVlU;
            }
            if (ccEntry && cDobU > snapDobU) {
              outDob = typeof ccEntry.dob === 'string' ? ccEntry.dob : '';
              outDobU = cDobU;
            }
          }
          if (this.vlU !== snapVlU && !(cVlU > this.vlU)) {
            outVl = cleanVlObj(this.vl);
            outVlU = this.vlU;
          }
          if (this.childDobU !== snapDobU && !(cDobU > this.childDobU)) {
            outDob = this.childDob;
            outDobU = this.childDobU;
          }
          if (!err) {
            this._lastSelfWriteAt = Date.now();
            const res = await sb.from('lsa_months').upsert(
              {
                user_id: uid,
                month: '_prefs',
                rows: [
                  { date: '_vl', vl: outVl, u: outVlU },
                  { date: '_cc', dob: outDob, u: outDobU }
                ],
                updated_at: new Date().toISOString()
              },
              { onConflict: 'user_id,month' }
            );
            err = res.error ?? null;
            if (!err) this._lastSelfWriteAt = Date.now();
          }
        } catch (e) {
          err = e instanceof Error ? e : { message: String(e) };
        }

        if (!this.currentUser || this.currentUser.id !== uid) return false;
        if (err) {
          this.prefsDirty = true;
          lsSet('lsa_prefs_dirty', '1');
          if (this._prefsRetryTimer) {
            clearTimeout(this._prefsRetryTimer);
            this._prefsRetryTimer = null;
          }
          this._prefsRetryTimer = setTimeout(() => {
            this._prefsRetryTimer = null;
            if (this.currentUser?.id === uid && this.prefsDirty) void this.savePrefsToCloud();
          }, 10000);
          this.syncStatus = `設定儲存失敗，10 秒後自動重試：${err.message || err}`;
          lastOk = false;
        } else {
          if (this.vlU !== snapVlU && this.vlU > outVlU) {
            this._prefsSaveQueued = true;
          } else if (outVlU !== snapVlU || JSON.stringify(outVl) !== JSON.stringify(snapVl)) {
            this.vl = outVl;
            this.vlU = outVlU;
            lsSet('lsa_vl', JSON.stringify(outVl));
            lsSet('lsa_vl_u', String(outVlU));
          }
          if (this.childDobU !== snapDobU && this.childDobU > outDobU) {
            this._prefsSaveQueued = true;
          } else if (outDobU !== snapDobU || outDob !== snapDob) {
            this.childDob = outDob;
            this.childDobU = outDobU;
            if (outDob) lsSet('lsa_child_dob', outDob);
            else lsDel('lsa_child_dob');
            lsSet('lsa_child_dob_u', String(outDobU));
          }
          if (this.vlU === outVlU && this.childDobU === outDobU) {
            this.prefsDirty = false;
            lsDel('lsa_prefs_dirty');
          } else {
            this._prefsSaveQueued = true;
          }
          this._prefsSig = JSON.stringify({ vl: outVl, vlU: outVlU, dob: outDob, dobU: outDobU });
          lastOk = true;
          if (!this._prefsSaveQueued && !this.prefsDirty && !this.settingsDirty && !this.isLocalDirty && !this.saveRunning) {
            this.syncStatus = '已同步 ✓';
          }
        }
      } while (this._prefsSaveQueued && this.currentUser);
    } finally {
      this._prefsSaveRunning = false;
      const waiters = this._prefsSaveWaiters;
      this._prefsSaveWaiters = [];
      waiters.forEach((w) => {
        try {
          w(lastOk);
        } catch {
          // ignore
        }
      });
    }
    return lastOk;
  }

  async loadPrefsFromCloud(): Promise<void> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser) return;
    const uid = this.currentUser.id;
    const { data, error } = await sb
      .from('lsa_months')
      .select('rows,updated_at')
      .eq('user_id', uid)
      .eq('month', '_prefs')
      .maybeSingle();
    if (!this.currentUser || this.currentUser.id !== uid || error) return;

    const locVl = cleanVlObj(this.vl);
    const locDob = this.childDob;
    if (!data || !Array.isArray(data.rows)) {
      if (this.prefsDirty || localVlHasData(locVl) || !!locDob) {
        void this.savePrefsToCloud();
      }
      return;
    }

    const fallbackU = data.updated_at ? new Date(data.updated_at).getTime() : 0;
    const rowsArr = data.rows as Array<Record<string, unknown>>;
    const vlEntry = rowsArr.find((r) => r && r.date === '_vl');
    const ccEntry = rowsArr.find((r) => r && r.date === '_cc');
    const rawVlU = vlEntry ? vlEntry.u : 0;
    const rawDobU = ccEntry ? ccEntry.u : 0;
    const cVlU = cloudFieldTime(rawVlU, rawDobU, fallbackU, this.prefsDirty ? this.vlU : 0);
    const cDobU = cloudFieldTime(rawDobU, rawVlU, fallbackU, this.prefsDirty ? this.childDobU : 0);
    let needPush = false;

    if (vlEntry) {
      if (!this.prefsDirty || cVlU > this.vlU) {
        const cv = cleanVlObj(vlEntry.vl);
        if (JSON.stringify(cv) !== JSON.stringify(locVl) || cVlU !== this.vlU) {
          this.vl = cv;
          this.vlU = cVlU;
        }
        lsSet('lsa_vl', JSON.stringify(this.vl));
        lsSet('lsa_vl_u', String(this.vlU));
      } else if (this.vlU >= cVlU) {
        needPush = true;
      }
    } else if (localVlHasData(locVl)) {
      needPush = true;
    }

    if (ccEntry) {
      if (!this.prefsDirty || cDobU > this.childDobU) {
        const cd = typeof ccEntry.dob === 'string' ? ccEntry.dob : '';
        if (cd !== locDob || cDobU !== this.childDobU) {
          this.childDob = cd;
          this.childDobU = cDobU;
        }
        if (this.childDob) lsSet('lsa_child_dob', this.childDob);
        else lsDel('lsa_child_dob');
        lsSet('lsa_child_dob_u', String(this.childDobU));
      } else if (this.childDobU >= cDobU) {
        needPush = true;
      }
    } else if (locDob) {
      needPush = true;
    }

    if (this.prefsDirty && !needPush && this.vlU <= cVlU && this.childDobU <= cDobU) {
      this.prefsDirty = false;
      lsDel('lsa_prefs_dirty');
    }
    const sigP = JSON.stringify({ vl: this.vl, vlU: this.vlU, dob: this.childDob, dobU: this.childDobU });
    if (sigP === this._prefsSig && !needPush) return;
    this._prefsSig = sigP;
    if (needPush) void this.savePrefsToCloud();
  }

  // === Cloud sync: Months & Days ===
  async loadPrevMonths(): Promise<void> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser) return;
    const uid = this.currentUser.id;
    const { data, error } = await sb.from('lsa_months').select('month,rows').eq('user_id', uid);
    if (!this.currentUser || this.currentUser.id !== uid || error || !Array.isArray(data)) return;

    const monthRows = data.filter((m): m is MonthRecord => !!m && YM_RE.test(String(m.month)));
    const sig = JSON.stringify(monthRows);
    this.prevLoaded = true;
    if (sig !== this._prevSig) {
      this._prevSig = sig;
      this.prevMonthsData = monthRows;
    }

    if (this._missingUploadedFor !== uid) {
      this._missingUploadedFor = uid;
      const have = new Set(monthRows.map((m) => m.month));
      const missing = Object.values(this._backupCache).filter(
        (m) =>
          YM_RE.test(m.month) &&
          !have.has(m.month) &&
          m.rows.some((r) => r && r.date && r.date[0] !== '_' && rowHasData(r as Partial<DayRow>))
      );
      for (const m of missing) {
        if (!this.currentUser || this.currentUser.id !== uid) return;
        await sb
          .from('lsa_months')
          .upsert(
            { user_id: uid, month: m.month, rows: m.rows, updated_at: new Date().toISOString() },
            { onConflict: 'user_id,month', ignoreDuplicates: true }
          );
      }
      if (missing.length && this.currentUser?.id === uid) {
        this._prevSig = null;
        void this.loadPrevMonths();
      }
    }
  }

  async loadDaysFromCloud(ym: string): Promise<void> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser || !ym) return;
    const uid = this.currentUser.id;
    try {
      const { data, error } = await sb
        .from('lsa_days')
        .select('date,row,u')
        .eq('user_id', uid)
        .gte('date', `${ym}-01`)
        .lte('date', `${ym}-31`);
      if (!this.currentUser || this.currentUser.id !== uid || ym !== this.activeMonth) return;
      if (error || !Array.isArray(data) || !data.length) return;

      let bkAt = 0;
      try {
        const bk = JSON.parse(lsGet(`lsa_backup_${ym}`, 'null') || 'null') as Partial<MonthBackup> | null;
        if (bk && bk.at) bkAt = bk.at;
      } catch {
        // ignore
      }
      const cloudRows: StoredMonthRow[] = data.map((d) => ({
        ...(d.row as Record<string, unknown>),
        date: String(d.date),
        u: Number(d.u || (d.row as Record<string, unknown> | null)?.u || 0)
      }));
      for (const cr of cloudRows) {
        if (cr && cr.date) this._syncedDaySigs[cr.date] = daySigKey(cr as Partial<DayRow>);
      }
      const before = JSON.stringify(this.rows.map(rowSig));
      const merged = mergeMonthRows(this.rows, cloudRows, bkAt, 0);
      if (JSON.stringify(merged.map(rowSig)) !== before) {
        this.rows = merged;
        this.persistCurrentBackup();
      }
    } catch {
      // ignore network error
    }
  }

  async loadFromCloud(): Promise<void> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser) return;
    const uid = this.currentUser.id;
    const ym = this.activeMonth;
    this.syncStatus = '載入雲端資料中…';
    const { data, error } = await sb
      .from('lsa_months')
      .select('rows,updated_at')
      .eq('user_id', uid)
      .eq('month', ym)
      .maybeSingle();
    if (!this.currentUser || this.currentUser.id !== uid || ym !== this.activeMonth) return;
    if (error) {
      this.syncStatus = `載入失敗：${error.message}`;
      return;
    }

    if (data && Array.isArray(data.rows)) {
      let bkAt = 0;
      try {
        const bk = JSON.parse(lsGet(`lsa_backup_${ym}`, 'null') || 'null') as Partial<MonthBackup> | null;
        if (bk && bk.at) bkAt = bk.at;
      } catch {
        // ignore
      }
      const cloudU = data.updated_at ? new Date(data.updated_at).getTime() : 0;
      const cloudRows = data.rows as StoredMonthRow[];
      const merged = mergeMonthRows(this.rows, cloudRows, bkAt, cloudU);
      const cmeta = (cloudRows.find((r) => r && r.date === '_meta') || {}) as { retain?: number; u?: number };
      const cRetainU = cmeta.u || (parseFloat(String(cmeta.retain ?? 0)) > 0 ? cloudU : 0);
      const mergedRetain =
        cRetainU > this.retainU ? Math.max(0, parseFloat(String(cmeta.retain ?? 0)) || 0) : this.retainHours;

      const canon = (arr: StoredMonthRow[]) =>
        JSON.stringify(
          arr
            .map((r) => {
              const x = r as Partial<DayRow> & { retain?: number };
              return {
                date: x.date || '',
                in: x.in || '',
                out: x.out || '',
                take: x.take || '',
                type: x.type || 'work',
                part: x.part || '',
                deductFrom: x.deductFrom || 'both',
                overseas: x.overseas ? 1 : 0,
                retain: x.retain || 0
              };
            })
            .sort((a, b) => a.date.localeCompare(b.date))
        );

      const mergedCanon = canon([...merged, { date: '_meta', retain: mergedRetain }]);
      if (mergedCanon === canon([...this.rows, { date: '_meta', retain: this.retainHours }])) {
        if (cRetainU > this.retainU) {
          this.retainU = cRetainU;
          this.persistCurrentBackup();
        }
        if (mergedCanon !== canon(cloudRows) && !this.isLocalDirty) {
          void this.saveToCloud();
        } else if (!this.isLocalDirty) {
          this.syncStatus = '已同步 ✓';
        }
        return;
      }
      this.rows = merged;
      this.retainHours = mergedRetain;
      this.retainU = Math.max(this.retainU, cRetainU);
      this.persistCurrentBackup();
      if (mergedCanon !== canon(cloudRows)) {
        this.markMonthDirty(ym);
        this.scheduleSave();
      } else {
        this.syncStatus = '已載入雲端資料';
      }
    } else {
      this.syncStatus = '雲端未有呢個月資料，修改後會自動儲存';
      if (this.rows.some(rowHasData) || this.retainHours > 0) this.scheduleSave();
    }
  }

  scheduleSave(): void {
    if (!isSupabaseConfigured || !this.currentUser) {
      this.syncStatus = '未登入，修改只存本機';
      return;
    }
    this._saveEditGen++;
    this.markMonthDirty(this.activeMonth);
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this.syncStatus = '未儲存…';
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      void this.saveToCloud();
    }, 800);
  }

  private async _performSaveToCloud(ym: string): Promise<boolean> {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser) return false;
    const uid = this.currentUser.id;
    const isCurrent = ym === this.activeMonth;
    const startGen = isCurrent ? this._saveEditGen : -1;
    let snapshot: DayRow[] = [];
    let snapRetain = 0;
    let snapRetainU = 0;
    let localFallbackU = 0;

    try {
      const bk = JSON.parse(lsGet(`lsa_backup_${ym}`, 'null') || 'null') as Partial<MonthBackup> | null;
      if (bk && bk.at) localFallbackU = bk.at;
      if (!isCurrent) {
        if (!bk || !Array.isArray(bk.rows)) return false;
        snapshot = bk.rows.map((r) => ({ ...r }));
        snapRetain = Math.max(0, parseFloat(String(bk.retain ?? 0)) || 0);
        snapRetainU = isFinite(Number(bk.retainU)) && Number(bk.retainU) > 0 ? Math.floor(Number(bk.retainU)) : 0;
      }
    } catch {
      if (!isCurrent) return false;
    }

    if (isCurrent) {
      snapshot = this.rows.map((r) => ({ ...r }));
      snapRetain = this.retainHours;
      snapRetainU = this.retainU;
      if (!localFallbackU && this.dirtyMonths[ym]) localFallbackU = Date.now();
      this.syncStatus = '儲存中…';
    }

    let outRows = snapshot;
    let outRetain = snapRetain;
    let outRetainU = snapRetainU;
    let readErr: { message?: string } | null = null;

    try {
      const { data, error } = await sb
        .from('lsa_months')
        .select('rows,updated_at')
        .eq('user_id', uid)
        .eq('month', ym)
        .maybeSingle();
      if (!this.currentUser || this.currentUser.id !== uid) return false;
      if (error && error.code !== 'PGRST116') {
        readErr = error;
      } else if (data && Array.isArray(data.rows)) {
        const cloudU = data.updated_at ? new Date(data.updated_at).getTime() : 0;
        const cloudRows = data.rows as StoredMonthRow[];
        outRows = mergeMonthRows(snapshot, cloudRows, localFallbackU, cloudU);
        const cmeta = (cloudRows.find((r) => r && r.date === '_meta') || {}) as { retain?: number; u?: number };
        const cRetainU = cmeta.u || (parseFloat(String(cmeta.retain ?? 0)) > 0 ? cloudU : 0);
        if (cRetainU > snapRetainU) {
          outRetain = Math.max(0, parseFloat(String(cmeta.retain ?? 0)) || 0);
          outRetainU = cRetainU;
        }
      }
    } catch (e) {
      if (!this.currentUser || this.currentUser.id !== uid) return false;
      readErr = e instanceof Error ? e : { message: String(e) };
    }

    if (readErr) {
      this.markMonthDirty(ym);
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      this._saveTimer = setTimeout(() => {
        this._saveTimer = null;
        if (this.currentUser?.id === uid) void this.saveToCloud(ym);
      }, 10000);
      this.syncStatus = `儲存失敗，10 秒後自動重試：${readErr.message || readErr}`;
      return false;
    }

    let error: { message?: string } | null = null;
    this._lastSelfWriteAt = Date.now();
    try {
      const res = await sb.from('lsa_months').upsert(
        {
          user_id: uid,
          month: ym,
          rows: [...outRows, { date: '_meta', retain: outRetain, u: outRetainU }],
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id,month' }
      );
      error = res.error ?? null;
    } catch (e) {
      error = e instanceof Error ? e : { message: String(e) };
    }

    if (!this.currentUser || this.currentUser.id !== uid) return false;
    if (!error) {
      this._lastSelfWriteAt = Date.now();
      if (ym === this.activeMonth) {
        const before = JSON.stringify(this.rows.map(rowSig));
        const merged = mergeMonthRows(this.rows, outRows, localFallbackU, 0);
        if (JSON.stringify(merged.map(rowSig)) !== before) this.rows = merged;
        if (outRetainU > this.retainU) {
          this.retainHours = outRetain;
          this.retainU = outRetainU;
        }
        this.persistCurrentBackup();
      }
      const sameMonthQueued = this._saveQueue.some((item) => item.ym === ym);
      if (isCurrent && this._saveEditGen === startGen && !sameMonthQueued) {
        this.clearMonthDirty(ym);
        if (!this.anyMonthDirty && !this.settingsDirty && !this.prefsDirty && this._saveQueue.length === 0) {
          this.syncStatus = '已同步 ✓';
        }
      } else if (isCurrent && this._saveEditGen !== startGen) {
        this.markMonthDirty(ym);
        this.syncStatus = '未儲存…';
      } else if (!isCurrent && !sameMonthQueued) {
        this.clearMonthDirty(ym);
        if (!this.anyMonthDirty && !this.settingsDirty && !this.prefsDirty && this._saveQueue.length === 0) {
          this.syncStatus = '已同步 ✓';
        }
      }

      // Strict diff upsert to lsa_days
      try {
        const nowIso = new Date().toISOString();
        const changed = outRows.filter((r) => shouldUpsertDayRow(r, this._syncedDaySigs));
        const dayRows = changed.map((r) => ({
          user_id: uid,
          date: r.date,
          row: r,
          u: r.u || 0,
          updated_at: nowIso
        }));
        if (dayRows.length > 0) {
          this._lastSelfWriteAt = Date.now();
          const dRes = await sb.from('lsa_days').upsert(dayRows, { onConflict: 'user_id,date' });
          if (!dRes.error) {
            this._lastSelfWriteAt = Date.now();
            for (const r of changed) this._syncedDaySigs[r.date] = daySigKey(r);
          }
        }
      } catch {
        // non-fatal
      }

      void this.loadPrevMonths();
      return true;
    }

    this.markMonthDirty(ym);
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      if (this.currentUser?.id === uid) void this.saveToCloud(ym);
    }, 10000);
    this.syncStatus = `儲存失敗，10 秒後自動重試：${error.message || error}`;
    return false;
  }

  saveToCloud(ymArg?: string): Promise<boolean> {
    if (!getSupabaseSync() || !this.currentUser) return Promise.resolve(false);
    const ym = ymArg || this.activeMonth;
    const uid = this.currentUser.id;
    return new Promise((resolve) => {
      const existing = this._saveQueue.find((item) => item.ym === ym && item.uid === uid);
      if (existing) existing.resolvers.push(resolve);
      else this._saveQueue.push({ ym, uid, resolvers: [resolve] });
      if (!this.saveRunning) void this._drainSaveQueue();
    });
  }

  private async _drainSaveQueue(): Promise<void> {
    if (this.saveRunning) return;
    this.saveRunning = true;
    try {
      while (this._saveQueue.length > 0) {
        const item = this._saveQueue.shift()!;
        let ok = false;
        if (this.currentUser?.id === item.uid) {
          ok = await this._performSaveToCloud(item.ym);
        }
        item.resolvers.forEach((r) => r(ok));
      }
    } finally {
      this.saveRunning = false;
    }
  }

  async saveNow(): Promise<void> {
    if (!this.currentUser) {
      try {
        this.persistCurrentBackup();
        lsSet('lsa_dead_hours', String(this.deadHours));
        lsSet('lsa_total_salary', String(this.totalSalary));
        this.syncStatus = '已儲存到此裝置 ✓';
        this.markSaved();
      } catch {
        alert(this.tr('儲存失敗'));
      }
      return;
    }
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    let ok = true;
    if (this.isLocalDirty || this.anyMonthDirty) {
      if (this.isLocalDirty) ok = await this.saveToCloud();
      for (const ym of Object.keys(this.dirtyMonths)) {
        if (ym !== this.activeMonth && this.dirtyMonths[ym]) {
          ok = (await this.saveToCloud(ym)) && ok;
        }
      }
    }
    const settingsOk = this.settingsDirty ? await this.saveSettingsToCloud() : true;
    const prefsOk = this.prefsDirty ? await this.savePrefsToCloud() : true;
    alert(this.tr(ok && settingsOk && prefsOk ? '已儲存到你帳戶 ✓' : '儲存失敗，請睇頁頂同步狀態'));
  }

  // === Realtime & periodic cloud refresh ===
  private refreshCloud(): void {
    if (!this.currentUser) return;
    if (this.anyMonthDirty) {
      for (const ym of Object.keys(this.dirtyMonths)) {
        if (this.dirtyMonths[ym]) void this.saveToCloud(ym);
      }
    }
    if (this.settingsDirty) void this.saveSettingsToCloud();
    else void this.loadDeadFromCloud();

    if (this.prefsDirty) void this.savePrefsToCloud();
    else void this.loadPrefsFromCloud();

    if (!this.isLocalDirty) {
      void this.loadFromCloud();
      void this.loadDaysFromCloud(this.activeMonth);
      void this.loadPrevMonths();
    }
  }

  private scheduleRealtimeRefresh(): void {
    if (this._rtTimer) clearTimeout(this._rtTimer);
    const sinceSelf = Date.now() - this._lastSelfWriteAt;
    if (this.saveRunning || this._settingsSaveRunning || this._prefsSaveRunning) {
      this._rtTimer = setTimeout(() => this.scheduleRealtimeRefresh(), 1200);
      return;
    }
    const wait = sinceSelf < 2000 ? 2200 : 1000;
    this._rtTimer = setTimeout(() => {
      this._rtTimer = null;
      this.refreshCloud();
    }, wait);
  }

  private ensureRealtimeChannel(): void {
    const sb = getSupabaseSync();
    if (!sb || !this.currentUser || this._channel) return;
    try {
      const uid = this.currentUser.id;
      this._channel = sb
        .channel('lsa-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'lsa_months', filter: `user_id=eq.${uid}` },
          () => this.scheduleRealtimeRefresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'lsa_settings', filter: `user_id=eq.${uid}` },
          () => this.scheduleRealtimeRefresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'lsa_days', filter: `user_id=eq.${uid}` },
          () => this.scheduleRealtimeRefresh()
        )
        .subscribe();
    } catch {
      // ignore realtime init failure in offline/restricted contexts
    }
  }
}

export const appStore = new AppStore();
