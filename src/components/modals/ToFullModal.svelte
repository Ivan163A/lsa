<script lang="ts">
  import { appStore } from '../../stores/app.svelte';
</script>

{#if appStore.toFullDate !== null}
  <div
    id="toFullOverlay"
    class="overlay-backdrop mid"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) appStore.closeTOFull();
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') appStore.closeTOFull();
    }}
  >
    <div class="tutorial-card">
      <h2>{appStore.tr('TO 全日 9小時36分')}</h2>
      {#if appStore.toFullShortText}
        <div id="toFullShort" style="color:var(--warn-text);font-weight:700;margin-top:6px">
          {appStore.tr(appStore.toFullShortText)}
        </div>
      {/if}
      <div style="display:grid;gap:10px;margin-top:14px">
        <button onclick={() => appStore.confirmTOFull('dead')}>
          {appStore.tr('先扣固定')}<br /><small>{appStore.tr('不足自動補生鐘')}</small>
        </button>
        <button onclick={() => appStore.confirmTOFull('live')}>
          {appStore.tr('先扣生鐘')}<br /><small>{appStore.tr('不足會詢問補扣')}</small>
        </button>
        <button onclick={() => appStore.closeTOFull()}>{appStore.tr('取消')}</button>
      </div>
    </div>
  </div>
{/if}
