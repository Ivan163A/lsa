import { cleanRow, fmtDT } from './calc';
import { YMD_RE } from './constants';
import { translateText } from './i18n';
import type { ComputedDay, CsvImportParsed, Lang } from './types';

export const CSV_HEADER_ZH =
  '日期,星期,上班,下班,班次開始,班次結束,有效起計,有效時數,LSA,累計,比例,狀態,OT,放取工時,類型,時段,扣減來源,海外課程';
export const CSV_HEADER_EN =
  'Date,Weekday,Start,End,Shift start,Shift end,Effective start,Effective hrs,LSA,Count,Rate,Status,OT,Time taken,Type,Part,DeductFrom,Overseas';

export const CSV_SAMPLE_ZH = `${CSV_HEADER_ZH}
2026-12-01,Tue,730,2106,12-01 07:30,12-01 21:06,12-01 07:30,13.6,1,1,100%,可申領 🍱,4,,work,,both,0
2026-12-02,Wed,730,2106,12-02 07:30,12-02 21:06,12-02 07:30,13.6,1,2,100%,可申領 🍱,4,,work,,both,0`;

export const CSV_SAMPLE_EN = `${CSV_HEADER_EN}
2026-12-01,Tue,730,2106,12-01 07:30,12-01 21:06,12-01 07:30,13.6,1,1,100%,Claimable,4,,work,,both,0`;

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"' && cur === '') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      rows.push(row);
      row = [];
    } else {
      cur += ch;
    }
  }
  if (cur !== '' || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

export function parseImportCSV(rawText: string, nowTs: number = Date.now()): CsvImportParsed {
  const text = rawText.replace(/^\uFEFF/, '');
  const table = parseCSV(text);
  if (!table.length) throw new Error('empty');

  const head = table[0];
  const idx = (name: string) => head.findIndex((h) => String(h).trim() === name);
  const iDate = Math.max(idx('日期'), idx('Date'));
  const iIn = Math.max(idx('上班'), idx('Start'));
  const iOut = Math.max(idx('下班'), idx('End'));
  const iTake = Math.max(idx('放取工時'), idx('Time taken'));
  const iType = Math.max(idx('類型'), idx('Type'));
  const iPart = Math.max(idx('時段'), idx('Part'));
  const iDeduct = Math.max(idx('扣減來源'), idx('DeductFrom'));
  const iOverseas = Math.max(idx('海外課程'), idx('Overseas'));
  if (iDate < 0 || iIn < 0 || iOut < 0) throw new Error('format');

  const cell = (c: string[], i: number) => (i >= 0 ? String(c[i] ?? '').trim() : '');
  const byMonth: CsvImportParsed['byMonth'] = {};

  for (const c of table.slice(1)) {
    const date = cell(c, iDate);
    if (!YMD_RE.test(date)) continue;
    const ym = date.slice(0, 7);
    const sanitized = cleanRow({
      in: cell(c, iIn),
      out: cell(c, iOut),
      take: cell(c, iTake),
      type: cell(c, iType) || 'work',
      part: cell(c, iPart),
      deductFrom: cell(c, iDeduct),
      overseas: cell(c, iOverseas) === '1' ? 1 : 0,
      u: nowTs
    });
    (byMonth[ym] ||= []).push({ date, ...sanitized });
  }

  const months = Object.keys(byMonth).sort();
  if (!months.length) throw new Error('empty');
  return { byMonth, months };
}

export function buildExportCSV(days: ComputedDay[], lang: Lang): string {
  let csv = (lang === 'en' ? CSV_HEADER_EN : CSV_HEADER_ZH) + '\n';
  for (const o of days) {
    const fields = [
      o.r.date,
      o.r.wd,
      o.r.in,
      o.r.out,
      o.startDT ? fmtDT(o.startDT) : '',
      o.endDT ? fmtDT(o.endDT) : '',
      o.effStartDT ? fmtDT(o.effStartDT) : '',
      o.effH !== null ? o.effH : '',
      o.lsa ? '1' : '',
      o.count !== null ? o.count : '',
      o.pct,
      translateText(o.status, lang),
      o.otH,
      o.r.take || '',
      o.r.type || 'work',
      o.r.part || '',
      o.r.deductFrom || 'both',
      o.r.overseas ? 1 : 0
    ];
    csv +=
      fields
        .map((v) => {
          const s = String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',') + '\n';
  }
  return `\ufeff${csv}`;
}

export function triggerCsvDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
