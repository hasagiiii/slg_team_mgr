$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$layout=@(
  @(36,289,542,21,410),
  @(8,261,514,12,402),
  @(14,267,520,18,407),
  @(29,282,535,18,407),
  @(36,289,542,21,410)
)
$assets=@()
function Slice($image,$x,$y,$width,$height,$format) {
  $rect=New-Object System.Drawing.Rectangle($x,$y,$width,$height)
  $part=$image.Clone($rect,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $stream=New-Object IO.MemoryStream
  try {
    $part.Save($stream,$format)
    [Convert]::ToBase64String($stream.ToArray())
  } finally { $stream.Dispose(); $part.Dispose() }
}
for($k=0;$k -lt $layout.Count;$k++) {
  $source=Join-Path $PSScriptRoot ('.scratch\'+($k+1)+'.png')
  $img=[Drawing.Bitmap]::FromFile($source)
  try {
    $grid=$layout[$k]
    for($j=0;$j -lt 6;$j++) {
      $x=$grid[$j%3]; $y=$grid[3+[int]($j -ge 3)]
      $assets+=@{
        face=Slice $img ($x+52) ($y+4) 162 158 ([Drawing.Imaging.ImageFormat]::Jpeg)
        first=Slice $img ($x+9) ($y+58) 38 43 ([Drawing.Imaging.ImageFormat]::Png)
        second=Slice $img ($x+9) ($y+105) 38 43 ([Drawing.Imaging.ImageFormat]::Png)
      }
    }
  } finally { $img.Dispose() }
}
$assets | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $PSScriptRoot '.scratch\crops.json') -Encoding Ascii
Write-Output ('Extracted portraits: '+$assets.Count)
