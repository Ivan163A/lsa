<script lang="ts">
  import { appStore } from '../../stores/app.svelte';

  let cancelBtn: HTMLButtonElement | undefined = $state();

  $effect(() => {
    if (appStore.clearMonthYm !== null && cancelBtn) {
      cancelBtn.focus();
    }
  });
</script>

{#if appStore.clearMonthYm !== null}
  <div
    id="clearMonthOverlay"
    class="overlay-backdrop high"
    role="dialog"
    aria-modal="true"
    aria-labelledby="clearMonthTitle"
    aria-describedby="clearMonthWarn"
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) appStore.cancelClearMonth();
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') appStore.cancelClearMonth();
    }}
  >
    <div class="tutorial-card">
      <h2 id="clearMonthTitle">{appStore.tr(`確定要清空 ${appStore.clearMonthYm} 成個月嘅紀錄？`)}</h2>
      <p id="clearMonthWarn">⚠️ {appStore.tr('清空之後數據就不能還原。')}</p>
      <div class="clear-month-actions">
        <button type="button" id="clearMonthConfirm" onclick={() => appStore.confirmClearMonth()}>
          {appStore.tr(`確定清空 ${appStore.clearMonthYm}`)}
        </button>
        <button bind:this={cancelBtn} type="button" id="clearMonthCancel" onclick={() => appStore.cancelClearMonth()}>
          {appStore.tr('取消')}
        </button>
      </div>
    </div>
  </div>
{/if}
