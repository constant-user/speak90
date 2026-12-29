#!/bin/bash
set -eu
export TMPDIR="$PWD/tmp"
mkdir -p tmp out/assets out/classes out/dex android/res/drawable-nodpi
cp icons/icon-512.png android/res/drawable-nodpi/icon.png
B=${BUILD_TOOLS:-sdk/android-15}
A=${ANDROID_JAR:-sdk/android-35/android.jar}
cp -r icons index.html styles.css app.js data.js vocab.js units*.js content-i18n.js i18n*.js manifest.json android/speech.js out/assets/
sed -i '/<script src="app.js"/i<script src="speech.js"></script>
/id="ttsTest"/a\          <button class="btn" id="installVoices">Установить голоса Android</button>
/apple-touch-icon/d' out/assets/index.html
sed -i '/const blob = new Blob(\[JSON.stringify(data/i\  if(window.Speak90Native){ window.Speak90Native.save(JSON.stringify(data)); return; }
s/if("serviceWorker" in navigator/if(!window.Speak90Native \&\& "serviceWorker" in navigator/
s/Звук не воспроизводится — проверьте голоса в настройках или откройте сайт в Chrome \/ Safari/Проверьте громкость и установите голос нужного языка в настройках Android/
s/if(v \&\& v.length) this.voices/if(v) this.voices/' out/assets/app.js
grep -q Speak90Native.save out/assets/app.js
java -Djava.io.tmpdir="$TMPDIR" -jar sdk/ecj.jar -proc:none -1.8 -classpath "$A" -d out/classes android/MainActivity.java
java -Djava.io.tmpdir="$TMPDIR" -cp "$B/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$A" --output out/dex out/classes/app/speak90/mobile/*.class
"$B/aapt2" compile --dir android/res -o out/res.zip
"$B/aapt2" link -I "$A" --manifest android/AndroidManifest.xml -A out/assets -o out/app.apk out/res.zip
(cd out/dex && zip -q ../app.apk classes.dex)
"$B/zipalign" -f 4 out/app.apk out/aligned.apk
if ! test -f debug.jks; then
 keytool -genkeypair -keystore debug.jks -alias androiddebugkey -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Speak90 Test"
fi
java -jar "$B/lib/apksigner.jar" sign --ks debug.jks --ks-pass pass:android --out Speak90.apk out/aligned.apk
java -jar "$B/lib/apksigner.jar" verify --verbose Speak90.apk
"$B/aapt" dump badging Speak90.apk |head -9
