<script lang="ts">
  import { flushSync, onMount } from 'svelte';
  import { TABS } from '../lib/constants';
  import type { TabId } from '../lib/types';
  import { appStore } from '../stores/app.svelte';
  import OtPanel from './OtPanel.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import StatsPanel from './StatsPanel.svelte';
  import VlPanel from './VlPanel.svelte';

  let deckEl: HTMLDivElement | undefined = $state();
  let activeCardEl: HTMLDivElement | undefined = $state();
  let exitCardEl: HTMLDivElement | undefined = $state();

  let clickFade = $state(false);
  let exitingTab = $state<TabId | null>(null);
  let swipeBusy = $state(false);
  let swipeLive = $state(false);
  let swipeSettling = $state(false);

  const TAB_LABELS: Record<TabId, string> = {
    stats: '統計',
    ot: '超時',
    vl: '年假',
    settings: '⚙️'
  };

  function handleTabClick(tab: TabId) {
    if (swipeBusy) return;
    clickFade = true;
    appStore.setTab(tab, true);
  }

  onMount(() => {
    let sx: number | null = null;
    let sy = 0;
    let st = 0;
    let axis: 'x' | 'y' | null = null;
    let startRect: DOMRect | null = null;
    let curX = 0;
    let curY = 0;
    let curDeg = 0;
    let curScale = 1;
    let curOp = 1;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;

    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const pivotFor = (rect: DOMRect | null) =>
      `50% ${Math.max(220, Math.round(window.innerHeight * 0.72 - (rect ? rect.top : 0)))}px`;

    function clearInline(el: HTMLElement | undefined) {
      if (!el) return;
      el.style.transition = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.transformOrigin = '';
    }

    function resetActive(spring = true) {
      const el = activeCardEl;
      if (!el) {
        swipeLive = false;
        swipeSettling = false;
        return;
      }
      if (resetTimer) clearTimeout(resetTimer);
      swipeSettling = true;
      el.style.transition = spring
        ? 'transform .34s cubic-bezier(.22,1.25,.36,1),opacity .22s ease,box-shadow .28s ease,outline-color .28s ease'
        : 'transform .2s ease,opacity .2s ease,box-shadow .2s ease,outline-color .2s ease';
      el.style.transform = 'translate3d(0,0,0) rotate(0deg) scale(1)';
      el.style.opacity = '1';
      curX = 0;
      curY = 0;
      curDeg = 0;
      curScale = 1;
      curOp = 1;
      resetTimer = setTimeout(() => {
        if (!swipeBusy && sx === null) {
          clearInline(activeCardEl);
          swipeLive = false;
          swipeSettling = false;
        }
      }, spring ? 350 : 220);
    }

    function blocked(e: TouchEvent): boolean {
      if (window.innerWidth > 700 || swipeBusy) return true;
      if (document.querySelector('dialog[open]') || document.querySelector('.overlay-backdrop')) return true;
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest) return false;
      if (t.closest('input,textarea,select,[contenteditable],#themeMenu,#csvMenu')) return true;
      const row = t.closest('.scroll-row');
      return !!(row && row.scrollWidth > row.clientWidth + 4);
    }

    const onTouchStart = (e: TouchEvent) => {
      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
      if (blocked(e) || e.touches.length !== 1) {
        sx = null;
        axis = null;
        return;
      }
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      st = Date.now();
      axis = null;
      curX = 0;
      curY = 0;
      curDeg = 0;
      curScale = 1;
      curOp = 1;
      if (sx < 18 || sx > window.innerWidth - 18) {
        sx = null;
        return;
      }
      const target = activeCardEl ?? deckEl;
      startRect = target ? target.getBoundingClientRect() : null;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (sx === null || blocked(e) || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (!axis) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx) * 0.95) {
          axis = 'y';
          sx = null;
          return;
        }
        axis = 'x';
        clickFade = false;
        if (activeCardEl) {
          swipeLive = true;
          swipeSettling = false;
          activeCardEl.style.transformOrigin = pivotFor(startRect);
        }
      }
      if (axis !== 'x') return;
      const curTab = appStore.activeTab;
      const idx = curTab ? TABS.indexOf(curTab) : -1;
      const atEdge = (curTab !== null && idx === 0 && dx > 0) || (curTab !== null && idx === TABS.length - 1 && dx < 0);
      if (atEdge) {
        curX = dx * 0.22;
        curY = 0;
        curDeg = clamp(dx * 0.012, -2.5, 2.5);
        curScale = 1 - Math.min(0.015, Math.abs(dx) / 4000);
        curOp = 1;
      } else {
        curX = dx * 0.72;
        curY = -Math.min(8, Math.abs(curX) * 0.03);
        curDeg = clamp(dx * 0.032, -9, 9);
        curScale = 1 - Math.min(0.035, Math.abs(dx) / 1800);
        curOp = 1 - Math.min(0.32, Math.abs(dx) / 650);
      }
      if (activeCardEl) {
        activeCardEl.style.transition = 'none';
        activeCardEl.style.transform = `translate3d(${curX.toFixed(1)}px,${curY.toFixed(1)}px,0) rotate(${curDeg.toFixed(2)}deg) scale(${curScale.toFixed(3)})`;
        activeCardEl.style.opacity = curOp.toFixed(3);
      }
    };

    const onTouchCancel = () => {
      const hadX = axis === 'x';
      sx = null;
      axis = null;
      if (!swipeBusy && hadX) resetActive(true);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (sx === null || blocked(e)) {
        sx = null;
        axis = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      const dt = Date.now() - st;
      const wasX = axis === 'x';
      sx = null;
      axis = null;

      if (!wasX) return;

      const flick = Math.abs(dx) >= 22 && dt <= 240;
      if ((Math.abs(dx) < 48 && !flick) || Math.abs(dy) > Math.abs(dx) * 0.7) {
        resetActive(true);
        return;
      }

      const curTab = appStore.activeTab;
      let nextTab: TabId;
      if (curTab === null) {
        nextTab = dx < 0 ? TABS[0] : TABS[TABS.length - 1];
      } else {
        const idx = TABS.indexOf(curTab);
        const nextIdx = clamp(idx + (dx < 0 ? 1 : -1), 0, TABS.length - 1);
        if (nextIdx === idx) {
          resetActive(true);
          return;
        }
        nextTab = TABS[nextIdx];
      }

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      clickFade = false;
      if (reduced) {
        clearInline(activeCardEl);
        swipeLive = false;
        swipeSettling = false;
        appStore.setTab(nextTab, false);
        return;
      }

      const dir = dx < 0 ? -1 : 1;
      const prevRect = startRect ?? activeCardEl?.getBoundingClientRect() ?? null;
      const startX = curX;
      const startY = curY;
      const startDeg = curDeg;
      const startScale = curScale;
      const startOp = curOp;

      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
      swipeBusy = true;
      swipeLive = true;
      swipeSettling = false;
      // Flush synchronously so both exitCardEl and new activeCardEl exist before measuring transforms (zero cloneNode)
      flushSync(() => {
        exitingTab = curTab;
        appStore.setTab(nextTab, false);
      });

      let finished = false;
      let enterNode: HTMLDivElement | undefined;
      let onEnd: ((ev: TransitionEvent) => void) | null = null;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (safetyTimer) {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        if (enterNode && onEnd) enterNode.removeEventListener('transitionend', onEnd);
        exitingTab = null;
        swipeBusy = false;
        swipeLive = false;
        swipeSettling = false;
        clearInline(activeCardEl);
        curX = 0;
        curY = 0;
        curDeg = 0;
        curScale = 1;
        curOp = 1;
      };

      const ex = exitCardEl;
      enterNode = activeCardEl;
      if (ex) {
        ex.style.transformOrigin = pivotFor(prevRect);
        ex.style.transition = 'none';
        ex.style.transform = `translate3d(${startX.toFixed(1)}px,${startY.toFixed(1)}px,0) rotate(${startDeg.toFixed(2)}deg) scale(${startScale.toFixed(3)})`;
        ex.style.opacity = startOp.toFixed(3);
        void ex.offsetWidth;
      }
      if (enterNode) {
        enterNode.style.transformOrigin = pivotFor(enterNode.getBoundingClientRect());
        enterNode.style.transition = 'none';
        enterNode.style.transform = `translate3d(${-dir * 38}%,12px,0) rotate(${-dir * 6}deg) scale(.95)`;
        enterNode.style.opacity = '0';
        void enterNode.offsetWidth;

        onEnd = (ev: TransitionEvent) => {
          if (ev.target === enterNode && ev.propertyName === 'transform') finish();
        };
        enterNode.addEventListener('transitionend', onEnd);
      } else {
        finish();
        return;
      }

      requestAnimationFrame(() => {
        if (ex) {
          ex.style.transition = 'transform .36s cubic-bezier(.22,.8,.32,1),opacity .3s ease';
          ex.style.transform = `translate3d(${dir * 105}%,-14px,0) rotate(${dir * 11}deg) scale(.93)`;
          ex.style.opacity = '0';
        }
        if (enterNode) {
          swipeSettling = true;
          enterNode.style.transition =
            'transform .4s cubic-bezier(.22,1.12,.36,1),opacity .28s ease,box-shadow .34s ease,outline-color .34s ease';
          enterNode.style.transform = 'translate3d(0,0,0) rotate(0deg) scale(1)';
          enterNode.style.opacity = '1';
        }
      });

      safetyTimer = setTimeout(finish, 480);
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchcancel', onTouchCancel, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      if (safetyTimer) clearTimeout(safetyTimer);
      if (resetTimer) clearTimeout(resetTimer);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchcancel', onTouchCancel);
      document.removeEventListener('touchend', onTouchEnd);
    };
  });
</script>

<div class="tabbar" role="tablist">
  {#each TABS as tab (tab)}
    <button
      role="tab"
      aria-selected={appStore.activeTab === tab}
      data-tab={tab}
      class={{ active: appStore.activeTab === tab }}
      title={tab === 'settings' ? appStore.tr('帳戶／月份工具') : undefined}
      aria-label={tab === 'settings' ? appStore.tr('設定') : undefined}
      onclick={() => handleTabClick(tab)}
    >
      {tab === 'settings' ? TAB_LABELS[tab] : appStore.tr(TAB_LABELS[tab])}
    </button>
  {/each}
</div>

<div class="tab-deck" bind:this={deckEl}>
  {#if exitingTab !== null}
    <div class="deck-card exit-layer swipe-live" bind:this={exitCardEl} aria-hidden="true">
      {#if exitingTab === 'stats'}
        <StatsPanel />
      {:else if exitingTab === 'ot'}
        <OtPanel />
      {:else if exitingTab === 'vl'}
        <VlPanel />
      {:else if exitingTab === 'settings'}
        <SettingsPanel />
      {/if}
    </div>
  {/if}

  {#if appStore.activeTab !== null}
    {#key appStore.activeTab}
      <div
        class={[
          'deck-card',
          {
            'tab-fade': clickFade && !swipeLive && !swipeBusy,
            'swipe-live': swipeLive,
            'swipe-settling': swipeSettling
          }
        ]}
        onanimationend={() => (clickFade = false)}
        bind:this={activeCardEl}
      >
        {#if appStore.activeTab === 'stats'}
          <StatsPanel />
        {:else if appStore.activeTab === 'ot'}
          <OtPanel />
        {:else if appStore.activeTab === 'vl'}
          <VlPanel />
        {:else if appStore.activeTab === 'settings'}
          <SettingsPanel />
        {/if}
      </div>
    {/key}
  {/if}
</div>
