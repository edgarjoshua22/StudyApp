$ErrorActionPreference='Continue'
Set-Location D:\StudyApp
(Get-Content eas.json -Raw | ConvertFrom-Json).build.preview.env.PSObject.Properties | ForEach-Object { Set-Item "env:$($_.Name)" $_.Value }
$env:JAVA_HOME='D:\Android Studio\jbr'; $env:ANDROID_HOME='D:\Android_Studio_SDK'; $env:GRADLE_USER_HOME='D:\DevCache\gradle'; $env:NODE_ENV='development'; $env:CI='1'
$env:TEMP='D:\DevCache\tmp'; $env:TMP='D:\DevCache\tmp'
"api: $env:EXPO_PUBLIC_API_URL"
Set-Location android
cmd /c "D:\StudyApp\android\gradlew.bat assembleDebug -PreactNativeArchitectures=x86_64 --console=plain 2>&1"
"gradle exit $LASTEXITCODE"
Get-ChildItem app\build\outputs\apk\debug\*.apk | Select-Object FullName, Length, LastWriteTime | Format-List
exit $LASTEXITCODE
