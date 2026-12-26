<script lang="ts">
  import { CSV_SAMPLE_EN, CSV_SAMPLE_ZH, triggerCsvDownload } from '../../lib/csv';
  import { appStore } from '../../stores/app.svelte';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let fileInputEl: HTMLInputElement | undefined = $state();
  let downOutside = false;

  $effect(() => {
    const dlg = dialogEl;
    if (!dlg) return;
    if (appStore.importDialogOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  });

  function isOutside(dlg: HTMLDialogElement, x: number, y: number): boolean {
    const r = dlg.getBoundingClientRect();
    return x < r.left || x > r.right || y < r.top || y > r.bottom;
  }

  function downloadSample() {
    const content = `\ufeff${appStore.lang === 'en' ? CSV_SAMPLE_EN : CSV_SAMPLE_ZH}\n`;
    triggerCsvDownload(content, 'LSA_sample.csv');
  }

  function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await appStore.importCSVText(String(reader.result ?? ''));
      input.value = '';
    };
    reader.readAsText(file);
  }
</script>

<input
  bind:this={fileInputEl}
  type="file"
  id="csvFile"
  accept=".csv,text/csv"
  hidden
  onchange={handleFileChange}
/>

<dialog
  bind:this={dialogEl}
  id="importDialog"
  class="lsa-dialog"
  onclose={() => (appStore.importDialogOpen = false)}
  onpointerdown={(e) => {
    downOutside = !!dialogEl && dialogEl.open && isOutside(dialogEl, e.clientX, e.clientY);
  }}
  onclick={(e) => {
    const wasOut = downOutside;
    downOutside = false;
    if (dialogEl && dialogEl.open && wasOut && isOutside(dialogEl, e.clientX, e.clientY)) {
      appStore.importDialogOpen = false;
    }
  }}
>
  <h3>{appStore.tr('匯入 CSV')}</h3>
  <p>{appStore.tr('格式同匯出相同，可下載範例改完再匯入。')}</p>
  <pre id="csvSample" hidden>{CSV_SAMPLE_ZH}</pre>
  <p>{appStore.tr('匯入時會問搬到邊個月，日子按日期對應。')}</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
    <button
      class="primary"
      onclick={() => {
        appStore.importDialogOpen = false;
        fileInputEl?.click();
      }}
    >{appStore.tr('揀 CSV 檔')}</button>
    <button onclick={downloadSample}>{appStore.tr('⬇️ 範例')}</button>
    <button onclick={() => (appStore.importDialogOpen = false)}>{appStore.tr('取消')}</button>
  </div>
</dialog>
