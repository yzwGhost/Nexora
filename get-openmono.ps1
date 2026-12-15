$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dest = Join-Path $root 'app/fonts/openmono'
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('nexora-font-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp, $dest -Force | Out-Null
try {
  $zip = Join-Path $tmp 'OpenMonoAll.zip'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/anomalyco/openmono/releases/latest/download/OpenMonoAll.zip' -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'extracted')
  $names = @('OpenMono-Regular.woff2','OpenMono-Bold.woff2','OpenMono-Italic.woff2')
  foreach ($name in $names) {
    $file = Get-ChildItem (Join-Path $tmp 'extracted') -Recurse -File -Filter $name | Select-Object -First 1
    if (-not $file) { throw "Missing $name in upstream release" }
    Copy-Item $file.FullName (Join-Path $dest $name) -Force
    $familyDir = Split-Path -Parent $file.Directory.FullName
    $license = Join-Path $familyDir 'OFL.txt'
    if (Test-Path $license) { Copy-Item $license (Join-Path $dest 'OFL.txt') -Force }
  }
  if (-not (Test-Path (Join-Path $dest 'OFL.txt'))) { throw 'OFL.txt not found; obtain the matching license from the upstream release before shipping.' }
  Write-Host "OpenMono ready: $dest"
} finally { Remove-Item $tmp -Recurse -Force }
