param(
  [string]$OutputName = "SDG_foodBridge_ gayatri_taur.pdf"
)
$Root = Split-Path -Parent $PSScriptRoot
node (Join-Path $Root "scripts\build-pdf.mjs") $OutputName
