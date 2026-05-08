param(
  [string]$Version = "0.1.0",
  [string]$Repository = "shiza2xx/focusantislop",
  [string]$OutputDirectory = "update-artifacts",
  [string]$InstallerName = "Antislop_0.1.0_x64-setup.exe"
)

$ErrorActionPreference = "Stop"

$bundleDir = Join-Path $PSScriptRoot "..\src-tauri\target\release\bundle\nsis"
$installerPath = Join-Path $bundleDir $InstallerName
$signaturePath = "$installerPath.sig"

if (-not (Test-Path $installerPath)) {
  throw "Installer not found: $installerPath"
}

if (-not (Test-Path $signaturePath)) {
  throw "Signature not found: $signaturePath"
}

$signature = (Get-Content $signaturePath -Raw).Trim()
$pubDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$downloadUrl = "https://github.com/$Repository/releases/latest/download/$InstallerName"
$outputPath = Join-Path $OutputDirectory "latest.json"

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null

$payload = [ordered]@{
  version = $Version
  notes = "Antislop $Version"
  pub_date = $pubDate
  platforms = [ordered]@{
    "windows-x86_64" = [ordered]@{
      signature = $signature
      url = $downloadUrl
    }
  }
}

$payload | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 $outputPath
Write-Host "Created $outputPath"
