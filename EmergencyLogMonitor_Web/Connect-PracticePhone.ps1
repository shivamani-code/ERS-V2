param([string]$Serial, [switch]$ListOnly, [switch]$Driver)
$ErrorActionPreference='Stop'
$port=if ($Driver){4320}else{16320}
$package=if ($Driver){'org.ers.driver.test'}else{'org.ers.driver.practice'}
$app=if ($Driver){'ERS Driver'}else{'ERS Driver Practice'}
$panel=if ($Driver){'Open ERS Admin.cmd'}else{'Start ERS Practice.cmd'}
$adb=Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (!(Test-Path $adb)) {$adb=(Get-Command adb.exe).Source}
$devices=@(& $adb devices -l | Where-Object {$_ -match '^\S+\s+device\s+'})
if($ListOnly){$devices;return}
$eligible=@(foreach($row in $devices){
    $id=($row -split '\s+')[0]
    if ($Serial -and $Serial -ne $id){continue}
    if ((& $adb -s $id shell pm path $package) -match '^package:'){$id}
})
if (!$eligible.Count){throw "No authorized phone with $app installed. Install the APK, unlock the phone and authorize debugging."}
if ($eligible.Count -ne 1){throw 'More than one eligible device. Supply -Serial to select one.'}
$target=$eligible[0]
$routes=& $adb -s $target reverse --list
if ($routes -match " tcp:$port (?!tcp:$port$)"){throw 'The phone port is already used. Existing connection left untouched.'}
try {$available=Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/" -TimeoutSec 3 -MaximumRedirection 0}
catch {throw "Start $panel first."}
if($available.StatusCode -ne 200 -or $available.Content -notmatch 'ERS Driver'){throw "Check the driver service, then run $panel."}
if (!($routes -match " tcp:$port tcp:$port$")){
    & $adb -s $target reverse --no-rebind "tcp:$port" "tcp:$port"
    if ($LASTEXITCODE -ne 0){throw 'Could not connect driver port.'}
}
if (!((& $adb -s $target reverse --list) -match " tcp:$port tcp:$port$")){throw 'Connection verification failed.'}
Write-Host "$app connected. Choose Fleet and Pair driver device in the matching panel, then enter the code on this phone."
