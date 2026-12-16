param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-p]{32}$')]
  [string]$ExtensionId,
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$HostName = 'com.leotabs.explorer'
$installDir = Join-Path $env:LOCALAPPDATA 'LeoTabs\NativeHost'
$exePath = Join-Path $installDir 'LeoTabsExplorerHost.exe'
$manifestPath = Join-Path $installDir "$HostName.json"
$registryRoots = @(
  'HKCU:\Software\Google\Chrome\NativeMessagingHosts',
  'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts',
  'HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts',
  'HKCU:\Software\Chromium\NativeMessagingHosts'
)
$protocolKey = 'HKCU:\Software\Classes\leotabs'
$contextRoots = @(
  'HKCU:\Software\Classes\Directory\shell\LeoTabs',
  'HKCU:\Software\Classes\Directory\Background\shell\LeoTabs',
  'HKCU:\Software\Classes\Drive\shell\LeoTabs'
)

if ($Uninstall) {
  foreach ($rootKey in $registryRoots) {
    $hostKey = Join-Path $rootKey $HostName
    if (Test-Path $hostKey) { Remove-Item -Path $hostKey -Recurse -Force }
  }
  if (Test-Path $protocolKey) { Remove-Item -Path $protocolKey -Recurse -Force }
  foreach ($contextKey in $contextRoots) {
    if (Test-Path $contextKey) { Remove-Item -Path $contextKey -Recurse -Force }
  }
  try {
    [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree('Software\Classes\*\shell\LeoTabs', $false)
  } catch { }
  if (Test-Path $installDir) { Remove-Item -Path $installDir -Recurse -Force }
  Write-Host 'LeoTabs Explorer helper removed.'
  exit 0
}

$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'native\LeoTabsExplorerHost.cs'
if (-not (Test-Path $source)) { throw "Missing native host source: $source" }

New-Item -ItemType Directory -Path $installDir -Force | Out-Null

$iconPath = Join-Path $installDir 'leotabs.ico'
$pngPath = Join-Path $root 'extension\icons\128.png'
if (Test-Path $pngPath) {
  try {
    $png = [System.IO.File]::ReadAllBytes($pngPath)
    $stream = New-Object System.IO.MemoryStream
    $writer = New-Object System.IO.BinaryWriter($stream)
    $writer.Write([UInt16]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]1)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$png.Length)
    $writer.Write([UInt32]22)
    $writer.Write($png)
    $writer.Flush()
    [System.IO.File]::WriteAllBytes($iconPath, $stream.ToArray())
    $writer.Dispose()
    $stream.Dispose()
  } catch {
    $iconPath = $exePath
  }
} else {
  $iconPath = $exePath
}

$cscCandidates = @(
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
)
$csc = $cscCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $csc) { throw 'The .NET Framework C# compiler (csc.exe) was not found.' }

$cscArgs = @(
  '/nologo',
  '/codepage:65001',
  '/target:exe',
  '/optimize+',
  "/out:$exePath",
  '/r:System.dll',
  '/r:System.Core.dll',
  '/r:System.Web.Extensions.dll',
  '/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll'
)
if ($iconPath -ne $exePath) { $cscArgs += "/win32icon:$iconPath" }
& $csc @cscArgs $source
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $exePath)) {
  throw 'Compiling the LeoTabs Explorer helper failed.'
}

$manifest = [ordered]@{
  name = $HostName
  description = 'LeoTabs local path helper'
  path = $exePath
  type = 'stdio'
  allowed_origins = @("chrome-extension://$ExtensionId/")
}
[System.IO.File]::WriteAllText(
  $manifestPath,
  ($manifest | ConvertTo-Json -Depth 5),
  (New-Object System.Text.UTF8Encoding($false))
)

foreach ($rootKey in $registryRoots) {
  $hostKey = Join-Path $rootKey $HostName
  New-Item -Path $hostKey -Force | Out-Null
  Set-Item -Path $hostKey -Value $manifestPath
}

New-Item -Path $protocolKey -Force | Out-Null
Set-Item -Path $protocolKey -Value 'URL:LeoTabs deep link'
New-ItemProperty -Path $protocolKey -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
$commandKey = Join-Path $protocolKey 'shell\open\command'
New-Item -Path $commandKey -Force | Out-Null
Set-Item -Path $commandKey -Value "`"$exePath`" --protocol `"%1`" `"$ExtensionId`""

$contextItems = @(
  @{ Key = 'Directory'; Token = '%1' },
  @{ Key = 'Directory\Background'; Token = '%V' },
  @{ Key = 'Drive'; Token = '%1' }
)
foreach ($item in $contextItems) {
  $contextKey = Join-Path 'HKCU:\Software\Classes' (Join-Path $item.Key 'shell\LeoTabs')
  New-Item -Path $contextKey -Force | Out-Null
  Set-Item -Path $contextKey -Value 'Add to LeoTabs'
  New-ItemProperty -Path $contextKey -Name 'Icon' -Value $iconPath -PropertyType String -Force | Out-Null
  $contextCommand = Join-Path $contextKey 'command'
  New-Item -Path $contextCommand -Force | Out-Null
  Set-Item -Path $contextCommand -Value "`"$exePath`" --add-path `"$($item.Token)`" `"$ExtensionId`""
}

try {
  $fileMenu = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\*\shell\LeoTabs')
  $fileMenu.SetValue('', 'Add to LeoTabs')
  $fileMenu.SetValue('Icon', $iconPath)
  $fileCommand = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\*\shell\LeoTabs\command')
  $fileCommand.SetValue('', "`"$exePath`" --add-path `"%1`" `"$ExtensionId`"")
} catch {
  Write-Warning "Could not register the file context menu: $($_.Exception.Message)"
}

Write-Host 'LeoTabs Explorer helper installed.'
Write-Host "  Host:     $exePath"
Write-Host "  Manifest: $manifestPath"
Write-Host 'Reload the LeoTabs extension, then choose a folder or file.'
Write-Host "To remove it later: powershell -ExecutionPolicy Bypass -File `"$PSCommandPath`" -ExtensionId $ExtensionId -Uninstall"
