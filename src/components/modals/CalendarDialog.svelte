<script lang="ts">
  import { appStore } from '../../stores/app.svelte';
  import MonthCalendar from '../MonthCalendar.svelte';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let downOutside = false;

  $effect(() => {
    const dlg = dialogEl;
    if (!dlg) return;
    if (appStore.calDialogOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  });

  function isOutside(dlg: HTMLDialogElement, x: number, y: number): boolean {
    const r = dlg.getBoundingClientRect();
    return x < r.left || x > r.right || y < r.top || y > r.bottom;
  }

  function handlePointerDown(e: PointerEvent) {
    const dlg = dialogEl;
    downOutside = !!dlg && dlg.open && isOutside(dlg, e.clientX, e.clientY);
  }

  function handleClick(e: MouseEvent) {
    const dlg = dialogEl;
    const wasOut = downOutside;
    downOutside = false;
    if (dlg && dlg.open && wasOut && isOutside(dlg, e.clientX, e.clientY)) {
      appStore.calDialogOpen = false;
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  id="calDialog"
  class="lsa-dialog"
  onclose={() => (appStore.calDialogOpen = false)}
  onpointerdown={handlePointerDown}
  onclick={handleClick}
>
  <div class="cd-head">
    <b>{appStore.tr('月曆')}</b>
    <button type="button" onclick={() => (appStore.calDialogOpen = false)} aria-label={appStore.tr('關閉')}>✕</button>
  </div>
  <div id="cdBody">
    {#if appStore.calDialogOpen}
      <MonthCalendar />
    {/if}
  </div>
</dialog>
