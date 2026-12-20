[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$CitizenJson,
    [Parameter(Mandatory)][string]$GatewayJson
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
function Read-ErsClient([string]$File, [string]$Package) {
    $cfg = Get-Content -LiteralPath $File -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($cfg.private_key -or $cfg.type -or $cfg.project_info.project_id -ne 'emergency-response-11a1c') {
        throw 'Expected an ERS Firebase Android client configuration.'
    }
    $clients = @($cfg.client | Where-Object { $_.client_info.android_client_info.package_name -ceq $Package })
    if ($clients.Count -ne 1) { throw "Expected one client for $Package." }
    $client = $clients[0]
    $number = [string]$cfg.project_info.project_number
    $appId = [string]$client.client_info.mobilesdk_app_id
    $key = [string](@($client.api_key)[0].current_key)
    if ($number -notmatch '^\d+$' -or $appId -notmatch "^1:$($number):android:[a-f0-9]+$" -or $key -notmatch '^[a-zA-Z0-9_-]{30,60}$') {
        throw "Incomplete Firebase client for $Package."
    }
    return [ordered]@{google_app_id=$appId;google_api_key=$key;project_id=$cfg.project_info.project_id;gcm_defaultSenderId=$number}
}
$citizen = Read-ErsClient $CitizenJson 'com.example.myapplication.classic'
$gateway = Read-ErsClient $GatewayJson 'com.example.myapplication2.startupcheck'
if ($citizen.gcm_defaultSenderId -ne $gateway.gcm_defaultSenderId) { throw 'Mismatched Firebase projects.' }
$cPath = Join-Path $root 'EmergencyLocationApp/app/src/cloud/google-services.json'
$gPath = Join-Path $root 'EmergencyCallGatewayApp/app/src/cloud/res/values/firebase.xml'
foreach ($path in $cPath,$gPath) {
    if (Test-Path -LiteralPath $path) { throw "Already configured. Back up the local file before replacing it at $path" }
    [void][IO.Directory]::CreateDirectory((Split-Path $path -Parent))
}
$doc = [xml]'<resources/>'
foreach ($item in $gateway.GetEnumerator()) {
    $str = $doc.CreateElement('string')
    $str.SetAttribute('name', $item.Key)
    $str.SetAttribute('translatable', 'false')
    $str.InnerText = $item.Value
    [void]$doc.DocumentElement.AppendChild($str)
}
[IO.File]::Copy((Resolve-Path -LiteralPath $CitizenJson).Path, $cPath, $false)
$doc.Save($gPath)
Write-Output 'Configured Citizen and Gateway cloud builds in ignored local files.'
