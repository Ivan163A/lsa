<script lang="ts">
  import { onMount } from 'svelte';
  import { YM_RE } from '../lib/constants';
  import { isSupabaseConfigured } from '../lib/supabase';
  import { appStore } from '../stores/app.svelte';

  let email = $state('');
  let password = $state('');

  onMount(() => {
    if (isSupabaseConfigured) void appStore.ensureAuthInitialized();
  });

  const isStandalone = $derived(
    typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );

  const authText = $derived.by(() => {
    if (!isSupabaseConfigured) return appStore.tr('未設定 Supabase（見 README.md），而家係離線模式。');
    if (appStore.currentUser) {
      return appStore.tr(`已登入：${appStore.currentUser.email || appStore.currentUser.id}，資料會自動同步。`);
    }
    return appStore.tr('未登入：資料只會留喺呢部裝置，註冊／登入後會自動儲存同步。');
  });
</script>

<div class="card" id="panel-auth">
  <div class="authbar">
    <div class="grow" id="authStatus">{authText}</div>
    <span class="hint sync-inline" id="syncStatus">{appStore.syncStatus ? appStore.tr(appStore.syncStatus) : ''}</span>
    {#if appStore.currentUser}
      <button id="logoutBtn" onclick={() => appStore.signOut()}>{appStore.tr('登出')}</button>
    {/if}
  </div>

  {#if !appStore.currentUser && isSupabaseConfigured}
    <div id="authForm" style="margin-top:14px">
      <div class="toolbar wrap-row">
        <input
          type="email"
          id="authEmail"
          bind:value={email}
          placeholder={appStore.tr('電郵地址')}
          autocomplete="email"
          onkeydown={(e) => e.key === 'Enter' && appStore.signInEmail(email, password)}
          style="flex:1;min-width:190px"
        />
        <input
          type="password"
          id="authPassword"
          bind:value={password}
          placeholder={appStore.tr('密碼（最少 6 位）')}
          autocomplete="current-password"
          onkeydown={(e) => e.key === 'Enter' && appStore.signInEmail(email, password)}
          style="flex:1;min-width:160px"
        />
      </div>
      <div class="toolbar wrap-row" style="margin-top:10px">
        <button class="primary" onclick={() => appStore.signInEmail(email, password)}>{appStore.tr('登入')}</button>
        <button onclick={() => appStore.signUpEmail(email, password)}>{appStore.tr('註冊新帳號')}</button>
        <button
          title={isStandalone ? appStore.tr('主畫面 app 建議用電郵登入') : ''}
          onclick={() => appStore.signInGitHub()}
        >{appStore.tr('用 GitHub 登入')}</button>
      </div>
    </div>
  {/if}
</div>

<div class="card" id="panel-tools">
  <div class="toolbar">
    <label title={appStore.tr('月份')}>
      <span aria-hidden="true">🗓️</span>
      <input
        type="month"
        id="month"
        value={appStore.activeMonth}
        onchange={(e) => {
          const val = e.currentTarget.value;
          void appStore.buildMonth(val);
          if (!YM_RE.test(val)) e.currentTarget.value = appStore.activeMonth;
        }}
      />
    </label>
    <button onclick={() => appStore.buildMonth(appStore.activeMonth)} title={appStore.tr('重新載入')} aria-label={appStore.tr('重新載入')}>♻️</button>
    <button class="primary" onclick={() => appStore.saveNow()} title={appStore.tr('儲存到帳戶')} aria-label={appStore.tr('儲存到帳戶')}>💾</button>
    <button class="danger" onclick={() => appStore.openClearMonthConfirm()} title={appStore.tr('清空')} aria-label={appStore.tr('清空')}>🧹</button>
    <div class="spacer"></div>
    <span class="csv-wrap">
      <button
        class="primary"
        onclick={(e) => {
          e.stopPropagation();
          appStore.csvMenuOpen = !appStore.csvMenuOpen;
        }}
        title="CSV"
        aria-label="CSV"
      >📩</button>
      {#if appStore.csvMenuOpen}
        <span id="csvMenu">
          <button
            title={appStore.tr('匯出 CSV')}
            aria-label={appStore.tr('匯出 CSV')}
            onclick={(e) => {
              e.stopPropagation();
              appStore.csvMenuOpen = false;
              appStore.exportCSV();
            }}
          >📤</button>
          <button
            title={appStore.tr('匯入 CSV')}
            aria-label={appStore.tr('匯入 CSV')}
            onclick={(e) => {
              e.stopPropagation();
              appStore.csvMenuOpen = false;
              appStore.importDialogOpen = true;
            }}
          >📥</button>
        </span>
      {/if}
    </span>
  </div>
</div>
