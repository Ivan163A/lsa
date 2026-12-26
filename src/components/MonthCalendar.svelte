<script lang="ts">
  import { weekdayHeaders } from '../lib/i18n';
  import { appStore } from '../stores/app.svelte';

  let lpTimer: ReturnType<typeof setTimeout> | null = null;
  let lpFired = false;
  let lpX = 0;
  let lpY = 0;

  const headers = $derived(weekdayHeaders(appStore.lang));
  const leadSlots = $derived.by(() => {
    const first = appStore.monthComputed.days[0];
    if (!first) return 0;
    return (new Date(`${first.r.date}T00:00:00`).getDay() + 6) % 7;
  });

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

<div class="cal">
  {#each headers as h (h)}
    <div class="cal-head">{h}</div>
  {/each}

  {#each { length: leadSlots } as _, idx (`lead-${idx}`)}
    <div></div>
  {/each}

  {#each appStore.monthComputed.days as o (o.r.date)}
    {@const dayNum = parseInt(o.r.date.slice(8), 10)}
    {@const isToday = o.r.date === appStore.todayStr}
    {@const isSelected = o.r.date === appStore.selectedDate}
    <button
      type="button"
      class="cal-cell"
      class:today={isToday}
      class:selected={isSelected}
      class:warn={o.overLimit}
      onpointerdown={(e) => onPointerDown(e, o.r.date)}
      onpointerup={cancelLP}
      onpointercancel={cancelLP}
      onpointermove={onPointerMove}
      onclick={(e) => onCellClick(e, o.r.date)}
      oncontextmenu={(e) => onContextMenu(e, o.r.date)}
    >
      <div class="d">{dayNum}</div>
      {#if isToday}
        <div class="today-tag">{appStore.tr('今日')}</div>
      {/if}
      <div class="lsa">
        {#if o.lsa}
          <span class="plus">✓ 🍱</span>
        {:else if o.startDT}
          <span class="minus">✗</span>
        {:else}
          <span style="color:var(--off)">—</span>
        {/if}
      </div>
      {#if o.r.type === 'MT'}
        <div class="earn">✚ MT{o.r.part ? ` ${o.r.part}` : ''}</div>
      {:else if o.r.type === 'VL'}
        <div class="earn">🏖 VL</div>
      {:else if o.r.type === 'TO'}
        <div class="earn">TO{o.r.part ? ` ${o.r.part}` : ''}</div>
      {:else if o.r.type === 'CC'}
        <div class="earn">{appStore.tr('👶 育兒假')}</div>
      {/if}
      {#if o.otH > 0}
        <div class="earn plus">+{o.otH}</div>
      {/if}
      {#if o.takeTotal > 0}
        <div class="earn minus">-{o.takeTotal}</div>
      {/if}
      <div class="cum">{appStore.tr(`累計 ${o.totalRemain}`)}</div>
    </button>
  {/each}
</div>
