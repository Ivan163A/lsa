<script lang="ts">
  import { appStore } from '../stores/app.svelte';
</script>

<div id="mobileBar" class={{ 'show-break': appStore.showMobileBreak }}>
  <div id="mobileStats">
    <button
      id="msPay"
      type="button"
      style="border:0;background:transparent;padding:0;font:inherit;color:inherit"
      title={appStore.tr('拆解')}
      onclick={() => (appStore.showMobileBreak = !appStore.showMobileBreak)}
    >
      💰 ${appStore.mobileMetrics.pay.toLocaleString()}
    </button>
    <span id="msDay">
      {appStore.mobileMetrics.dayAmt ? `+$${appStore.mobileMetrics.dayAmt.toLocaleString()}` : ''}
    </span>
    {#if appStore.showMobileBreak}
      <span id="msBreak">
        {appStore.tr(
          `超時 $${appStore.mobileMetrics.otPay.toLocaleString()} + 🍱 $${appStore.mobileMetrics.meal.toLocaleString()} + 月薪 $${(appStore.totalSalary || 0).toLocaleString()}`
        )}
      </span>
    {/if}
    <span id="msLive">{appStore.tr('生鐘')} {appStore.mobileMetrics.live}</span>
  </div>

  <div id="mobileNav">
    <button onclick={() => appStore.stepDay(-1)}>‹</button>
    <button id="mobileToday" onclick={() => appStore.goToday()}>
      {appStore.selectedDate.slice(5)}
    </button>
    <button onclick={() => appStore.stepDay(1)}>›</button>
    <button
      id="mobileEditBtn"
      class={{ open: appStore.quickEditOpen }}
      onclick={() => appStore.toggleQuickEdit()}
      aria-label={appStore.tr('快捷編輯')}
    >
      <span class="chev"></span>
    </button>
  </div>

  {#if appStore.quickEditOpen}
    <div id="quickEdit">
      <div class="qe-title" id="qeTitle">{appStore.selectedDate}</div>
      <div class="qe-row">
        <button onclick={() => appStore.quickSet('in', '730')}>{appStore.tr('07:30 上班')}</button>
        <button onclick={() => appStore.quickSet('in', '830')}>{appStore.tr('08:30 上班')}</button>
      </div>
      <div class="qe-row">
        <button onclick={() => appStore.quickSet('out', '1806')}>{appStore.tr('18:06 下班')}</button>
        <button onclick={() => appStore.quickSet('out', '2106')}>{appStore.tr('21:06 下班')}</button>
      </div>
      <div class="qe-row">
        <button onclick={() => appStore.quickLeave('TO')}>{appStore.tr('TO 放假')}</button>
        <button onclick={() => appStore.quickLeave('VL')}>{appStore.tr('VL 年假')}</button>
        <button onclick={() => appStore.quickLeave('work')}>{appStore.tr('上班日')}</button>
      </div>
    </div>
  {/if}
</div>
