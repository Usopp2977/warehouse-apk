@echo off
rem 需要：Node 18+、JDK 17、Android SDK（設定好 ANDROID_HOME）
call npm install || exit /b 1
call npx cap sync android || exit /b 1
cd android
call gradlew.bat assembleDebug || exit /b 1
echo 完成：android\app\build\outputs\apk\debug\app-debug.apk
