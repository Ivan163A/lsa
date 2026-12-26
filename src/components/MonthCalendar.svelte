<script lang="ts">
  import { shiftYM } from '../lib/calc';
  import { weekdayHeaders } from '../lib/i18n';
  import { appStore } from '../stores/app.svelte';

  let lpTimer: ReturnType<typeof setTimeout> | null = null;
  let lpFired = false;
  let lpX = 0;
  let lpY = 0;

  const headers = $derived(weekdayHeaders(appStore.lang));
  const isCurrentMonth = $derived(appStore.activeMonth === appStore.todayStr.slice(0, 7));
  const leadSlots = $derived.by(() => {
    const first = appStore.monthComputed.days[0];
    if (!first) return 0;
    return (new Date(`${first.r.date}T00:00:00`).getDay() + 6) % 7;
  });
  const calendarDays = $derived(
    appStore.monthComputed.days.map((o) => ({
      o,
      dayNum: parseInt(o.r.date.slice(8), 10),
      isToday: o.r.date === appStore.todayStr,
      isSelected: o.r.date === appStore.selectedDate
    }))
  );

  function cancelLP() {
    if (lpTimer) {
      clearTimeout(lpTimer);
      lpTimer = null;
    }
  }

  function onPointerDown(e: PointerEvent, date: string) {
    if (e.button !== 0) {
      lpFired = false;
      return;
    }
    lpFired = false;
    lpX = e.clientX;
    lpY = e.clientY;
    cancelLP();
    lpTimer = setTimeout(() => {
      lpFired = true;
      navigator.vibrate?.(30);
      if (confirm(`${appStore.tr('清除')} ${date} ?`)) {
        appStore.clearDay(date);
      }
    }, 600);
  }

  function onPointerMove(e: PointerEvent) {
    if (lpTimer && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) {
      cancelLP();
    }
  }

  function onCellClick(e: MouseEvent, date: string) {
    if (lpFired) {
      e.stopPropagation();
      e.preventDefault();
      lpFired = false;
      return;
    }
    appStore.selectDay(date, true);
  }

  function onContextMenu(e: MouseEvent, date: string) {
    e.preventDefault();
    cancelLP();
    if (lpFired) return;
    if (confirm(`${appStore.tr('清除')} ${date} ?`)) {
      appStore.clearDay(date);
    }
  }
</script>

<div class="cal-nav">
  <button
    type="button"
    class="cal-nav-btn"
    aria-label={appStore.tr('上一月')}
    title={appStore.tr('上一月')}
    onclick={() => void appStore.buildMonth(shiftYM(appStore.activeMonth, -1))}
  >‹</button>
  <div class="cal-nav-title">
    <span>{appStore.activeMonth}</span>
    {#if !isCurrentMonth}
      <button
        type="button"
        class="cal-today-btn"
        onclick={() => void appStore.goToday()}
      >{appStore.tr('回到今月')}</button>
    {/if}
  </div>
  <button
    type="button"
    class="cal-nav-btn"
    aria-label={appStore.tr('下一月')}
    title={appStore.tr('下一月')}
    onclick={() => void appStore.buildMonth(shiftYM(appStore.activeMonth, 1))}
  >›</button>
</div>

<div class="cal">
  {#each headers as h (h)}
    <div class="cal-head">{h}</div>
  {/each}

  {#each { length: leadSlots } as _, idx (`lead-${idx}`)}
    <div></div>
  {/each}

  {#each calendarDays as item (item.o.r.date)}
    <button
      type="button"
      class={['cal-cell', { today: item.isToday, selected: item.isSelected, warn: item.o.overLimit }]}
      onpointerdown={(e) => onPointerDown(e, item.o.r.date)}
      onpointerup={cancelLP}
      onpointercancel={cancelLP}
      onpointermove={onPointerMove}
      onclick={(e) => onCellClick(e, item.o.r.date)}
      oncontextmenu={(e) => onContextMenu(e, item.o.r.date)}
    >
      <div class="d">{item.dayNum}</div>
      {#if item.isToday}
        <div class="today-tag">{appStore.tr('今日')}</div>
      {/if}
      <div class="lsa">
        {#if item.o.lsa}
          <span class="plus">✓ 🍱</span>
        {:else if item.o.startDT}
          <span class="minus">✗</span>
        {:else}
          <span style="color:var(--off)">—</span>
        {/if}
      </div>
      {#if item.o.r.type === 'MT'}
        <div class="earn">✚ MT{item.o.r.part ? ` ${item.o.r.part}` : ''}</div>
      {:else if item.o.r.type === 'VL'}
        <div class="earn">🏖 VL</div>
      {:else if item.o.r.type === 'TO'}
        <div class="earn">TO{item.o.r.part ? ` ${item.o.r.part}` : ''}</div>
      {:else if item.o.r.type === 'CC'}
        <div class="earn">{appStore.tr('👶 育兒假')}</div>
      {/if}
      {#if item.o.otH > 0}
        <div class="earn plus">+{item.o.otH}</div>
      {/if}
      {#if item.o.takeTotal > 0}
        <div class="earn minus">-{item.o.takeTotal}</div>
      {/if}
      <div class="cum">{appStore.tr(`累計 ${item.o.totalRemain}`)}</div>
    </button>
  {/each}
</div>
