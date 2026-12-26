import type { AlmanacInfo } from './types';

interface LunarDateInstance {
  getMonthInChinese(): string;
  getDayInChinese(): string;
  getYearInGanZhi(): string;
  getDayInGanZhi(): string;
  getDayYi(): string[];
  getDayJi(): string[];
}

interface LunarGlobal {
  fromDate(date: Date): LunarDateInstance;
}

declare global {
  interface Window {
    Lunar?: LunarGlobal;
  }
}

const TC: Record<string, string> = {
  '开': '開', '绘': '繪', '齐': '齊', '斋': '齋', '庙': '廟', '谢': '謝', '订': '訂', '纳': '納',
  '问': '問', '归': '歸', '帐': '帳', '进': '進', '坟': '墳', '启': '啟', '钻': '鑽', '寿': '壽',
  '殓': '殮', '门': '門', '竖': '豎', '盖': '蓋', '厕': '廁', '仓': '倉', '桥': '橋', '筑': '築',
  '扫': '掃', '饰': '飾', '墙': '牆', '挂': '掛', '买': '買', '车': '車', '产': '產', '佣': '傭',
  '货': '貨', '机': '機', '经': '經', '络': '絡', '酿': '釀', '铸': '鑄', '种': '種', '渔': '漁',
  '结': '結', '网': '網', '习': '習', '艺': '藝', '学': '學', '发': '髮', '见': '見', '针': '針',
  '头': '頭', '猎': '獵', '会': '會', '亲': '親', '医': '醫', '词': '詞', '讼': '訟', '库': '庫',
  '诸': '諸', '馀': '餘', '丧': '喪', '断': '斷', '蚁': '蟻', '涂': '塗', '稠': '稠', '宁': '寧',
  '动': '動', '坏': '壞', '补': '補', '马': '馬', '财': '財', '酝': '醞', '养': '養', '贵': '貴',
  '疗': '療', '无': '無'
};

function toTraditional(text: string): string {
  return Array.from(String(text)).map((c) => TC[c] ?? c).join('');
}

let loadPromise: Promise<LunarGlobal | null> | null = null;

export function loadLunar(): Promise<LunarGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.Lunar) return Promise.resolve(window.Lunar);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<LunarGlobal | null>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-lunar-loader="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Lunar ?? null), { once: true });
      existing.addEventListener('error', () => { loadPromise = null; resolve(null); }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = './lunar.js';
    script.async = true;
    script.dataset.lunarLoader = '1';
    script.onload = () => resolve(window.Lunar ?? null);
    script.onerror = () => {
      loadPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function getAlmanacInfo(dateStr: string): AlmanacInfo | null {
  if (typeof window === 'undefined' || !window.Lunar) return null;
  try {
    const d = new Date(`${dateStr}T12:00:00`);
    const lunar = window.Lunar.fromDate(d);
    return {
      lunarText: `農曆 ${toTraditional(lunar.getMonthInChinese())}月${toTraditional(lunar.getDayInChinese())} · ${lunar.getYearInGanZhi()}年 ${lunar.getDayInGanZhi()}日`,
      yi: lunar.getDayYi().map(toTraditional),
      ji: lunar.getDayJi().map(toTraditional)
    };
  } catch {
    return null;
  }
}
