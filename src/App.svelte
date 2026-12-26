<script lang="ts">
  import { onMount } from 'svelte';
  import AlmanacCard from './components/AlmanacCard.svelte';
  import DayEditorCard from './components/DayEditorCard.svelte';
  import HeaderBar from './components/HeaderBar.svelte';
  import MobileBar from './components/MobileBar.svelte';
  import MonthCalendar from './components/MonthCalendar.svelte';
  import PullRefresh from './components/PullRefresh.svelte';
  import SaveToast from './components/SaveToast.svelte';
  import TabDeck from './components/TabDeck.svelte';
  import CalendarDialog from './components/modals/CalendarDialog.svelte';
  import ClaimModal from './components/modals/ClaimModal.svelte';
  import ClearMonthModal from './components/modals/ClearMonthModal.svelte';
  import ImportCsvModal from './components/modals/ImportCsvModal.svelte';
  import SetupDialog from './components/modals/SetupDialog.svelte';
  import ToFullModal from './components/modals/ToFullModal.svelte';
  import TutorialModal from './components/modals/TutorialModal.svelte';
  import VlPickerModal from './components/modals/VlPickerModal.svelte';
  import { appStore } from './stores/app.svelte';

  onMount(() => {
    appStore.init();
    return () => appStore.destroy();
  });
</script>

<PullRefresh />

<div class="wrap">
  <HeaderBar />
  <TabDeck />

  <div class="card main-board">
    <AlmanacCard />
    <div class="desktop-cal" id="calendar">
      <MonthCalendar />
    </div>
    <DayEditorCard />
  </div>

  <footer>
    🍱 {appStore.tr('計算器')} · {appStore.tr('資料按登入帳戶分開儲存，換裝置登入同一帳戶即可同步')}
    <br />
    <a href="./LSA離線計算機.xlsx" download style="font-size:11px;color:var(--muted)">
      {appStore.tr('自己計')}
    </a>
  </footer>
</div>

<MobileBar />
<SaveToast />

<CalendarDialog />
<TutorialModal />
<SetupDialog />
<ClaimModal />
<ClearMonthModal />
<ToFullModal />
<VlPickerModal />
<ImportCsvModal />
