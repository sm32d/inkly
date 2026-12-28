<#
.SYNOPSIS
  Builds Inkly and wraps it in an MSIX package for the Microsoft Store.

.DESCRIPTION
  The Store signs MSIX packages itself, so the package you upload is unsigned.
  Identity values must match Partner Center exactly (Product management > Product identity).
  The defaults below are Inkly's registered Store identity (public values, not secrets).

.PARAMETER SelfSign
  Also signs the package with a throwaway self-signed certificate so it can be test-installed.
  Never upload that signed copy to the Store.

.EXAMPLE
  .\scripts\build-msix.ps1              # package to upload to Partner Center
  .\scripts\build-msix.ps1 -SelfSign    # extra signed copy for a local test install
#>
[CmdletBinding()]
param(
  [string]$IdentityName = 'SuMe.InklyPDF',
  [string]$Publisher = 'CN=F28D672E-AADE-4F4B-A35E-C656A9CC724C',
  [string]$PublisherDisplayName = 'SuMe',
  # Must match the product name reserved in Partner Center ("Inkly" itself was taken).
  [string]$DisplayName = 'Inkly PDF',
  [switch]$SelfSign,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$tauri = Join-Path $root 'src-tauri'
$outDir = Join-Path $tauri 'target\msix'
$stage = Join-Path $outDir 'stage'

# The Store wants a four-part version with a zero revision: 0.2.0 -> 0.2.0.0
$conf = Get-Content (Join-Path $tauri 'tauri.conf.json') -Raw | ConvertFrom-Json
if ($conf.version -notmatch '^(\d+)\.(\d+)\.(\d+)') { throw "Cannot read version '$($conf.version)'" }
$version = "$($Matches[1]).$($Matches[2]).$($Matches[3]).0"

# Newest Windows SDK that has makeappx.
$sdkBin = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin' -Directory |
  Where-Object { Test-Path (Join-Path $_.FullName 'x64\makeappx.exe') } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $sdkBin) { throw 'Windows 10/11 SDK not found (makeappx.exe). Install it with Visual Studio Build Tools.' }
$makeappx = Join-Path $sdkBin.FullName 'x64\makeappx.exe'
$signtool = Join-Path $sdkBin.FullName 'x64\signtool.exe'

if (-not $SkipBuild) {
  Push-Location $root
  try {
    npx tauri build --no-bundle
    if ($LASTEXITCODE -ne 0) { throw 'tauri build failed' }
  } finally { Pop-Location }
}

$exe = Join-Path $tauri 'target\release\inkly.exe'
if (-not (Test-Path $exe)) { throw "Missing $exe" }

# Stage the package contents.
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $stage | Out-Null
Copy-Item $exe $stage
Copy-Item (Join-Path $tauri 'target\release\InklyExplorer.dll') $stage
# Icons come pre-rendered in several sizes (scripts/make-msix-assets.ps1); resources.pri below indexes them.
Copy-Item (Join-Path $tauri 'msix\Assets') (Join-Path $stage 'Assets') -Recurse

$esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
$manifest = Get-Content (Join-Path $tauri 'msix\AppxManifest.xml.template') -Raw
$manifest = $manifest.Replace('{{IDENTITY_NAME}}', (& $esc $IdentityName)).
  Replace('{{PUBLISHER}}', (& $esc $Publisher)).
  Replace('{{PUBLISHER_DISPLAY_NAME}}', (& $esc $PublisherDisplayName)).
  Replace('{{DISPLAY_NAME}}', (& $esc $DisplayName)).
  Replace('{{VERSION}}', $version)
[System.IO.File]::WriteAllText((Join-Path $stage 'AppxManifest.xml'), $manifest, (New-Object System.Text.UTF8Encoding($false)))

# Index the scaled and target-sized icons so Windows picks the right one (and no white plate) per surface.
$makepri = Join-Path $sdkBin.FullName 'x64\makepri.exe'
$priConfig = Join-Path $outDir 'priconfig.xml'
& $makepri createconfig /cf $priConfig /dq en-US /pv 10.0.0 /o
if ($LASTEXITCODE -ne 0) { throw 'makepri createconfig failed' }
# The default config splits resources into per-scale .pri packs; keep one resources.pri instead.
$cfg = New-Object System.Xml.XmlDocument
$cfg.Load($priConfig)
$pack = $cfg.SelectSingleNode('/resources/packaging')
if ($pack) { [void]$pack.ParentNode.RemoveChild($pack) }
$cfg.Save($priConfig)
& $makepri new /pr $stage /cf $priConfig /mn (Join-Path $stage 'AppxManifest.xml') /of (Join-Path $stage 'resources.pri') /o
if ($LASTEXITCODE -ne 0) { throw 'makepri new failed' }

$msix = Join-Path $outDir "Inkly_${version}_x64.msix"
if (Test-Path $msix) { Remove-Item $msix -Force }
& $makeappx pack /d $stage /p $msix /o
if ($LASTEXITCODE -ne 0) { throw 'makeappx pack failed' }
Write-Host "Built $msix"

if ($SelfSign) {
  $cert = New-SelfSignedCertificate -Type Custom -Subject $Publisher -KeyUsage DigitalSignature `
    -FriendlyName 'Inkly MSIX test' -CertStoreLocation 'Cert:\CurrentUser\My' `
    -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
  & $signtool sign /fd SHA256 /sha1 $cert.Thumbprint $msix
  if ($LASTEXITCODE -ne 0) { throw 'signtool failed' }
  $cer = Join-Path $outDir 'Inkly-test.cer'
  Export-Certificate -Cert $cert -FilePath $cer | Out-Null
  Write-Host ''
  Write-Host 'Self-signed for testing only. To install it (elevated PowerShell):'
  Write-Host "  Import-Certificate -FilePath '$cer' -CertStoreLocation Cert:\LocalMachine\TrustedPeople"
  Write-Host "  Add-AppxPackage '$msix'"
  Write-Host 'To remove it afterwards:  Get-AppxPackage *Inkly* | Remove-AppxPackage'
} else {
  Write-Host 'Unsigned, which is what the Microsoft Store expects. It will not install locally until signed.'
}
