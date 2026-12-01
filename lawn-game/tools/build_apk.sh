#!/bin/bash
# Builds the debug APK without Gradle: aapt2 + javac + d8 + apksigner.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK=${ANDROID_HOME:-/opt/android-sdk}; BT=$SDK/build-tools/35.0.0; JAR=$SDK/platforms/android-35/android.jar
OUT=build; rm -rf $OUT; mkdir -p $OUT/classes $OUT/dex
python3 tools/build_html.py app/assets/index.html
cp tools/OFL-PressStart2P.txt app/assets/LICENSE-font.txt
$BT/aapt2 compile --dir app/res -o $OUT/res.zip
$BT/aapt2 link -o $OUT/unsigned.apk -I $JAR --manifest app/AndroidManifest.xml -A app/assets $OUT/res.zip --java $OUT/gen
javac -source 8 -target 8 -bootclasspath $JAR -classpath $JAR -d $OUT/classes $(find app/java $OUT/gen -name '*.java') 2>&1 | grep -v "warning\|bootstrap" || true
$BT/d8 --release --min-api 24 --lib $JAR --output $OUT/dex $(find $OUT/classes -name '*.class')
(cd $OUT/dex && zip -q ../unsigned.apk classes.dex)
$BT/zipalign -f 4 $OUT/unsigned.apk $OUT/aligned.apk
KS=${KEYSTORE:-$HOME/.bicin-debug.keystore}
[ -f $KS ] || keytool -genkeypair -keystore $KS -storepass android -keypass android -alias bicin -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Bicin Prototype" >/dev/null 2>&1
$BT/apksigner sign --ks $KS --ks-pass pass:android --key-pass pass:android --out $OUT/lawnseasons-debug.apk $OUT/aligned.apk
ls -la $OUT/lawnseasons-debug.apk
