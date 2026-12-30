# Explicitly run by the AccessLearn administrator on a development computer.
# This creates ONLY a loopback compiler container and its separate package volume.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$docker = Get-Command docker.exe -ErrorAction SilentlyContinue
if (-not $docker) {
  # Docker Desktop also offers a per-user WSL2 installation which may not be on PATH yet.
  foreach ($candidate in @((Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'), (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'))) {
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $docker = Get-Command $candidate; break }
  }
}
if (-not $docker) {
  Write-Host 'Docker Desktop is not installed or is not on PATH.'
  Write-Host 'Install the official Windows version: https://docs.docker.com/desktop/setup/install/windows-install/'
  Write-Host 'Use Linux containers / WSL2, start Docker Desktop, then run this script again.'
  exit 1
}
$engine = & $docker.Source info --format '{{.OSType}} {{.CgroupVersion}}' 2>$null
if ($LASTEXITCODE -ne 0 -or "$engine" -notmatch '^linux 2$') {
  Write-Host 'Start Docker Desktop using Linux containers with cgroup v2. If access is denied, run this script in your own Windows PowerShell, outside the restricted editor session. No compiler was configured.'
  exit 1
}
Write-Host 'Piston is free to self-host. Runtime downloads require an internet connection.'
Write-Host 'The official Piston container needs privileged access to the Linux Docker VM.'
Write-Host 'Use only a dedicated development VM or Docker Desktop Linux VM; do not expose it publicly or mount personal files.'
Write-Host 'For classroom production, run an independently maintained isolated compiler VM.'
if ((Read-Host 'Start the private local Piston sandbox? Type YES') -cne 'YES') { exit 0 }
$name = 'accesslearn-piston'
$existing = & $docker.Source container ls -a --filter "name=^/$name$" --format '{{.Names}}'
if ($LASTEXITCODE -ne 0) { throw 'Unable to inspect Docker.' }
if ($existing -eq $name) {
  $container = (& $docker.Source inspect $name | ConvertFrom-Json)[0]
  if ($container.Config.Labels.'org.accesslearn.compiler' -ne 'piston' -or
      $container.HostConfig.PortBindings.'2000/tcp'[0].HostIp -ne '127.0.0.1' -or
      @($container.Mounts | Where-Object {$_.Type -ne 'tmpfs'}).Count -ne 1 -or $container.Mounts[0].Type -ne 'volume' -or
      $container.Mounts[0].Name -ne 'accesslearn-piston-packages' -or
      $container.Mounts[0].Destination -ne '/piston/packages') {
    throw 'A matching container already exists with unexpected configuration. Inspect it manually; it was not modified.'
  }
  if (-not $container.State.Running) {
    & $docker.Source start $name
    if ($LASTEXITCODE -ne 0) { throw 'Unable to start compiler container.' }
  }
} else {
  & $docker.Source pull ghcr.io/engineer-man/piston:latest
  if ($LASTEXITCODE -ne 0) { throw 'Cannot download official Piston image.' }
  $image = & $docker.Source image inspect ghcr.io/engineer-man/piston:latest --format '{{.Id}}'
  if ($LASTEXITCODE -ne 0 -or "$image" -notmatch '^sha256:[a-f0-9]{64}$') { throw 'Cannot verify downloaded image ID.' }
  & $docker.Source run -d --name $name --label org.accesslearn.compiler=piston --restart unless-stopped --privileged -p 127.0.0.1:2000:2000 --mount 'type=volume,source=accesslearn-piston-packages,target=/piston/packages' --tmpfs '/tmp:exec' -e PISTON_DISABLE_NETWORKING=true -e PISTON_MAX_PROCESS_COUNT=64 -e PISTON_MAX_OPEN_FILES=64 -e PISTON_MAX_FILE_SIZE=1048576 -e PISTON_OUTPUT_MAX_SIZE=32768 -e PISTON_MAX_CONCURRENT_JOBS=2 -e PISTON_COMPILE_TIMEOUT=10000 -e PISTON_RUN_TIMEOUT=5000 -e PISTON_COMPILE_CPU_TIME=8000 -e PISTON_RUN_CPU_TIME=2000 -e PISTON_COMPILE_MEMORY_LIMIT=536870912 -e PISTON_RUN_MEMORY_LIMIT=536870912 $image
  if ($LASTEXITCODE -ne 0) { throw 'Unable to create private compiler container.' }
}
$url = 'http://127.0.0.1:2000/api/v2'
$ready = $false
for($i=0;$i -lt 30;$i++) {
  try { $null = Invoke-RestMethod -Uri "$url/runtimes" -TimeoutSec 3; $ready = $true; break }
  catch { Start-Sleep -Seconds 2 }
}
if (-not $ready) { throw 'Piston did not become ready. Inspect docker logs accesslearn-piston.' }
$packages = Invoke-RestMethod -Uri "$url/packages" -TimeoutSec 60
foreach($name in @('gcc','java','python')) {
  $choice = $packages | Where-Object { $_.language -eq $name -and $_.language_version -match '^\d+\.\d+\.\d+$' } | Sort-Object { [version]$_.language_version } -Descending | Select-Object -First 1
  if (-not $choice) { throw "Official runtime package not found: $name. Check the local package index." }
  if ($choice.installed) { Write-Host "$name $($choice.language_version) already installed."; continue }
  Write-Host "Installing $name $($choice.language_version) in the sandbox (may take several minutes)..."
  $body = @{language=$name;version=$choice.language_version} | ConvertTo-Json -Compress
  $null = Invoke-RestMethod -Uri "$url/packages" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 900
}
$env:STUDIO_EXECUTOR = 'piston'
$env:PISTON_URL = 'http://127.0.0.1:2000'
Push-Location -LiteralPath $project
try {
  Write-Host 'Testing actual programs in the private sandbox before enabling the compiler.'
  & node.exe scripts/studio-live-check.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Live execution checks failed. Existing .env was not changed.' }
  # Change only the two compiler settings, never overwrite Gemini/database credentials.
  $file = Join-Path $project '.env'
  $original = if(Test-Path -LiteralPath $file){[IO.File]::ReadAllText($file)}else{''}
  $updated = $original
  foreach($setting in @(@('STUDIO_EXECUTOR','piston'),@('PISTON_URL','http://127.0.0.1:2000'))) {
    $key = $setting[0]; $value = $setting[1]
    $pattern = '(?m)^[ \t]*'+[regex]::Escape($key)+'[ \t]*=[^\r\n]*'
    if([regex]::IsMatch($updated,$pattern)){
      $updated=[regex]::Replace($updated,$pattern,"$key=$value")
    }else{
      if($updated.Length -gt 0 -and -not $updated.EndsWith([char]10)){$updated += [Environment]::NewLine}
      $updated += "$key=$value"+[Environment]::NewLine
    }
  }
  [IO.File]::WriteAllText($file,$updated,([System.Text.UTF8Encoding]::new($false)))
  Write-Host 'All live tests passed. Free local compiler settings added; existing credentials preserved.'
  Write-Host 'Restart AccessLearn to load the compiler configuration.'
} finally { Pop-Location }

