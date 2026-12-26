<script lang="ts">
  import { appStore } from '../stores/app.svelte';

  let vlStart = $state('');
  let vlBase = $state<number>(0);
  let vlYearly = $state<number>(22);
  let vlCap = $state<number>(66);
  let ovFrom = $state('');
  let ovTo = $state('');

  $effect(() => {
    const v = appStore.vl;
    if (document.activeElement?.id !== 'vlStart') vlStart = v.start || '';
    if (document.activeElement?.id !== 'vlBase') vlBase = v.base != null ? v.base : 0;
    if (document.activeElement?.id !== 'vlYearly') vlYearly = v.yearly != null ? v.yearly : 22;
    if (document.activeElement?.id !== 'vlCap') vlCap = v.cap != null ? v.cap : 66;
  });

  function handleSave() {
    appStore.saveVlSettings({ start: vlStart, base: vlBase, yearly: vlYearly, cap: vlCap });
  }

  function handleAddOverseas() {
    if (appStore.addOverseas(ovFrom, ovTo)) {
      ovFrom = '';
      ovTo = '';
    }
  }
</script>

<div class="card" id="panel-vl">
  <div>{appStore.tr('今日年假餘額')}</div>
  <div class="vl-balance"><span id="vlBalance">{appStore.vlSummary.balance.toFixed(2)}</span> {appStore.tr('天')}</div>

  <div id="vlInfo" class="alert-warning">
    {#if appStore.vlSummary.capReached}
      {appStore.tr('已達積存上限（爆假）')}{appStore.vlSummary.planned ? ` · ${appStore.tr(`已排未放 ${appStore.vlSummary.planned} 天`)}` : ''}
    {:else}
      {appStore.tr(`距爆假 ${appStore.vlSummary.fillDays} 天（${appStore.vlSummary.fillDate}）`)}{appStore.vlSummary.planned ? ` · ${appStore.tr(`已排未放 ${appStore.vlSummary.planned} 天`)}` : ''}
    {/if}
  </div>

  <details class="fold">
    <summary>{appStore.tr('起始設定 ▾')}</summary>
    <div id="vlSettings">
      <div class="dead-row">
        <label>{appStore.tr('起始日期')}<input type="date" id="vlStart" bind:value={vlStart} /></label>
        <label>{appStore.tr('起始天數')}<input type="number" id="vlBase" step="0.5" bind:value={vlBase} /></label>
        <label>{appStore.tr('每年天數')}<input type="number" id="vlYearly" step="0.5" bind:value={vlYearly} /></label>
        <label>{appStore.tr('積存上限')}<input type="number" id="vlCap" step="0.5" bind:value={vlCap} /></label>
      </div>
      <button class="vl-action" style="margin-top:10px" onclick={handleSave}>{appStore.tr('儲存')}</button>
    </div>
  </details>

  <details class="fold">
    <summary>{appStore.tr('✈️ 海外課程 ▾')}</summary>
    <div id="overseasBox">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <label style="flex:1;min-width:130px;display:flex;flex-direction:column;gap:4px;font-size:13px">
          {appStore.tr('開始')}
          <input type="date" id="ovFrom" bind:value={ovFrom} style="width:100%" />
        </label>
        <label style="flex:1;min-width:130px;display:flex;flex-direction:column;gap:4px;font-size:13px">
          {appStore.tr('結束')}
          <input type="date" id="ovTo" bind:value={ovTo} style="width:100%" />
        </label>
      </div>
      <button class="vl-action" style="margin-top:8px" onclick={handleAddOverseas}>
        {appStore.tr('加入海外課程期間')}
      </button>
      <div id="ovList" style="margin-top:8px">
        {#if appStore.vl.overseasPeriods && appStore.vl.overseasPeriods.length > 0}
          {#each appStore.vl.overseasPeriods as pr, i (`${pr.from}-${pr.to}-${i}`)}
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:4px 0">
              <span>{pr.from} {appStore.tr('至')} {pr.to}</span>
              <button class="vl-action" style="padding:6px 12px;min-height:36px" onclick={() => appStore.delOverseas(i)}>
                {appStore.tr('刪除')}
              </button>
            </div>
          {/each}
        {:else}
          <div style="opacity:.7">{appStore.tr('未設定海外課程期間')}</div>
        {/if}
      </div>
      <div id="ovDays" style="margin-top:6px;font-weight:600">
        {appStore.tr(`海外課程不累積：${appStore.vlSummary.overseasDays} 日`)}
      </div>
    </div>
  </details>

  {#if appStore.currentUser && !appStore.prevLoaded}
    <div id="vlRecords" style="margin-top:10px;font-size:13px;color:var(--warn-text)">
      {appStore.tr('⚠雲端月份未載入完成，已用年假可能少計。')}
    </div>
  {/if}
</div>
