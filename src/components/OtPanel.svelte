<script lang="ts">
  import { fmtDeadHM } from '../lib/calc';
  import { CFG } from '../lib/constants';
  import { appStore } from '../stores/app.svelte';

  let deadEl: HTMLInputElement | undefined = $state();
  let salEl: HTMLInputElement | undefined = $state();
  let retainEl: HTMLInputElement | undefined = $state();
  let deadPreview = $state<number | null>(null);

  const locked = $derived(appStore.setupDone && !appStore.setupUnlocked);
  const deadDisplay = $derived(fmtDeadHM(deadPreview ?? appStore.deadHours, appStore.lang));

  function handleUnlock() {
    appStore.setupUnlocked = true;
    setTimeout(() => salEl?.focus(), 0);
  }

  function handleBlur(e: FocusEvent, other: HTMLInputElement | undefined) {
    if (!appStore.setupDone || !appStore.setupUnlocked) return;
    if (e.relatedTarget !== other) {
      appStore.setupUnlocked = false;
    }
  }
</script>

<div class="card" id="panel-ot">
  <div class="summary ot-big" id="otSummary">
    <div class="stat">
      <span>{appStore.tr('固定餘額')}</span>
      <b>{appStore.monthComputed.ot.deadRemain}</b>
    </div>
    <div class="stat">
      <span>{appStore.tr('生鐘（當月）')}</span>
      <b>{appStore.monthComputed.ot.payLive}</b>
      {#if appStore.monthComputed.ot.effectiveRetain > 0}
        <small class="retain-note">
          {appStore.lang === 'en'
            ? `Retained ${appStore.monthComputed.ot.effectiveRetain}h → next dead`
            : `已留 ${appStore.monthComputed.ot.effectiveRetain}h → 下月死鐘`}
        </small>
      {/if}
    </div>
    <div class="stat">
      <span>{appStore.tr('超時金 $')}</span>
      <b>${appStore.monthComputed.ot.otPay.toLocaleString()}</b>
    </div>
    <div class={['stat', { 'over-limit': appStore.monthComputed.ot.overLimit }]} style="grid-column:1/-1">
      <span>{appStore.tr('總餘額')} {appStore.monthComputed.ot.totalRemain} / {CFG.balanceLimit}</span>
    </div>
  </div>

  <details class="fold">
    <summary>{appStore.tr('設定 ▾')}</summary>
    <div class="dead-row">
      <label>
        {appStore.tr('死鐘')}
        <input
          bind:this={deadEl}
          type="number"
          id="deadHours"
          min="0"
          step="0.01"
          value={appStore.deadHours}
          readonly={locked}
          title={locked ? appStore.tr('首次設定已填寫') : ''}
          oninput={(e) => (deadPreview = parseFloat(e.currentTarget.value) || 0)}
          onchange={(e) => {
            deadPreview = null;
            appStore.onDeadChange(e.currentTarget.value);
            e.currentTarget.value = String(appStore.deadHours);
          }}
          onblur={(e) => handleBlur(e, salEl)}
        />
        <small id="deadHM">{deadDisplay}</small>
      </label>

      <label>
        {appStore.tr('基本月薪')}
        <input
          bind:this={salEl}
          type="number"
          id="totalSalary"
          min="0"
          step="1"
          value={appStore.totalSalary}
          readonly={locked}
          title={locked ? appStore.tr('首次設定已填寫') : ''}
          onchange={(e) => {
            appStore.onSalaryChange(e.currentTarget.value);
            e.currentTarget.value = String(appStore.totalSalary);
          }}
          onblur={(e) => handleBlur(e, deadEl)}
        />
        {#if locked}
          <button
            id="unlockBtn"
            type="button"
            style="padding:6px 12px;font-size:13px;border-radius:999px"
            onclick={handleUnlock}
          >{appStore.tr('✎ 修改')}</button>
        {/if}
      </label>

      <label>
        {appStore.tr('保留生鐘')}
        <input
          bind:this={retainEl}
          type="number"
          id="retainHours"
          min="0"
          step="0.5"
          value={appStore.retainHours}
          onchange={(e) => {
            appStore.onRetainChange(e.currentTarget.value);
            e.currentTarget.value = String(appStore.retainHours);
          }}
        />
      </label>
    </div>
  </details>
</div>
