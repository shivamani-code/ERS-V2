$ErrorActionPreference = 'Stop'
$expected = @('ERS-Citizen-Classic-v4-Cloud.apk','ERS-Gateway-v5-Cloud.apk','ERS-Driver-v3.apk')
$seen = @()
foreach ($line in Get-Content -LiteralPath (Join-Path $PSScriptRoot 'SHA256SUMS.txt')) {
    if ($line -notmatch '^([a-f0-9]{64})  ([A-Za-z0-9.-]+\.apk)$') { throw 'Invalid checksum entry.' }
    $name = $Matches[2]
    $sha = $Matches[1]
    if ($name -cnotin $expected -or $name -in $seen) { throw 'Unexpected or duplicate APK.' }
    $seen += $name
    $actual = Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $name) -Algorithm SHA256
    if ($actual.Hash -ne $sha) { throw "Checksum mismatch for $name" }
    Write-Output "Verified $name"
}
if ($seen.Count -ne $expected.Count) { throw 'Incomplete APK list.' }
