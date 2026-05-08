param(
  [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$dist = Join-Path $RepoRoot 'dist'
$esbuild = Join-Path $RepoRoot 'node_modules\@esbuild\win32-x64\esbuild.exe'

if (-not (Test-Path $esbuild)) {
  throw "esbuild.exe not found at $esbuild"
}

New-Item -ItemType Directory -Force -Path $dist | Out-Null
Copy-Item -Force (Join-Path $RepoRoot 'index.html') (Join-Path $dist 'index.html')

$assetsSrc = Join-Path $RepoRoot 'src\assets'
$assetsDist = Join-Path $dist 'assets'
if (Test-Path $assetsSrc) {
  New-Item -ItemType Directory -Force -Path $assetsDist | Out-Null
  Copy-Item -Force -Recurse (Join-Path $assetsSrc '*') $assetsDist
}

$lightLogo = Join-Path $RepoRoot 'src-tauri\icons\white\1024x1024.png'
if (Test-Path $lightLogo) {
  New-Item -ItemType Directory -Force -Path $assetsDist | Out-Null
  Copy-Item -Force $lightLogo (Join-Path $assetsDist 'app-logo-light.png')
}

Write-Host "Starting esbuild dev server on http://127.0.0.1:1421"

& $esbuild `
  (Join-Path $RepoRoot 'src\main.tsx') `
  --bundle `
  --format=esm `
  --platform=browser `
  --outdir=$dist `
  --entry-names=[name] `
  --loader:.css=css `
  --sourcemap `
  --servedir=$dist `
  --serve=127.0.0.1:1421 `
  --watch=forever
