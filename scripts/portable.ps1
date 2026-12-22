$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath "$PSScriptRoot\.."
try {
    $source = node scripts/portable.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Cannot prepare local release' }
    $zip = Join-Path $PWD 'artifacts\Taskify-Windows.zip'
    Compress-Archive -Path "$source\*" -DestinationPath $zip -Force
    Write-Output $zip
} finally {
    Pop-Location
}
