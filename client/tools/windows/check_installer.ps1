# Builds the Windows installer (agent-office.iss) from an exported app and tries it as a person would, on a Windows
# runner: a silent install for this person, the files, the Start menu entry and the agentoffice: links' registration
# in place before the app's first start, the installed app loading the demo office (headless), and then a silent
# uninstall, while the app runs, that ends the app and removes all of that again. client-builds.yml runs it on every
# change; the release workflow runs it on the installer it publishes. An older build's pack beside the app (builds
# before the pack went inside the app) goes with the install.
#   pwsh client/tools/windows/check_installer.ps1 -SourceDir <folder with Agent Office.exe> -OutDir <folder> [-Version 1.2.3]
param(
  [Parameter(Mandatory = $true)][string]$SourceDir,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [string]$Version = "0.1.0"
)
$ErrorActionPreference = "Stop"

function Fail([string]$why) { Write-Host "::error::$why"; exit 1 }

# Inno Setup 6 is on GitHub's Windows runners
$iscc = @(
  (Join-Path ${env:ProgramFiles(x86)} "Inno Setup 6\ISCC.exe"),
  (Join-Path $env:ProgramFiles "Inno Setup 6\ISCC.exe"),
  (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe")
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $iscc) { Fail "no Inno Setup 6 (ISCC.exe) on this computer" }

$SourceDir = (Resolve-Path $SourceDir).Path
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path
if (-not (Test-Path (Join-Path $SourceDir "Agent Office.exe"))) { Fail "no Agent Office.exe in $SourceDir" }

$iss = Join-Path $PSScriptRoot "agent-office.iss"
& $iscc "/Qp" "/DAppVersion=$Version" "/DSourceDir=$SourceDir" "/DOutputDir=$OutDir" $iss
if ($LASTEXITCODE -ne 0) { Fail "the installer did not build ($LASTEXITCODE)" }
$setup = Join-Path $OutDir "agent-office-windows-setup.exe"
if (-not (Test-Path $setup)) { Fail "no $setup" }
Write-Host ("installer: {0} ({1:N1} MB)" -f $setup, ((Get-Item $setup).Length / 1MB))

# install, silently, for this person (no administrator)
$dir = Join-Path $env:LOCALAPPDATA "Programs\Agent Office"
$exe = Join-Path $dir "Agent Office.exe"
# what an older build left: its pack beside the app (the app now holds it inside)
$oldPack = Join-Path $dir "Agent Office.pck"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Set-Content -Path $oldPack -Value "an older build's pack"
$log = Join-Path $env:RUNNER_TEMP "agent-office-setup.log"
if (-not $env:RUNNER_TEMP) { $log = Join-Path $env:TEMP "agent-office-setup.log" }
$p = Start-Process -FilePath $setup -ArgumentList "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CURRENTUSER", "/LOG=`"$log`"" -PassThru -Wait
if ($p.ExitCode -ne 0) { Get-Content $log -Tail 40; Fail "the install failed ($($p.ExitCode))" }
foreach ($f in $exe, (Join-Path $dir "unins000.exe")) {
  if (-not (Test-Path $f)) { Get-Content $log -Tail 40; Fail "not installed: $f" }
}
if (Test-Path $oldPack) { Fail "the install left an older build's pack: $oldPack" }
$shortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Agent Office.lnk"
if (-not (Test-Path $shortcut)) { Fail "no Start menu entry at $shortcut" }
$key = "HKCU:\Software\Classes\agentoffice"
$want = "`"$exe`" -- `"--uri=%1`""
$cmd = (Get-ItemProperty -Path "$key\shell\open\command" -ErrorAction SilentlyContinue).'(default)'
if ($cmd -ne $want) { Fail "agentoffice: links run '$cmd', not '$want'" }
if ((Get-ItemProperty -Path $key).'URL Protocol' -ne "") { Fail "the key is not a URL protocol" }
Write-Host "installed: $dir; agentoffice: links run $cmd"
$uninst = Get-ChildItem "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall" |
  Where-Object { (Get-ItemProperty $_.PSPath).DisplayName -eq "Agent Office" } | Select-Object -First 1
if (-not $uninst) { Fail "the install is not in Apps and features" }
$shown = (Get-ItemProperty $uninst.PSPath).DisplayVersion
if ($shown -ne $Version) { Fail "Apps and features shows version '$shown', not '$Version'" }

# the installed app starts and loads the demo office
$report = Join-Path $OutDir "installed-report.jsonl"
Remove-Item $report -ErrorAction SilentlyContinue
$p = Start-Process -FilePath $exe -ArgumentList "--headless", "--", "--demo", "--quit-at=people_in", "--e2e-report=$report" -PassThru
$null = $p.Handle   # keeps the exit code readable after the process ends
if (-not $p.WaitForExit(300000)) { $p.Kill(); Fail "the installed app did not quit within 5 minutes" }
if (-not ((Test-Path $report) -and (Select-String -Path $report -Pattern '"m":"people_in"' -Quiet))) {
  $glog = Join-Path $env:APPDATA "Godot\app_userdata\Agent Office\logs\godot.log"
  if (Test-Path $glog) { Get-Content $glog -Tail 40 }
  Fail "the installed app did not load the demo office"
}
if ($p.ExitCode -ne 0) { Fail "the installed app quit with $($p.ExitCode)" }
# it found the links registered for itself, and left the registration as the installer wrote it
$cmd = (Get-ItemProperty -Path "$key\shell\open\command" -ErrorAction SilentlyContinue).'(default)'
if ($cmd -ne $want) { Fail "after the app's start, agentoffice: links run '$cmd', not '$want'" }
Write-Host "the installed app loaded the demo office"

# the app runs again (as when a person uninstalls it with the app open): a running Agent Office.exe cannot be
# deleted, so the uninstaller must end it first
$report = Join-Path $OutDir "installed-running.jsonl"
Remove-Item $report -ErrorAction SilentlyContinue
$running = Start-Process -FilePath $exe -ArgumentList "--headless", "--", "--demo", "--e2e-report=$report" -PassThru
$null = $running.Handle
$t0 = Get-Date
while (-not ((Test-Path $report) -and (Select-String -Path $report -Pattern '"m":"people_in"' -Quiet))) {
  if ($running.HasExited) { Fail "the installed app quit before the uninstall ($($running.ExitCode))" }
  if (((Get-Date) - $t0).TotalSeconds -gt 300) { $running.Kill(); Fail "the installed app did not load the demo office again" }
  Start-Sleep -Milliseconds 500
}
Write-Host "the installed app runs (process $($running.Id)); uninstalling now"

# uninstall, silently: the uninstaller runs a copy of itself and ends at once, so wait for the app and the files to go
$ulog = Join-Path (Split-Path $log) "agent-office-uninstall.log"
$p = Start-Process -FilePath (Join-Path $dir "unins000.exe") -ArgumentList "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/LOG=`"$ulog`"" -PassThru -Wait
if ($p.ExitCode -ne 0) { Fail "the uninstall failed ($($p.ExitCode))" }
if (-not $running.WaitForExit(60000)) {
  $running.Kill()
  if (Test-Path $ulog) { Get-Content $ulog -Tail 30 }
  Fail "the uninstaller did not end the running app"
}
# the app held its file open while it ran
$left = { @($exe) | Where-Object { Test-Path $_ } }
$t0 = Get-Date
while ((& $left) -and ((Get-Date) - $t0).TotalSeconds -lt 120) { Start-Sleep -Milliseconds 500 }
if (& $left) {
  if (Test-Path $ulog) { Get-Content $ulog -Tail 30 }
  Fail "the uninstall left $(& $left)"
}
if (Test-Path $shortcut) { Fail "the uninstall left the Start menu entry" }
if (Test-Path $key) { Fail "the uninstall left the agentoffice: registration" }
Write-Host "uninstalled: the app, its Start menu entry and its links' registration are gone"
