param([switch]$Simulation, [switch]$Practice)
$ErrorActionPreference = 'Stop'
$port = if ($Practice) {16319} elseif ($Simulation) {14319} else {4319}
$folder = if ($Practice) {'operations-practice'} elseif ($Simulation) {'operations-test'} else {'operations'}
$runtime = Join-Path $env:LOCALAPPDATA "ERS-demo-runtime\$folder"
$keyFile = Join-Path $runtime 'admin.key'
$url = "http://127.0.0.1:$port"
function Test-ErsOperations {
    try {
        $key = [IO.File]::ReadAllText($keyFile)
        $response = Invoke-RestMethod -Method Post -Uri "$url/status" -Headers @{Authorization="Bearer $key"} -ContentType 'application/json' -Body '{}' -TimeoutSec 3
        return ($null -ne $response.now -and (!$Practice -or $response.practice))
    } catch {return $false}
}
if (-not (Test-ErsOperations)) {
    if (Get-NetTCPConnection -State Listen -LocalPort @($port,($port+1)) -ErrorAction SilentlyContinue) {throw 'ERS ports in use. Check the running instance.'}
    $nodeArguments = if ($Practice) {'operations.js --practice'} elseif ($Simulation) {'operations.js --test'} else {'operations.js'}
    $service = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList $nodeArguments -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
    for ($i=0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 350
        if ($service.HasExited) {throw 'Operations service exited. Check Node and dependencies.'}
        if (Test-ErsOperations) {break}
    }
    if (-not (Test-ErsOperations)) {throw 'Operations did not start.'}
}
$key = [IO.File]::ReadAllText($keyFile)
Start-Process -FilePath "$url/#$key"
