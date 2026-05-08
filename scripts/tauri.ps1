param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Args
)

$ErrorActionPreference = 'Stop'

$rustBin = Join-Path $env:USERPROFILE '.cargo\bin'
if (Test-Path $rustBin) {
  $env:PATH = "$rustBin;$env:PATH"
}

$tauriCmd = Join-Path $PSScriptRoot '..\node_modules\.bin\tauri.cmd'
if (-not (Test-Path $tauriCmd)) {
  throw "tauri CLI not found at $tauriCmd"
}

& $tauriCmd @Args
exit $LASTEXITCODE
