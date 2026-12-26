<script lang="ts">
  import { appStore } from '../../stores/app.svelte';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let salary = $state('');
  let dead = $state('');

  $effect(() => {
    const dlg = dialogEl;
    if (!dlg) return;
    if (appStore.setupDialogOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  });

  function handleSave() {
    appStore.saveSetup(salary, dead);
  }
</script>

<dialog
  bind:this={dialogEl}
  id="setupDialog"
  class="lsa-dialog"
  oncancel={(e) => e.preventDefault()}
>
  <h3>{appStore.tr('首次設定')}</h3>
  <p>{appStore.tr('填寫基本月薪同死鐘，先可以準確計超時津薪同累計工時。')}</p>
  <label>
    {appStore.tr('基本月薪')}
    <input type="number" id="setupSalary" min="0" step="1" bind:value={salary} placeholder={appStore.tr('例如 30000')} />
  </label>
  <label>
    {appStore.tr('死鐘（小時）')}
    <input type="number" id="setupDead" min="0" step="0.01" bind:value={dead} placeholder={appStore.tr('例如 10')} />
  </label>
  <button class="primary" onclick={handleSave}>{appStore.tr('確定')}</button>
</dialog>
