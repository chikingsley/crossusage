#!/usr/bin/env bash
# Copy a built Windows NSIS installer to a target Windows PC over SSH and install + launch it.
# Usage: ./scripts/install-windows.sh <ssh-host> [installer-path]
# (Or set CROSSUSAGE_WIN_SSH_HOST instead of passing <ssh-host>.)
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
host="${1:-${CROSSUSAGE_WIN_SSH_HOST:-}}"
if [[ -z "$host" ]]; then
  echo "Usage: $0 <ssh-host> [installer-path]" >&2
  exit 2
fi
installer="${2:-$(ls -t "$repo"/target/x86_64-pc-windows-msvc/release/bundle/nsis/*-setup.exe | head -1)}"
if [[ ! -f "$installer" ]]; then
  echo "Installer not found: $installer" >&2
  exit 1
fi

echo "Installing $(basename "$installer") onto $host"
scp -q "$installer" "$host:crossusage-setup.exe"

ps_encoded=$(node -e '
const script = `
$ErrorActionPreference = "Stop"
Get-Process crossusage -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 600
$installer = Join-Path $env:USERPROFILE "crossusage-setup.exe"
$p = Start-Process $installer -ArgumentList "/S" -Wait -PassThru
if ($p.ExitCode -ne 0) { exit $p.ExitCode }
Remove-Item $installer -Force -ErrorAction SilentlyContinue
$exe = Join-Path $env:LOCALAPPDATA "crossusage\\crossusage.exe"
if (-not (Test-Path $exe)) {
  $found = Get-ChildItem -Path $env:LOCALAPPDATA -Filter "crossusage.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { $exe = $found.FullName }
}
if (-not (Test-Path $exe)) {
  Write-Error "Installed crossusage.exe not found under $env:LOCALAPPDATA"
  exit 1
}
$ver = (Get-Item $exe).VersionInfo.ProductVersion
Write-Output ("Installed: " + $exe + " (version " + $ver + ")")
$taskName = "CrossUsageLaunch"
$action = New-ScheduledTaskAction -Execute $exe
$principal = New-ScheduledTaskPrincipal -UserId ($env:USERDOMAIN + "\\" + $env:USERNAME) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 0)
Register-ScheduledTask -TaskName $taskName -Action $action -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 3
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue | Out-Null
$proc = Get-Process crossusage -ErrorAction SilentlyContinue | Select-Object -First 1
if ($proc) {
  Write-Output ("Running: pid=" + $proc.Id + " session=" + $proc.SessionId + " path=" + $proc.Path)
} else {
  Write-Output "Note: installer finished, launch deferred or awaiting interactive session."
}
`;
process.stdout.write(Buffer.from(script, "utf16le").toString("base64"));
')

ssh -n -o BatchMode=yes "$host" "powershell -NoProfile -EncodedCommand $ps_encoded"
