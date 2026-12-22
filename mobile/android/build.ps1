$ErrorActionPreference = 'Stop'
$root = (Get-Item -LiteralPath "$PSScriptRoot\..\..").FullName
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:USERPROFILE\AppData\Local\Android\Sdk" }
$tools = "$sdk\build-tools\36.0.0"
$api = "$sdk\platforms\android-36\android.jar"
$out = "$root\artifacts\Taskify.apk"
$local = "$root\.taskify\android"
$work = "$local\$([Guid]::NewGuid().ToString('N'))"
$null = New-Item -ItemType Directory -Force -Path "$work\classes","$work\assets","$work\res\drawable"
function Invoke-BuildTool($executable) {
    & $executable @args
    if ($LASTEXITCODE -ne 0) { throw "Build step failed with $executable" }
}
Copy-Item -LiteralPath "$root\artifacts\Taskify.html" -Destination "$work\assets\index.html"
Copy-Item -LiteralPath "$root\public\icon192.png" -Destination "$work\res\drawable\taskify.png"
Invoke-BuildTool "$tools\aapt2.exe" compile --dir "$work\res" -o "$work\compiled.zip"
Invoke-BuildTool "$tools\aapt2.exe" link -I $api --manifest "$PSScriptRoot\AndroidManifest.xml" -A "$work\assets" --min-sdk-version 26 --target-sdk-version 36 -o "$work\app.apk" "$work\compiled.zip"
$files = (Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.java').FullName
Invoke-BuildTool javac -source 8 -target 8 -encoding UTF-8 -classpath "$api;$tools\core-lambda-stubs.jar" -d "$work\classes" @files
Invoke-BuildTool jar cf "$work\app.jar" -C "$work\classes" .
Invoke-BuildTool java -cp "$tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $api --output $work "$work\app.jar"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open("$work\app.apk",'Update')
try {
    $null = [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,"$work\classes.dex",'classes.dex')
} finally { $archive.Dispose() }
Invoke-BuildTool "$tools\zipalign.exe" -f 4 "$work\app.apk" "$work\aligned.apk"
$key = "$local\test.jks"
$pass = "$local\test.pass"
if (!(Test-Path -LiteralPath $key)) {
    [IO.File]::WriteAllText($pass,[Guid]::NewGuid().ToString('N'))
    Invoke-BuildTool keytool -genkeypair -keystore $key '-storepass:file' $pass '-keypass:file' $pass -alias local -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Taskify Local'
}
Invoke-BuildTool java -jar "$tools\lib\apksigner.jar" sign --ks $key --ks-pass "file:$pass" --out $out "$work\aligned.apk"
Invoke-BuildTool java -jar "$tools\lib\apksigner.jar" verify --verbose $out
Write-Output $out
