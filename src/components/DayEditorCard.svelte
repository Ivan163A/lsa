<script lang="ts">
  import { dayTakeHours, fmtDT, fmtDur, fmtTakeHM, toStatusText } from '../lib/calc';
  import { wdLabel } from '../lib/i18n';
  import { appStore } from '../stores/app.svelte';

  let mtCustomInput = $state('');
  let toTakeInput = $state('');
  let toClockInput = $state('');
  let lastToKey = $state('');

  const day = $derived(appStore.selectedDay);
  const r = $derived(day?.r ?? null);
  const isToday = $derived(r ? r.date === appStore.todayStr : false);
  const isWorkActive = $derived(
    r ? !r.type || r.type === 'work' || (r.type === 'TO' && !!(r.in || r.out)) : false
  );
  const customIn = $derived(
    r && r.in && ![730, 830].includes(parseInt(r.in, 10)) ? r.in : ''
  );
  const takeNum = $derived(
    r && r.take ? Math.round(parseFloat(r.take) * 10000) / 10000 : ''
  );

  $effect(() => {
    const key = r ? `${r.date}|${r.type}|${r.part}|${r.take}` : '';
    if (key !== lastToKey) {
      lastToKey = key;
      toTakeInput = r && r.type === 'TO' && (r.part === 'AM' || r.part === 'PM') ? fmtTakeHM(r.take) : '';
      toClockInput = '';
      mtCustomInput = '';
    }
  });

  function handleConfirmTOPart(date: string) {
    appStore.confirmTOPart(date, toTakeInput, toClockInput);
  }

  function handleSetMTCustom(date: string) {
    if (appStore.setMTCustom(date, mtCustomInput)) {
      mtCustomInput = '';
    }
  }
</script>

<div class="days" id="tbody">
  {#if day && r}
    <div
      class={['day', { off: day.startDT === null, warn: day.overLimit, today: isToday }]}
      id="todayCard"
    >
      <div class="day-head">
        <span class="date">{r.date}</span>
        <span class="wd">{wdLabel(r.wd, appStore.lang)}</span>
        <div class="spacer"></div>
        {#if day.lsa}
          <button class="pill ok" onclick={() => (appStore.claimDate = r.date)}>
            {appStore.tr('🍱 可')}
          </button>
        {:else if day.startDT}
          <button class="pill no" onclick={() => (appStore.claimDate = r.date)}>
            {appStore.tr('🍱 不可')}
          </button>
        {/if}
        {#if day.pct}
          <span class="pill blue">{day.pct}</span>
        {/if}
        <button
          class="danger"
          style="padding:5px 10px;font-size:14px"
          title={appStore.tr('清空當日')}
          aria-label={appStore.tr('清空當日')}
          onclick={() => appStore.clearDay(r.date)}
        >🗑️</button>
      </div>

      <div class="type-row">
        <button class={{ active: isWorkActive }} onclick={() => appStore.setDayType(r.date, 'work')}>
          {r.type === 'TO' && (r.in || r.out) ? appStore.tr('上班＋TO') : appStore.tr('上班日')}
        </button>
        <button
          class={{ active: (r.type && r.type !== 'work') || appStore.leaveOpen }}
          onclick={() => appStore.toggleLeave()}
        >
          {appStore.tr('放假 ▾')}
        </button>
      </div>

      {#if appStore.leaveOpen || (r.type && r.type !== 'work')}
        <div class="leave-panel">
          <div class="scroll-row">
            <button
              class={{ active: appStore.leaveType === 'TO' || r.type === 'TO' }}
              onclick={() => appStore.chooseLeaveType(r.date, 'TO')}
            >TO</button>
            <button
              class={{ active: appStore.leaveType === 'MT' || r.type === 'MT' }}
              onclick={() => appStore.chooseLeaveType(r.date, 'MT')}
            >✚ MT</button>
            <button
              class={{ active: appStore.leaveType === 'VL' || r.type === 'VL' }}
              onclick={() => appStore.chooseLeaveType(r.date, 'VL')}
            >🏖 VL</button>
            <button
              class={{ active: appStore.leaveType === 'CC' || r.type === 'CC' }}
              onclick={() => appStore.chooseLeaveType(r.date, 'CC')}
            >{appStore.tr('👶 育兒假')}</button>
          </div>

          {#if appStore.leaveType === 'TO' || (!appStore.leaveType && r.type === 'TO')}
            <div class="scroll-row" style="margin-top:8px">
              <button
                class={{ active: r.type === 'TO' && r.part === 'AM' }}
                onclick={() => appStore.setLeave(r.date, 'TO', 'AM')}
              >TO AM</button>
              <button
                class={{ active: r.type === 'TO' && r.part === 'PM' }}
                onclick={() => appStore.setLeave(r.date, 'TO', 'PM')}
              >TO PM</button>
              <button
                class={{ active: r.type === 'TO' && !r.part }}
                onclick={() => appStore.openTOFull(r.date)}
              >{appStore.tr('TO 全日')}</button>
            </div>
          {/if}

          {#if appStore.leaveType === 'MT' || (!appStore.leaveType && r.type === 'MT')}
            <div class="scroll-row" style="margin-top:8px">
              <button
                class={{ active: r.type === 'MT' && r.part === 'AM' }}
                onclick={() => appStore.setLeave(r.date, 'MT', 'AM')}
              >✚ MT AM</button>
              <button
                class={{ active: r.type === 'MT' && r.part === 'PM' }}
                onclick={() => appStore.setLeave(r.date, 'MT', 'PM')}
              >✚ MT PM</button>
              <input
                id="mtCustomH"
                type="number"
                min="0"
                step="0.5"
                placeholder={appStore.tr('MT 自訂 h')}
                bind:value={mtCustomInput}
                style="width:94px"
              />
              <button onclick={() => handleSetMTCustom(r.date)}>{appStore.tr('確定')}</button>
            </div>
          {/if}
        </div>
      {/if}

      {#if r.type === 'TO' && (r.part === 'AM' || r.part === 'PM')}
        <div class="status" style="text-align:left">
          <b>TO {r.part}</b> {appStore.tr('扣')} {fmtDur(dayTakeHours(r), appStore.lang)}
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;align-items:center">
            <input
              id="toTakeInput"
              inputmode="text"
              placeholder={appStore.tr('時數 2:30')}
              bind:value={toTakeInput}
              oninput={() => (toClockInput = '')}
              style="flex:1;min-width:100px"
            />
            <span>{appStore.tr('或')}</span>
            <input
              id="toClockInput"
              inputmode="text"
              placeholder={appStore.tr('預計時間 09:30')}
              bind:value={toClockInput}
              oninput={() => (toTakeInput = '')}
              style="flex:1;min-width:100px"
            />
            <button onclick={() => handleConfirmTOPart(r.date)}>{appStore.tr('確定')}</button>
          </div>
        </div>
      {/if}

      {#if r.type === 'CC'}
        <div class="status">
          {appStore.getChildcareStatus(r.date)}
          <button onclick={() => appStore.editChildDob()}>{appStore.tr('改生日')}</button>
        </div>
      {/if}

      <div class="time-block">
        <div class="tb-label">{appStore.tr('上班時間')}</div>
        <div class="scroll-row">
          {#each [730, 830] as v (v)}
            <button
              class={{ active: parseInt(r.in, 10) === v }}
              onclick={() => appStore.setStart(r.date, String(v))}
            >
              {String(Math.floor(v / 100)).padStart(2, '0')}:{String(v % 100).padStart(2, '0')}
            </button>
          {/each}
          <input
            inputmode="numeric"
            value={customIn}
            onchange={(e) => {
              appStore.editTime(r.date, 'in', e.currentTarget.value);
              e.currentTarget.value = customIn;
            }}
            placeholder={appStore.tr('自訂 730')}
          />
        </div>
      </div>

      <div class="time-block">
        <div class="tb-label">{appStore.tr('下班時間')}</div>
        <div class="scroll-row">
          {#each [1806, 2036, 2106] as v (v)}
            <button
              class={{ active: parseInt(r.out, 10) === v }}
              onclick={() => appStore.setEnd(r.date, String(v))}
            >
              {String(Math.floor(v / 100)).padStart(2, '0')}:{String(v % 100).padStart(2, '0')}
            </button>
          {/each}
          <input
            inputmode="numeric"
            value={r.out || ''}
            onchange={(e) => {
              appStore.editTime(r.date, 'out', e.currentTarget.value);
              e.currentTarget.value = r?.out || '';
            }}
            placeholder={appStore.tr('自訂 2106')}
          />
        </div>
      </div>

      <div class="status">
        OT +{day.otH}h｜{appStore.tr('扣')} -{Math.round(dayTakeHours(r) * 100) / 100}h｜{appStore.tr('固定')} {day.deadRemain} / {appStore.tr('生鐘')} {day.liveRemain}
      </div>

      {#if day.deductShort > 0}
        <div class="warn-banner">
          ⚠ {appStore.tr(`當日扣減餘額不足，欠 ${fmtDur(day.deductShort, appStore.lang)}`)}
        </div>
      {/if}

      <details class="fold">
        <summary>{appStore.tr('明細 ▾')}</summary>
        <div class="ot-inputs">
          <label>
            {appStore.tr('當日 OT（小時）')}
            <input value={day.otH} disabled />
          </label>
          <label>
            {appStore.tr('放取工時（小時）')}
            <input
              type="number"
              min="0"
              step="0.5"
              inputmode="decimal"
              value={takeNum}
              onchange={(e) => {
                appStore.setTake(r.date, e.currentTarget.value);
                e.currentTarget.value = takeNum === '' ? '' : String(takeNum);
              }}
              placeholder="0"
            />
          </label>
        </div>

        {#if r.type === 'TO'}
          <div class="status">{appStore.tr(toStatusText(r, appStore.lang))}</div>
        {/if}
        {#if r.type === 'VL'}
          <div class="status">VL{r.part ? ` ${r.part}` : ''}</div>
        {/if}
        {#if r.type === 'MT'}
          <div class="status">
            MT {r.part === 'custom' ? `${appStore.tr('自訂')} ${fmtDur(parseFloat(r.take) || 0, appStore.lang)}` : r.part || ''}
          </div>
        {/if}
        {#if (parseFloat(r.take) || 0) > 0 && r.type !== 'MT' && r.type !== 'VL' && r.type !== 'CC'}
          <div class="status">{appStore.tr('放取日 OT 0')}</div>
        {/if}
        {#if day.overLimit}
          <div class="warn-banner">
            ⚠ {appStore.tr(`死鐘＋生鐘累計 ${day.totalRemain} 小時，已超過 59.5 小時`)}
          </div>
        {/if}

        {#if day.startDT}
          <div class="day-meta">
            <span>{appStore.tr('班次')} <b>{fmtDT(day.startDT)} – {fmtDT(day.endDT)}</b></span>
            <span>{appStore.tr('有效起計')} <b>{fmtDT(day.effStartDT)}</b></span>
            <span>{appStore.tr('有效時數')} <b>{day.effH} {appStore.tr('小時')}</b></span>
            <span>{appStore.tr('累計')} <b>{day.count !== null ? day.count : '—'}</b></span>
            <span>{appStore.tr('固定餘額')} <b>{day.deadRemain}</b></span>
            <span>{appStore.tr('活動餘額')} <b>{day.liveRemain}</b></span>
          </div>
          <div class="day-status">{appStore.tr(day.status)}</div>
        {:else}
          <div class="day-status">{day.status ? appStore.tr(day.status) : appStore.tr('休息日')}</div>
        {/if}
      </details>
    </div>
  {/if}
</div>
