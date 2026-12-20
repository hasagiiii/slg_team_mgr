$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$source=Join-Path $PSScriptRoot '.scratch\roster-long.jpg'
$img=[Drawing.Bitmap]::FromFile($source)
$tops=@(9,279,549,819,1089,1359,1630,1900,2169,2439,2709,2980,3250,3519,3789,4059,4329,4600,4870,5139,5409,5680,5950,6219,6490,6759)
function Region($x,$y,$w,$h){
 $part=$img.Clone([Drawing.Rectangle]::new($x,$y,$w,$h),[Drawing.Imaging.PixelFormat]::Format24bppRgb)
 $ms=[IO.MemoryStream]::new()
 try{$part.Save($ms,[Drawing.Imaging.ImageFormat]::Png);[Convert]::ToBase64String($ms.ToArray())}finally{$part.Dispose();$ms.Dispose()}
}
try{
 if($img.Width -ne 529 -or $img.Height -ne 7908){throw 'Unexpected source dimensions'}
 $all=for($id=0;$id -lt 76;$id++){
  $row=[int][math]::Floor($id/3)
  $x=12+176*($id%3);$y=$tops[$row]
  if($id -lt 12 -and $y+113 -ge @(124,394,664,934)[$row]){throw 'Unsafe banner boundary'}
  [ordered]@{id=$id;face=Region ($x+35) ($y+2) 116 111;badge=Region ($x+5) ($y+40) 28 31;other=Region ($x+5) ($y+73) 28 31;label=Region ($x+1) ($y+192) 152 55}
 }
 if($all.Count -ne 76){throw 'Incomplete collection'}
 $all | ConvertTo-Json -Compress | Set-Content -Encoding Ascii -LiteralPath (Join-Path $PSScriptRoot '.scratch\collection.json')
}finally{$img.Dispose()}
