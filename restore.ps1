$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$source=[Drawing.Bitmap]::FromFile((Join-Path $PSScriptRoot '.scratch\missing.png'))
$preview=[Drawing.Bitmap]::new(750,388)
$g=[Drawing.Graphics]::FromImage($preview)
$g.Clear([Drawing.Color]::FromArgb(173,181,173))
$attrs=[Drawing.Imaging.ImageAttributes]::new()
$matrix=[Drawing.Imaging.ColorMatrix]::new()
$matrix.Matrix00=2.5
$matrix.Matrix11=2.5
$matrix.Matrix22=2.5
$attrs.SetColorMatrix($matrix)
function Extract($x,$y,$w,$h){
 $part=$preview.Clone([Drawing.Rectangle]::new($x,$y,$w,$h),[Drawing.Imaging.PixelFormat]::Format24bppRgb)
 $stream=[IO.MemoryStream]::new()
 try {
  $part.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
  [Convert]::ToBase64String($stream.ToArray())
 }finally{ $part.Dispose(); $stream.Dispose() }
}
try {
 if($source.Width -ne 750 -or $source.Height -ne 388){throw 'Wrong source size'}
 $left=@(11,264,518)
 foreach($x in $left){
  $rect=[Drawing.Rectangle]::new($x,11,223,358)
  $g.DrawImage($source,$rect,$x,11,223,358,[Drawing.GraphicsUnit]::Pixel,$attrs)
 }
 $g.Flush()
 $assets=for($i=0;$i -lt 3;$i++){
  $x=$left[$i]
  $white=0
  for($yy=70;$yy -lt 109;$yy++){for($xx=$x+11;$xx -lt $x+46;$xx++){
   $c=$preview.GetPixel($xx,$yy)
   if($c.R -ge 245 -and $c.G -ge 245 -and $c.B -ge 245){$white++}
  }}
  if($white -lt 5){throw 'White point check failed'}
  Write-Host "Card $i restored white pixels: $white"
  [ordered]@{face=Extract ($x+50) 15 167 160;badge=Extract ($x+8) 68 40 45;other=Extract ($x+8) 115 40 45;label=Extract ($x+2) 288 219 79}
 }
 $assets | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $PSScriptRoot '.scratch\restored.json') -Encoding Ascii
 $preview.Save((Join-Path $PSScriptRoot 'restored.png'),[Drawing.Imaging.ImageFormat]::Png)
}finally{$g.Dispose();$attrs.Dispose();$preview.Dispose();$source.Dispose()}
