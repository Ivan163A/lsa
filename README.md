# 🍱 LSA 計算器

免安裝、可離線使用的單頁 PWA 工具，用作記錄每日上下班時間、LSA、OT 結餘與各類假期，並附離線 Excel 與選用 Supabase 雲端同步。

> 僅供個人輔助核對，正式計算以財務科為準。

## 功能

- **工時與結餘**：滾動 24 小時 LSA 判斷、OT 死／生鐘追蹤（支援保留生鐘結轉下月死鐘）
- **假期管理**：補休（TO）、年假（VL）、醫療假（MT）、育兒假（CC）
- **離線與同步**：PWA 離線使用、多主題與中英切換、CSV 匯入／匯出、離線 Excel（`LSA離線計算機.xlsx`）

## 使用

- 直接以靜態網頁（如 GitHub Pages）開啟即可免登入使用，資料存於本機。
- 如需跨裝置同步，於 Supabase SQL Editor 執行 [`supabase-schema.sql`](supabase-schema.sql) 並於 `index.html` 設定 `SUPABASE_URL` 與 `SUPABASE_ANON_KEY`。
