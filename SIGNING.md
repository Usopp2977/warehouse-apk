# APK 簽章規則（固定鑰匙）

## 規則
1. **每一版 APK 都必須用同一把固定簽章鑰匙簽。** GitHub Actions 的「Build APK」會從 Secrets 取出鑰匙；Secrets 沒設好就直接停止，不會產出用臨時鑰匙簽的 APK。
2. 建置完成前會自動比對 APK 的簽章指紋（SHA-256）和固定鑰匙是否一致，不一致就不上傳。
3. 鑰匙檔和密碼只存在你自己的電腦、你的備份，和 GitHub Secrets 裡。不要貼到聊天、Email、LINE 或 repo。
4. 鑰匙一旦遺失或換掉，所有手機都得先「匯出完整備份 → 解除安裝 → 重裝」。所以一定要備份。
5. 電腦上用 build.bat / build.sh 自己打包的 APK 沒有固定鑰匙，只能拿來測試，不要裝到正式使用的手機上。

## 為什麼
Android 只讓「同一把鑰匙簽的新版」直接覆蓋舊版。鑰匙不同，手機會拒絕更新，只能先刪掉舊 App，App 裡存在手機上的資料（連線設定、離線暫存）也會一起不見。

## 第一次設定（Windows，約 10 分鐘，只做一次）
需要 Android Studio（它內建 keytool 這個產生鑰匙的工具）。

1. 開啟「PowerShell」（開始功能表搜尋 PowerShell）。
2. 產生鑰匙，貼上這一行後按 Enter：
   ```
   & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -keystore "$HOME\warehouse-release.jks" -storetype PKCS12 -alias warehouse -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Warehouse App"
   ```
   它會請你輸入密碼兩次（打字時畫面不會顯示，這是正常的）。密碼至少 6 個字，請自己想一組並記下來。
   如果出現「找不到路徑」，代表 Android Studio 裝在別處：到 Android Studio 的安裝資料夾裡找 `jbr\bin\keytool.exe`，換掉上面引號內的路徑。
3. 把鑰匙轉成文字並複製到剪貼簿：
   ```
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\warehouse-release.jks")) | Set-Clipboard
   ```
4. 打開 GitHub 的 warehouse-apk repo → Settings → Secrets and variables → Actions → New repository secret：
   - Name：`WAREHOUSE_KEYSTORE_BASE64`，Secret：按 Ctrl+V 貼上剛剛複製的一長串文字 → Add secret
   - 再按一次 New repository secret。Name：`WAREHOUSE_KEYSTORE_PASSWORD`，Secret：你在第 2 步設的密碼 → Add secret
5. 備份：把 `C:\Users\你的名字\warehouse-release.jks` 這個檔案和密碼，存到你信任的地方（例如密碼管理工具、隨身碟），至少兩份。
6. 完成後跑一次 Actions → Build APK → Run workflow。成功的那次，執行頁面摘要會顯示「固定鑰匙簽章 ✔」。

## 換到固定鑰匙的那一次
手機上現有的 App 是用舊的臨時鑰匙簽的，所以第一次換成固定鑰匙時，還是要「匯出完整備份 → 解除安裝 → 安裝新版」一次。之後的新版都能直接覆蓋安裝。
