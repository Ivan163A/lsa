<script lang="ts">
  import { weekdayHeaders } from '../../lib/i18n';
  import type { DayPart } from '../../lib/types';
  import { appStore } from '../../stores/app.svelte';

  let vlStart = $state<string | null>(null);
  let vlStartPart = $state<DayPart>('');
  let vlEnd = $state<string | null>(null);
  let vlEndPart = $state<DayPart>('');
  let lastOpened = $state<string | null>(null);

  $effect(() => {
    const opened = appStore.vlPickerDate;
    if (opened !== lastOpened) {
      lastOpened = opened;
      if (opened) {
        vlStart = opened;
        vlStartPart = '';
        vlEnd = null;
        vlEndPart = '';
      }
    }
  });

  const headers = $derived(weekdayHeaders(appStore.lang));
  const leadSlots = $derived.by(() => {
    const first = appStore.rows[0];
    if (!first) return 0;
    return (new Date(`${first.date}T12:00:00`).getDay() + 6) % 7;
  });

  function pickDate(date: string) {
    if (!vlStart || date < vlStart || date === vlStart) {
      vlStart = date;
      vlEnd = null;
    } else {
      vlEnd = date;
    }
  }

  function handleConfirm() {
    if (!vlStart) return;
    appStore.confirmVLRange(vlStart, vlStartPart, vlEnd, vlEndPart);
  }
</script>

{#if appStore.vlPickerDate !== null}
  <div id="vlOverlay" class="overlay-backdrop" role="dialog" aria-modal="true">
    <div class="tutorial-card">
      <h2>{appStore.tr('🏖 VL 年假')}</h2>
      <div class="sub" id="vlHint">
        {#if vlStart && !vlEnd}
          {appStore.tr(`第一日 ${vlStart}：揀 AM／PM／全日，撳「確定」只放當日；或點選另一日橫跨放長假。`)}
        {:else if vlStart && vlEnd}
          {appStore.tr(`${vlStart} 至 ${vlEnd}：最後一日揀 AM／PM／全日，再撳「確定」。`)}
        {:else}
          {appStore.tr('點選第一日，再揀 AM／PM／全日；撳「確定」只放當日，點選另一日就係橫跨一段長假期。')}
        {/if}
      </div>

      <div id="vlCal" style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:12px 0">
        {#each headers as h (h)}
          <div class="cal-head">{h}</div>
        {/each}
        {#each { length: leadSlots } as _, idx (`vl-lead-${idx}`)}
          <div></div>
        {/each}
        {#each appStore.rows as r (r.date)}
          {@const d = parseInt(r.date.slice(8), 10)}
          {@const inRange = !!(vlStart && vlEnd && r.date >= vlStart && r.date <= vlEnd)}
          {@const isEdge = r.date === vlStart || r.date === vlEnd}
          <button
            type="button"
            onclick={() => pickDate(r.date)}
            style="padding:10px 0;border-radius:12px;border:1px solid var(--line);font-weight:{isEdge ? 800 : 500};background:{isEdge ? 'var(--blue)' : inRange ? 'var(--bg1)' : 'var(--card)'};color:{isEdge ? '#fff' : 'var(--text)'}"
          >{d}</button>
        {/each}
      </div>

      {#if vlStart && !vlEnd}
        <div id="vlPartRow" class="scroll-row">
          {#each (['AM', 'PM', ''] as const) as part (part || 'full')}
            <button
              type="button"
              class:active={vlStartPart === part}
              onclick={() => (vlStartPart = part)}
            >{part || appStore.tr('全日')}</button>
          {/each}
        </div>
      {:else if vlStart && vlEnd}
        <div id="vlPartRow" class="scroll-row">
          {#each (['AM', 'PM', ''] as const) as part (part || 'full')}
            <button
              type="button"
              class:active={vlEndPart === part}
              onclick={() => (vlEndPart = part)}
            >{part || appStore.tr('全日')}</button>
          {/each}
        </div>
      {/if}

      <div style="display:flex;gap:10px;margin-top:16px">
        <button class="start secondary" style="margin:0;flex:1" onclick={() => appStore.closeVlPicker()}>
          {appStore.tr('取消')}
        </button>
        <button class="start" style="margin:0;flex:2" onclick={handleConfirm}>
          {appStore.tr('確定')}
        </button>
      </div>
    </div>
  </div>
{/if}
