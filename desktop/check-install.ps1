# Exercise the installer only on a disposable GitHub-hosted Windows worker.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'Disposable GitHub-hosted test runner required.'
}
$installer = @(Get-ChildItem (Join-Path $PSScriptRoot 'release/INDUS-RELAY-Setup-*.exe'))
if ($installer.Count -ne 1) { throw 'Expected one x64 installer' }
$folder = Join-Path $env:RUNNER_TEMP ('relay-install-' + [guid]::NewGuid())
$install = Start-Process -FilePath $installer[0].FullName -ArgumentList "/S /D=$folder" -PassThru -Wait
if ($install.ExitCode -ne 0) { throw 'Installer failed' }
$exe = Join-Path $folder 'INDUS RELAY.exe'
if (!(Test-Path $exe)) { throw 'Installed executable missing' }
& (Join-Path $PSScriptRoot 'check-package.ps1') -Executable $exe
$uninstaller = @(Get-ChildItem (Join-Path $folder 'Uninstall*.exe'))
if ($uninstaller.Count -ne 1) { throw 'Uninstaller missing' }
$remove = Start-Process -FilePath $uninstaller[0].FullName -ArgumentList '/S' -PassThru -Wait
for ($i=0; $i -lt 15 -and (Test-Path $exe); $i++) { Start-Sleep -Seconds 1 }
if ($remove.ExitCode -ne 0 -or (Test-Path $exe)) { throw 'Uninstall verification failed' }
Write-Host 'PASS installed, launched, checked health and removed the Windows preview'
