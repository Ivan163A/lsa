<script lang="ts">
  import { appStore } from '../stores/app.svelte';
</script>

<div class="card" id="panel-stats">
  <div class="summary" id="summary">
    <div class="summary-bar" style="grid-column:1/-1">
      <div>
        <span class="big">
          {appStore.lang === 'en'
            ? `🍱 ${appStore.monthComputed.lsa.total} claims`
            : `🍱 ${appStore.monthComputed.lsa.total} 次`}
        </span>
        <div class="detail">
          {appStore.lang === 'en'
            ? `Full ${appStore.monthComputed.lsa.full} · Half ${appStore.monthComputed.lsa.half} · Worked ${appStore.monthComputed.lsa.workedDays} days`
            : `全 ${appStore.monthComputed.lsa.full} · 半 ${appStore.monthComputed.lsa.half} · 工作 ${appStore.monthComputed.lsa.workedDays} 日`}
        </div>
      </div>
      <div class="amount">${appStore.monthComputed.lsa.mealAmount.toLocaleString()}</div>
    </div>
  </div>
</div>
