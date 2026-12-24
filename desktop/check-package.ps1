param([string]$Executable)
$ErrorActionPreference = 'Stop'
$exe = Join-Path $PSScriptRoot 'release/win-unpacked/INDUS RELAY.exe'
if ($Executable) { $exe = $Executable }
$profile = Join-Path $env:RUNNER_TEMP ([guid]::NewGuid().ToString())
$relay = Start-Process -FilePath $exe -ArgumentList "--user-data-dir=`"$profile`"" -PassThru
try {
  for ($attempt=0; $attempt -lt 35; $attempt++) {
    Start-Sleep -Seconds 1
    $relay.Refresh()
    if ($relay.HasExited) { throw 'Early exit' }
    if ($relay.MainWindowTitle -notmatch 'INDUS RELAY|First-time owner setup') { continue }
    $listener = Get-NetTCPConnection -OwningProcess $relay.Id -State Listen -ErrorAction SilentlyContinue | Where-Object LocalAddress -eq '127.0.0.1'
    foreach ($item in $listener) {
      $url = "http://127.0.0.1:$($item.LocalPort)"
      $health = Invoke-RestMethod "$url/api/health" -TimeoutSec 4
      if ($health.version -eq '0.3.1' -and $health.product -eq 'indus-relay' -and (Invoke-RestMethod "$url/api/setup").initialized -eq $false) {
        Write-Host 'PASS packaged foreground window, local health, clean setup'
        return
      }
    }
  }
  throw "Missing packaged UI or listener. Title was $($relay.MainWindowTitle)"
} finally {
  if (!$relay.HasExited) { Stop-Process -Id $relay.Id -Force }
}
