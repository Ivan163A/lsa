<script lang="ts">
  import { appStore } from '../../stores/app.svelte';

  const day = $derived(
    appStore.claimDate ? appStore.monthComputed.days.find((x) => x.r.date === appStore.claimDate) ?? null : null
  );
</script>

{#if day}
  <div
    id="claimOverlay"
    class="overlay-backdrop"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) appStore.claimDate = null;
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') appStore.claimDate = null;
    }}
  >
    <div class="tutorial-card">
      {#if day.lsa}
        <h2>{appStore.tr('🍱 可申領')}</h2>
        <div class="sub" style="font-size:14.5px;line-height:1.6;color:var(--text)">
          {appStore.tr('呢日有效時數')} <b>{day.effH} {appStore.tr('小時')}</b>{appStore.tr('，達到 12 小時門檻，係今個月第')}
          <b>{day.count}</b> {appStore.tr('次申領（')}{day.pct}{appStore.tr('）。')}
          <br /><br />
          {appStore.tr('定義：滾動 24 小時期間內有效工作滿 12 小時，即可申領一次膳食津貼。')}
        </div>
      {:else}
        <h2>{appStore.tr('🍱 不可申領')}</h2>
        <div class="sub" style="font-size:14.5px;line-height:1.6;color:var(--text)">
          {appStore.tr('原因：')}<b>{appStore.tr(day.status)}</b>
          <br /><br />
          {appStore.tr('定義：滾動 24 小時期間內有效工作要滿 12 小時，先可以申領一次膳食津貼；未達標則不可申領。')}
        </div>
      {/if}
      <button class="start" onclick={() => (appStore.claimDate = null)}>{appStore.tr('知道')}</button>
    </div>
  </div>
{/if}
