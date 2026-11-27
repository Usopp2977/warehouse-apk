# 倉管盤點 APK 專案（已備妥，可直接建置）

這個資料夾已包含完整的 Android 專案（android/）：圖示、相機權限、App 名稱「倉管盤點」都已設定，程式在 www/index.html。

## 方法 A：GitHub 雲端打包（不用安裝任何東西）
1. 建立 GitHub 私有 repository，把這個資料夾全部上傳。注意：網頁拖曳上傳常常漏掉以點開頭的資料夾（.github），上傳後請確認 repository 裡有 .github/workflows/build-apk.yml；沒有的話，按 Add file → Create new file，檔名輸入 .github/workflows/build-apk.yml，內容貼上 build-apk-workflow.yml.txt 的全部文字，再按 Commit。
2. Actions → Build APK → Run workflow。
3. 約 5 到 8 分鐘後，到該次執行頁面最下方 Artifacts 下載 warehouse-apk，解壓得到 app-debug.apk。

## 方法 B：電腦上一鍵打包
已安裝 Node、JDK 17、Android SDK 的話：
- Mac / Linux：執行 ./build.sh
- Windows：雙擊 build.bat
完成後 APK 在 android/app/build/outputs/apk/debug/app-debug.apk

## 方法 C：Android Studio
先在此資料夾執行一次 npm install，再用 Android Studio 開啟 android 資料夾，Build → Build APK(s)。

## 安裝
傳到手機安裝，需允許安裝未知來源的應用程式。這是測試簽名的版本，自己使用即可，不能上架 Google Play。

## 更新程式
把新的 index.html 覆蓋 www/index.html，再重新建置（會自動同步）。

## 多裝置共用同一份庫存
App 內「主檔 → 多裝置共用（Firebase）」有完整的設定步驟：在 Firebase 免費建立資料庫、啟用匿名登入、貼上規則，再把 firebaseConfig 貼進 App。
第一台裝置設定完成後，按「複製連線碼」，其他裝置貼上連線碼就連到同一份資料。
原本存在手機本機的資料，可以按「上傳本機資料到雲端」帶過去。

## 首次使用
開啟 App → 主檔最下方「AI 辨識設定」填入 Gemini API key。沒有啟用雲端共用時，資料只存在這支手機，建議定期「匯出完整備份」。
