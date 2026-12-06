<#
.SYNOPSIS
  Regenerates the MSIX icon set in src-tauri/msix/Assets from app-icon.svg.

.DESCRIPTION
  Renders two 1024 px masters with headless Edge (transparent background), then scales them with
  System.Drawing:
    icon  - the full green app tile, for the taskbar, title bar and Store logo
    glyph - just the white pen stroke, for the Start tile (which supplies the green background)
  The results are committed, so a normal build does not need Edge. Run this only when app-icon.svg changes.
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$assets = Join-Path $root 'src-tauri\msix\Assets'
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) 'inkly-msix-assets'
New-Item -ItemType Directory -Force $assets, $tmp | Out-Null

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { throw 'Microsoft Edge not found' }

$svg = Get-Content (Join-Path $root 'app-icon.svg') -Raw
$rect = [regex]::Match($svg, '<rect[^>]*/>').Value
$path = [regex]::Match($svg, '<path[^>]*/>').Value

function Render-Master($name, $viewBox, $body) {
  $html = "<!doctype html><meta charset=utf-8><style>html,body{margin:0;background:transparent}svg{display:block}</style><svg xmlns='http://www.w3.org/2000/svg' width='1024' height='1024' viewBox='$viewBox'>$body</svg>"
  $page = Join-Path $tmp "$name.html"
  $png = Join-Path $tmp "$name.png"
  Set-Content $page $html -Encoding utf8
  & $edge --headless --disable-gpu --hide-scrollbars --default-background-color=00000000 --window-size=1024,1024 "--screenshot=$png" ("file:///" + $page.Replace('\', '/')) | Out-Null
  Start-Sleep -Seconds 3
  if (-not (Test-Path $png)) { throw "Render failed for $name" }
  return $png
}

# The tile is 704x832 inside the 1024 canvas; a 832 square centred on it fills the height.
$iconMaster = Render-Master 'icon' '96 96 832 832' ($rect + $path)
# The pen stroke spans about 288..736 x 288..704; frame it with some air.
$glyphBody = $path -replace 'stroke="#fff"', 'stroke="#fff"'
$glyphMaster = Render-Master 'glyph' '160 144 704 704' $glyphBody

Add-Type -AssemblyName System.Drawing
function Save-Scaled($master, $size, $file) {
  $src = [System.Drawing.Image]::FromFile($master)
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($src, 0, 0, $size, $size)
  $g.Dispose(); $src.Dispose()
  $bmp.Save((Join-Path $assets $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

Get-ChildItem $assets -Filter *.png | Remove-Item -Force

# App list, taskbar, title bar: 44x44 at 100..400 percent, plus fixed target sizes (plated and unplated).
$scales = @{ 100 = 1.0; 125 = 1.25; 150 = 1.5; 200 = 2.0; 400 = 4.0 }
foreach ($s in $scales.Keys) { Save-Scaled $iconMaster ([int][math]::Round(44 * $scales[$s])) "Square44x44Logo.scale-$s.png" }
foreach ($t in 16, 24, 32, 48, 256) {
  Save-Scaled $iconMaster $t "Square44x44Logo.targetsize-$t.png"
  Save-Scaled $iconMaster $t "Square44x44Logo.targetsize-${t}_altform-unplated.png"
}
# Start tile: white pen stroke only, on the manifest's green BackgroundColor.
foreach ($s in $scales.Keys) { Save-Scaled $glyphMaster ([int][math]::Round(150 * $scales[$s])) "Square150x150Logo.scale-$s.png" }
# Store logo shown in Partner Center and installer dialogs.
Save-Scaled $iconMaster 50 'StoreLogo.scale-100.png'
Save-Scaled $iconMaster 100 'StoreLogo.scale-200.png'

Get-ChildItem $assets | Select-Object Name, Length
