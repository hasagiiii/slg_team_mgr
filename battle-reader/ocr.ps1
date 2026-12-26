$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-OcrResult($op, [type]$kind) {
    $task = $method.MakeGenericMethod($kind).Invoke($null, @($op))
    $task.GetAwaiter().GetResult()
}
$lang = [Windows.Globalization.Language]::new('zh-CN')
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if (-not $engine) { throw 'Missing zh-CN OCR' }
$rows = [Collections.Generic.List[object]]::new()
if (!$frameDir) { $frameDir = '.' }
foreach ($img in Get-ChildItem -LiteralPath $frameDir -File -Filter '*.png' | Where-Object { $_.BaseName -match '^\d+$' } | Sort-Object Name) {
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([IO.File]::OpenRead($img.FullName))
    $decoder = Wait-OcrResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Wait-OcrResult ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Wait-OcrResult ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    foreach ($line in $result.Lines) {
        $box = @($line.Words | ForEach-Object { $_.BoundingRect })[0]
        if ($null -eq $box) { continue }
        $cy = [double]($box.Y) + ([double]($box.Height) / 2.0)
        $rows.Add(@{page=[int]$img.BaseName; x=$box.X; y=$cy; text=$line.Text})
    }
    $bitmap.Dispose()
    $stream.Dispose()
}
[IO.File]::WriteAllText((Join-Path (Get-Location) 'lines.json'), (ConvertTo-Json -InputObject $rows.ToArray() -Compress), [Text.Encoding]::UTF8)
