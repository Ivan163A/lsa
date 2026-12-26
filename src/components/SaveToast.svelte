<script lang="ts">
  import { onMount } from 'svelte';
  import { appStore } from '../stores/app.svelte';

  let showTop = $state(false);
  let liftBottom = $state(14);
  let isMobile = $state(false);

  function updateCorners() {
    isMobile = window.innerWidth <= 700;
    const bar = document.getElementById('mobileBar');
    if (bar) {
      const rect = bar.getBoundingClientRect();
      const visible = rect.height > 0 && getComputedStyle(bar).display !== 'none';
      liftBottom = visible ? Math.max(14, window.innerHeight - rect.top + 10) : 14;
    } else {
      liftBottom = 14;
    }
    showTop = window.scrollY > 400;
  }

  onMount(() => {
    updateCorners();
    const bar = document.getElementById('mobileBar');
    let ro: ResizeObserver | null = null;
    if (bar && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateCorners());
      ro.observe(bar);
    }
    window.addEventListener('scroll', updateCorners, { passive: true });
    window.addEventListener('resize', updateCorners);
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', updateCorners);
      window.removeEventListener('resize', updateCorners);
    };
  });

  $effect(() => {
    void appStore.quickEditOpen;
    void appStore.showMobileBreak;
    void appStore.saveToastVisible;
    const raf = requestAnimationFrame(updateCorners);
    return () => cancelAnimationFrame(raf);
  });

  const savedText = $derived.by(() => {
    if (!appStore.lastSavedAt) return '';
    const t = new Date(appStore.lastSavedAt);
    const mins = Math.floor((appStore.nowTick - appStore.lastSavedAt) / 60000);
    const ago = mins < 1 ? '剛剛保存' : `${mins} 分鐘前保存`;
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    return appStore.tr(`✓ ${ago}（${hh}:${mm}）`);
  });

  const topBtnBottom = $derived(isMobile ? liftBottom : 14);
</script>

<div id="saveMark" class={{ show: appStore.saveToastVisible }} style="bottom:{liftBottom}px">
  {savedText}
</div>

<button
  id="topBtn"
  class={{ show: showTop }}
  style="bottom:{topBtnBottom}px"
  onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
  aria-label={appStore.tr('回到頂部')}
>↑</button>
