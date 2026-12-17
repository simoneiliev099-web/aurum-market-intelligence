# Turns AURUM's start at Windows sign-in on or off, for the current user only.
param([switch]$Off, [switch]$Stop)
$name = 'AURUM'
$root = $PSScriptRoot
function Stop-Aurum {
  $f = Join-Path $root 'data\run.pid'
  if (-not (Test-Path $f)) { return }
  $id = [int](Get-Content $f)
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
  # only our own process: a process id can be reused by another program
  if ($p -and $p.CommandLine -like '*run.cjs*') { & taskkill.exe /PID $id /T /F | Out-Null }
  Remove-Item $f -Force
}
if ($Stop) { Stop-Aurum; 'AURUM is stopped.'; return }
if ($Off) { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue; 'Autostart is OFF.'; return }
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "$env:ProgramFiles\nodejs\node.exe" }
$cmd = "Start-Process -WindowStyle Hidden -FilePath '$node' -ArgumentList 'run.cjs','--hidden' -WorkingDirectory '$root'"
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"$cmd`""
$t = New-ScheduledTaskTrigger -AtLogOn -User $user
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $name -Action $a -Trigger $t -Settings $s -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) -Force -ErrorAction Stop | Out-Null
'Autostart is ON.'
