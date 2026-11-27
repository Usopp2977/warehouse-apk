#!/usr/bin/env bash
# 需要：Node 18+、JDK 17、Android SDK（設定好 ANDROID_HOME）
set -e
npm install
npx cap sync android
cd android
chmod +x gradlew
./gradlew assembleDebug
echo "完成：android/app/build/outputs/apk/debug/app-debug.apk"
