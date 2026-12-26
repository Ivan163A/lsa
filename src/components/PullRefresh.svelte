<script lang="ts">
  import { onMount } from 'svelte';
  import { appStore } from '../stores/app.svelte';

  let show = $state(false);
  let text = $state('↓ 放開重新整理');

  onMount(() => {
    let startY: number | null = null;
    let startX: number | null = null;
    let holdTimer: ReturnType<typeof setTimeout> | null = null;
    let armed = false;

    const blocked = () =>
      !!document.querySelector('dialog[open]') ||
      !!document.querySelector('.overlay-backdrop') ||
      appStore.isSyncBusyOrDirty;

    const reset = () => {
      show = false;
      text = '↓ 放開重新整理';
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      startY = null;
      startX = null;
      armed = false;
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 1 && window.scrollY <= 0 && !blocked()) {
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        armed = false;
      } else {
        startY = null;
        startX = null;
      }
    };

    const onMove = (e: TouchEvent) => {
      if (startY === null || startX === null || e.touches.length !== 1 || blocked()) {
        reset();
        return;
      }
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      if (Math.abs(dx) > Math.abs(dy)) {
        reset();
        return;
      }
      if (dy > 70) {
        show = true;
        if (!armed) {
          armed = true;
          holdTimer = setTimeout(() => {
            text = '↻ 重新整理中…';
            window.location.reload();
          }, 700);
        }
      } else {
        show = false;
        if (armed && holdTimer) {
          armed = false;
          clearTimeout(holdTimer);
          holdTimer = null;
        }
      }
    };

    const onEnd = () => {
      if (armed && !blocked()) {
        text = '↻ 重新整理中…';
        window.location.reload();
      }
      reset();
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });

    return () => {
      reset();
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', reset);
    };
  });
</script>

<div id="pullMark" class={{ show }}>{appStore.tr(text)}</div>
