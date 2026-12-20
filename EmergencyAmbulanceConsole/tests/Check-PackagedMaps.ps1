$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$app=Split-Path $PSScriptRoot -Parent
$ops=Join-Path (Split-Path $app -Parent) 'EmergencyLogMonitor_Web'
$tiles=Get-ChildItem (Join-Path $ops 'hyderabad') -Filter '*.json.gz' -File
if ($tiles.Count -ne 252){throw 'Incomplete regional map snapshot'}
$sha=[Security.Cryptography.SHA256]::Create()
function Get-AssetDigest([IO.Stream]$Stream, [bool]$Gzip) {
    if ($Gzip){$Stream=[IO.Compression.GZipStream]::new($Stream,[IO.Compression.CompressionMode]::Decompress)}
    try {return [Convert]::ToBase64String($sha.ComputeHash($Stream))}
    finally {$Stream.Dispose()}
}
try {
    foreach ($type in 'debug','practice'){
        $file=Join-Path $app "app/build/outputs/apk/$type/app-$type.apk"
        $apk=[IO.Compression.ZipFile]::OpenRead($file)
        try {
            foreach ($tile in $tiles) {
                $name="assets/hyderabad/$($tile.BaseName)"
                $entry=$apk.GetEntry($name)
                if (!$entry){$entry=$apk.GetEntry("$name.gz")}
                if (!$entry){throw "Missing map tile $name"}
                $expected=Get-AssetDigest $tile.OpenRead() $true
                $actual=Get-AssetDigest $entry.Open() ($entry.Name.EndsWith('.gz'))
                if ($actual -cne $expected){throw "Invalid map tile $name"}
            }
            foreach ($name in 'driver.js','driver.css','index.html','streetmap.js','leaflet.js','leaflet.css'){
                $entry=$apk.GetEntry("assets/$name")
                $src=if ($name -like 'leaflet.*'){Join-Path $ops "node_modules/leaflet/dist/$name"}elseif ($name -eq 'streetmap.js'){Join-Path $ops $name}else{Join-Path $app $name}
                if (!$entry -or (Get-AssetDigest $entry.Open() $false) -cne (Get-AssetDigest ([IO.File]::OpenRead($src)) $false)){
                    throw "Missing or outdated asset $name"
                }
            }
            Write-Output "$type passed. Verified six UI files and $($tiles.Count) street tiles against source."
        } finally {$apk.Dispose()}
    }
} finally {$sha.Dispose()}
