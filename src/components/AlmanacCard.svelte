<script lang="ts">
  import { fmtHM, parseTime } from '../lib/calc';
  import { appStore } from '../stores/app.svelte';

  const MONTHS_EN = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
  ];
  const MONTHS_ZH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  const WEEKS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const WEEKS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const dateObj = $derived(new Date(`${appStore.selectedDate}T12:00:00`));
  const year = $derived(dateObj.getFullYear());
  const monthEn = $derived(MONTHS_EN[dateObj.getMonth()]);
  const monthZh = $derived(appStore.lang === 'en' ? '' : MONTHS_ZH[dateObj.getMonth()]);
  const dayNum = $derived(dateObj.getDate());
  const weekText = $derived(
    appStore.lang === 'en' ? WEEKS_EN[dateObj.getDay()] : WEEKS_ZH[dateObj.getDay()]
  );

  const infoText = $derived.by(() => {
    const r = appStore.rows.find((x) => x.date === appStore.selectedDate);
    if (!r) return '';
    const isFullLeave = (r.type === 'TO' || r.type === 'VL' || r.type === 'CC') && !r.part;
    if (isFullLeave) {
      if (r.type === 'TO') return appStore.tr('TO 全日');
      if (r.type === 'CC') return appStore.tr('👶 育兒假');
      return 'VL';
    }
    const inM = parseTime(r.in);
    const outM = parseTime(r.out);
    if (inM !== null) {
      return fmtHM(inM) + (outM !== null ? ` – ${fmtHM(outM)}` : '');
    }
    if (r.type && r.type !== 'work') {
      return r.type + (r.part ? ` ${r.part}` : '');
    }
    return '';
  });
</script>

<div id="bigDate">
  <div class="bd-grid">
    <div id="bdYi" class="yiji-col">
      {#if appStore.almanac}
        <b>宜</b>
        <div class="yiji-list">
          {#each appStore.almanac.yi as item, idx (`yi-${idx}`)}
            <span>{item}</span>
          {/each}
        </div>
      {/if}
    </div>

    <div class="bd-centre">
      <div class="bd-top">
        <span id="bdYear">{year}</span>
        <span id="bdMonthEn">{monthEn}</span>
        <span id="bdMonthZh">{monthZh}</span>
      </div>
      <div class="bd-day" id="bdDay">{dayNum}</div>
      <div class="bd-week" id="bdWeek">{weekText}</div>
      <div id="bdLunar">{appStore.almanac?.lunarText ?? ''}</div>
      <div class="bd-info" id="bdInfo">{infoText}</div>
      <button id="calToggle" onclick={() => (appStore.calDialogOpen = true)}>
        {appStore.tr('📅 月曆')}
      </button>
    </div>

    <div id="bdJi" class="yiji-col">
      {#if appStore.almanac}
        <b>忌</b>
        <div class="yiji-list">
          {#each appStore.almanac.ji as item, idx (`ji-${idx}`)}
            <span>{item}</span>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
