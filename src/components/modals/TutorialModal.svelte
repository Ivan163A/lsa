<script lang="ts">
  import { appStore } from '../../stores/app.svelte';
</script>

{#if appStore.tutorialOpen}
  <div
    id="tutorialOverlay"
    class="overlay-backdrop"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) appStore.closeTutorial();
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') appStore.closeTutorial();
    }}
  >
    <div class="tutorial-card">
      <h2>🍱 {appStore.tr('使用教學')}</h2>
      <div class="sub">{appStore.tr('第一次用？睇完就識，唔使登入都用得。')}</div>
      <ul>
        <li>
          <b>{appStore.tr('唔使撳儲存')}</b>{appStore.tr('：每個改動即刻自動保存喺你部手機入面，左下角會顯示保存時間。')}
        </li>
        <li>
          <b>{appStore.tr('離線都用到')}</b>{appStore.tr('：紀錄存喺你自己裝置，冇網絡照樣開到、填到、計到，唔會唔見。')}
        </li>
        <li>
          <b>{appStore.tr('放心，資料係你嘅')}</b>{appStore.tr('：未登入嘅紀錄只留喺你部手機，唔會傳去任何地方。')}
        </li>
        <li>
          <b>{appStore.tr('想換機都睇到？')}</b>{appStore.tr('喺「⚙️」頁註冊登入，紀錄就會同步上雲端，換裝置自動載入。')}
        </li>
        <li>{appStore.tr('死鐘、基本月薪、保留生鐘喺「超時」頁入一次就記住。')}</li>
        <li>
          <b>{appStore.tr('加入主畫面')}</b>{appStore.tr('：iPhone Safari 撳下方「')}{appStore.tr('分享')}{appStore.tr('」⬆️ →「')}{appStore.tr('加入主畫面')}{appStore.tr('」；Android Chrome 撳右上 ⋮ →「')}{appStore.tr('安裝應用程式／加入主畫面')}{appStore.tr('。之後撳 🍱 圖示就開到，離線都用到。')}
        </li>
      </ul>
      <button class="start" onclick={() => appStore.closeTutorial()}>{appStore.tr('開始使用')}</button>
    </div>
  </div>
{/if}
