# Usage: package-studyapp.sh <version>. Copies the built APK, makes the arm64 one and its zip, checks both.
set -e
V=$1; HERE=$(cd "$(dirname "$0")" && pwd -W); cd /d/StudyApp-builds; BT=/d/Android_Studio_SDK/build-tools/37.0.0; export JAVA_HOME='D:\Android Studio\jbr'
cp /d/StudyApp/android/app/build/outputs/apk/release/app-release.apk StudyApp-$V.apk
python "$HERE/arm64.py" StudyApp-$V.apk D:/DevCache/tmp/arm64-raw.apk
$BT/zipalign.exe -f -P 16 4 D:/DevCache/tmp/arm64-raw.apk StudyApp-$V-arm64.apk
"$BT/apksigner.bat" sign --ks D:/StudyApp/android/app/debug.keystore --ks-pass pass:android --key-pass pass:android StudyApp-$V-arm64.apk
rm -f StudyApp-$V*.idsig /d/DevCache/tmp/arm64-raw.apk
python - $V <<'P'
import sys,zipfile
v=sys.argv[1];z=zipfile.ZipFile(f'StudyApp-{v}-arm64.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9);z.write(f'StudyApp-{v}-arm64.apk');z.close()
print('zip test',zipfile.ZipFile(f'StudyApp-{v}-arm64.zip').testzip())
for f in (f'StudyApp-{v}.apk',f'StudyApp-{v}-arm64.apk'):
    a=zipfile.ZipFile(f);js=a.read('assets/index.android.bundle')
    print(f,{k:k.encode() in js for k in ('studyapp-api-a9bc.onrender.com','railway.app','service_role','sntrys_')},{n.split('/')[1] for n in a.namelist() if n.startswith('lib/')})
P
$BT/zipalign.exe -c -P 16 4 StudyApp-$V-arm64.apk && echo aligned
for f in StudyApp-1.0.2.apk StudyApp-$V.apk StudyApp-$V-arm64.apk; do echo "== $f"; "$BT/apksigner.bat" verify --print-certs $f 2>&1 | grep -iE "SHA-256 digest|DOES NOT" | head -1; $BT/aapt2.exe dump badging $f | grep -E "^package|^uses-permission.*(RECORD_AUDIO|CAMERA)|debuggable" | cut -c1-90; done
ls -l StudyApp-$V*
