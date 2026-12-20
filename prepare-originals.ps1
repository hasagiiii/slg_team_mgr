$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
# Source order: the five original six-card PNGs. Entries are stable roster IDs.
$grids=@(
 @(36,21,389,19,20,21,22,23,24),
 @(8,12,390,0,1,2,3,4,5),
 @(14,18,389,6,7,8,9,10,11),
 @(29,18,389,12,13,14,16,17,18),
 @(36,21,389,25,26,27,28,29,30)
)
$dest=Join-Path $PSScriptRoot 'original-cards'
if(!(Test-Path -LiteralPath $dest)){New-Item -ItemType Directory -Path $dest | Out-Null}
function SaveRegion($src,$x,$y,$w,$h,$name){
 $tile=$src.Clone([Drawing.Rectangle]::new($x,$y,$w,$h),[Drawing.Imaging.PixelFormat]::Format24bppRgb)
 try{$tile.Save((Join-Path $dest $name),[Drawing.Imaging.ImageFormat]::Png)}finally{$tile.Dispose()}
}
for($i=0;$i -lt $grids.Count;$i++){
 $grid=$grids[$i]
 $src=[Drawing.Bitmap]::FromFile((Join-Path $PSScriptRoot ('.scratch\'+($i+1)+'.png')))
 try{
  for($j=0;$j -lt 6;$j++){
   $id=$grid[3+$j]
   $x=$grid[0]+253*($j%3);$y=$grid[1]+$grid[2]*[int]($j -ge 3)
   SaveRegion $src ($x+52) ($y+4) 162 158 "$id-face.png"
   SaveRegion $src ($x+7) ($y+56) 42 46 "$id-badge.png"
   SaveRegion $src ($x+7) ($y+103) 42 46 "$id-other.png"
   if($id -ge 12){SaveRegion $src ($x+3) ($y+3) 216 352 "$id-card.png";continue}
   # Keep source pixels intact outside a narrow blend between the edges of the team overlay.
   $card=[Drawing.Bitmap]::new(216,302)
   $g=[Drawing.Graphics]::FromImage($card)
   try{
    $g.DrawImageUnscaled($src,(-$x-3),(-$y-3))
    $g.SetClip([Drawing.Rectangle]::new(0,155,216,147))
    $g.DrawImageUnscaled($src,(-$x-3),(-$y-53))
    $g.Flush()
    for($r=0;$r -lt 6;$r++){
     $weight=($r+1)/7
     for($c=0;$c -lt 216;$c++){
      $a=$src.GetPixel(($x+3+$c),($y+158+$r));$b=$src.GetPixel(($x+3+$c),($y+208+$r))
      $color=[Drawing.Color]::FromArgb([int]($a.R+($b.R-$a.R)*$weight),[int]($a.G+($b.G-$a.G)*$weight),[int]($a.B+($b.B-$a.B)*$weight))
      $card.SetPixel($c,(155+$r),$color)
     }
    }
    $card.Save((Join-Path $dest "$id-card.png"),[Drawing.Imaging.ImageFormat]::Png)
   }finally{$g.Dispose();$card.Dispose()}
  }
 }finally{$src.Dispose()}
}
