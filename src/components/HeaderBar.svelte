<script lang="ts">
  import { THEMES } from '../lib/constants';
  import { appStore } from '../stores/app.svelte';

  function toggleThemeMenu(e: MouseEvent) {
    e.stopPropagation();
    appStore.themeMenuOpen = !appStore.themeMenuOpen;
  }
</script>

<header>
  <h1>
    <span aria-hidden="true">🍱</span>
    <span class="grad">{appStore.tr('計算器')}</span>
    <button
      id="helpBtn"
      onclick={() => (appStore.tutorialOpen = true)}
      aria-label={appStore.tr('使用教學')}
      title={appStore.tr('使用教學')}
    >?</button>
  </h1>

  <div class="header-actions">
    <div class="theme-row" aria-label={appStore.tr('主題')}>
      <button
        class="hdr-icon-btn"
        onclick={toggleThemeMenu}
        title={appStore.tr('主題')}
        aria-label={appStore.tr('主題')}
      >🎨</button>
      {#if appStore.themeMenuOpen}
        <span id="themeMenu" role="menu">
          {#each THEMES as th (th.id)}
            <button
              class="theme-dot"
              class:active={appStore.theme === th.id}
              data-theme-btn={th.id}
              style="--dot:{th.dot}"
              onclick={(e) => {
                e.stopPropagation();
                appStore.setTheme(th.id);
              }}
              title={appStore.tr(th.label)}
              aria-label={appStore.tr(th.label)}
            ></button>
          {/each}
        </span>
      {/if}
    </div>

    <button
      id="langBtn"
      class="hdr-lang-btn"
      onclick={() => appStore.toggleLang()}
      aria-label="Language"
      title={appStore.lang === 'en' ? 'Language' : 'Language / 語言'}
    >{appStore.lang === 'en' ? '中文' : 'EN'}</button>

    <button
      id="refreshBtn"
      class="hdr-icon-btn"
      onclick={() => window.location.reload()}
      aria-label={appStore.tr('重新整理')}
      title={appStore.tr('重新整理')}
    >↻</button>
  </div>
</header>
