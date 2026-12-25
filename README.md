# 🍱 本地膳食津貼（LSA）計算器

免安裝、可離線使用的單頁 PWA 計算器，協助追蹤每日上下班時間、本地膳食津貼（LSA）、超時工作（OT）死／生鐘結餘、補休（TO）、年假（VL）及育兒假（CC），並附離線 Excel 計算表與選用 Supabase 雲端同步。

> 本工具僅供個人輔助核對，正式申領與計算以財務科為準。

## 主要功能

- **滾動 24 小時 LSA 計算**：自動跨午夜與跨月延續窗口；首 10 次全額 `$152`，第 11 次起半額 `$76`。
- **OT 與死／生鐘追蹤**：超過 9 小時 36 分部分以 0.5 小時向下取整；顯示固定餘額（死鐘）、當月生鐘與超時金估算，總餘額超過 `59.5` 小時自動警示。
- **假期管理**：
  - `TO`（補休）：全日精準扣減 `9小時36分`（可選先扣固定或先扣生鐘，不足會提示或詢問補扣）；半日 `AM` / `PM` 支援輸入實際放取時數或預計到達／離開時間，預設 `4小時48分`。
  - `VL`（年假）：不扣死／生鐘，支援起始日、基數、年率、上限及海外課程期間（不累積年假）。
  - `MT`（醫療假）：不扣死／生鐘，當日不賺 OT。
  - `CC`（育兒假）：依子女出生日期追蹤 0–3 歲每週期 3 天、總上限 9 天配額。
- **CSV 匯入／匯出**：支援 18 欄格式（含 `扣減來源` 與 `海外課程`），匯入時自動淨化並轉換時間格式（如 `07:30` → `0730`）。
- **離線與雙語介面**：支援 Service Worker（PWA 加到主畫面）、5 種主題及繁體中文／English 切換。

## 計算規則一覽

| 項目 | 規則 |
|---|---|
| LSA 有效時數 | 由有效起計時間起算的滾動 24 小時窗口內，有效工作滿 12 小時即可申領；`TO`／`VL`／`CC` 全日不可申領 |
| LSA 金額 | 首 10 次 `$152`，之後 `$76` |
| 每日 OT | 超過 `9.6` 小時（9 小時 36 分）部分，每 `0.5` 小時向下取整；有放取工時或 `MT`／`TO`／`VL`（含半日）／`CC` 當日不賺 OT |
| 死／生鐘扣減 | `TO`／放取工時依選擇順序精準至分鐘扣減（預設固定優先，不足補扣生鐘）；`VL`／`MT`／`CC` 不扣 |
| 保留生鐘 | 從當月生鐘餘額扣除（上限為當月生鐘餘額），結轉成為下一個月的死鐘，不會變成當月超時金 |
| 超時金 | `floor((生鐘餘額 − 保留生鐘) × 基本月薪 ÷ 175)` |
| 總餘額上限警告 | `死鐘 + 生鐘 > 59.5` 小時 |

## 檔案結構

- `index.html`：主應用程式（HTML / CSS / JS）
- `sw.js`、`manifest.json`、`icon-*.png`、`apple-touch-icon.png`、`icon.svg`：PWA 離線快取與圖示
- `lunar.js`：農曆與宜忌資料函式庫
- `LSA離線計算機.xlsx`：免登入離線 Excel 計算表
- `make_lsa_xlsx.py`：用來重新產生 `LSA離線計算機.xlsx` 的腳本（需 `openpyxl`）
- `supabase-schema.sql`：完整 Supabase 資料表、RLS 與 Realtime 設定（含 `lsa_months`、`lsa_settings`、`lsa_days`）
- `lsa-days.sql`：單獨建立 `lsa_days` 的舊版 SQL

## 使用方式

### 1. 網頁版 / PWA

直接以靜態網頁伺服器開啟目錄（或部署至 GitHub Pages），即可免登入使用，所有資料自動儲存在裝置的 `localStorage` 中。

若要重新產生離線 Excel：

```bash
pip install openpyxl
python3 make_lsa_xlsx.py
```

### 2. Supabase 雲端同步（選用）

1. 在 Supabase 專案的 **SQL Editor** 執行 [`supabase-schema.sql`](supabase-schema.sql)。
2. 確認 `index.html` 中的 `SUPABASE_URL` 與 `SUPABASE_ANON_KEY` 指向你的專案（前端只可使用 anon / publishable key，切勿放入 `service_role` key）。
3. 登入後會自動同步：
   - 每月班表與保留生鐘（`lsa_months`）
   - 逐日合併紀錄（`lsa_days`）
   - 死鐘與基本月薪（`lsa_settings`）
   - 年假設定、海外課程期間與育兒假子女出生日期（`lsa_months` 中 `month = '_prefs'`）
