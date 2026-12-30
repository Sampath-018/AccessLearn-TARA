# Run in your own Windows PowerShell with Docker Desktop running.
# Only downloads official release archives, verifies SHA256, and uses a temporary
# loopback-only repository in Docker. Never modifies DNS, firewall, WSL or Docker settings.
param([switch]$UseVerifiedCache)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$docker = Get-Command docker.exe -ErrorAction SilentlyContinue
if (-not $docker) {
  foreach ($candidate in @((Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'), (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'))) {
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $docker = Get-Command $candidate; break }
  }
}
if (-not $docker) { throw 'Docker Desktop executable not found. Start Docker Desktop and open a new PowerShell.' }
$dockerPath = $docker.Source
function Docker-Run {
  param([string[]]$Arguments)
  $result = & $dockerPath @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Docker command failed: $($Arguments[0]) (exit $LASTEXITCODE)." }
  return $result
}
function Get-Container {
  param([string]$Name)
  $json = (Docker-Run @('container','inspect',$Name)) -join [Environment]::NewLine
  return @($json | ConvertFrom-Json)[0]
}
function Wait-Piston {
  for ($attempt=0; $attempt -lt 40; $attempt++) {
    try {
      $null = Invoke-RestMethod -Uri 'http://127.0.0.1:2000/api/v2/runtimes' -TimeoutSec 3
      return
    } catch { Start-Sleep -Seconds 2 }
  }
  throw 'Piston API did not become ready. Inspect Docker logs.'
}
function Download-Official {
  param([string]$Url,[string]$Destination,[int]$Timeout)
  & curl.exe --fail --location --proto '=https' --proto-redir '=https' --show-error --progress-bar --retry 2 --retry-delay 2 --retry-connrefused --connect-timeout 15 --max-time $Timeout --output $Destination $Url
  if ($LASTEXITCODE -ne 0) { throw "Official download failed (curl exit $LASTEXITCODE). Docker was not changed during downloads. Retry later; verified cached files are reusable." }
}
$engine = (Docker-Run @('info','--format','{{.OSType}} {{.CgroupVersion}}')) -join ''
if ($engine -ne 'linux 2') { throw 'Docker must be running Linux containers with cgroup v2. This script will not change engine settings.' }
$original = 'accesslearn-piston'
$originalInfo = Get-Container $original
$mounts = @($originalInfo.Mounts | Where-Object { $_.Type -ne 'tmpfs' })
$bindings = @($originalInfo.HostConfig.PortBindings.'2000/tcp')
if ($originalInfo.Config.Labels.'org.accesslearn.compiler' -ne 'piston' -or
    -not $originalInfo.HostConfig.Privileged -or
    @($originalInfo.HostConfig.PortBindings.PSObject.Properties).Count -ne 1 -or
    $bindings.Count -ne 1 -or $bindings[0].HostIp -ne '127.0.0.1' -or $bindings[0].HostPort -ne '2000' -or
    $mounts.Count -ne 1 -or $mounts[0].Type -ne 'volume' -or
    $mounts[0].Name -ne 'accesslearn-piston-packages' -or $mounts[0].Destination -ne '/piston/packages' -or
    -not $mounts[0].RW -or
    $originalInfo.HostConfig.NetworkMode -eq 'host' -or
    $originalInfo.Config.Env -notcontains 'PISTON_DISABLE_NETWORKING=true') {
  throw 'The existing Piston container has an unexpected configuration. No changes made.'
}
$image = $originalInfo.Image
if ($image -notmatch '^sha256:[a-f0-9]{64}$') { throw 'Cannot identify the current Piston image.' }
$imageInfo = @(((Docker-Run @('image','inspect',$image)) -join [Environment]::NewLine) | ConvertFrom-Json)[0]
if (-not @($imageInfo.RepoDigests | Where-Object { $_ -match '^ghcr\.io/engineer-man/piston@sha256:[a-f0-9]{64}$' }).Count) {
  throw 'The existing image is not identified as the official ghcr.io/engineer-man/piston image. No changes made.'
}
$offlineName = 'accesslearn-piston-offline'
$repoName = 'accesslearn-piston-offline-repo'
$names = @(Docker-Run @('container','ls','-a','--format','{{.Names}}'))
if ($names -contains $offlineName -or $names -contains $repoName) {
  throw 'There is already an offline setup container. Inspect it before retrying; no containers were changed.'
}
$node = Get-Command node.exe -ErrorAction Stop
$null = Get-Command curl.exe -ErrorAction Stop
if ($UseVerifiedCache) { Write-Host 'Using existing official index and cached GCC, Java and Python archives; no external download.' }
else { Write-Host 'This installs official GCC, Java, and Python packages (approximately 1.15 GB download).' }
Write-Host 'Packages will be verified against their official SHA256 entries before Docker is changed.'
Write-Host 'The original compiler container is stopped briefly during installation, then restarted. Its package volume is retained.'
Write-Host 'Only a temporary repository container reads the verified archive folder. No public repository port or network settings are changed.'
if ((Read-Host 'Proceed with verified local-only installation? Type YES') -cne 'YES') { exit 0 }

# Dedicated Git-ignored cache. Do not follow a pre-existing junction or symlink.
$testData = Join-Path $project 'test-data'
$cache = Join-Path $testData 'piston-offline-cache'
foreach ($folder in @($testData,$cache)) {
  if (-not (Test-Path -LiteralPath $folder)) { $null = New-Item -ItemType Directory -Path $folder }
  $item = Get-Item -LiteralPath $folder -Force
  if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unsafe cache directory: $folder" }
}
$cache = (Resolve-Path -LiteralPath $cache).Path
if (-not $cache.StartsWith($project.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Cache is outside the project.' }
$rootUrl = 'https://github.com/engineer-man/piston/releases/download/pkgs/'
$index = Join-Path $cache 'official-index.txt'
$indexPart = Join-Path $cache 'official-index.txt.part'
if ($UseVerifiedCache) {
  if (-not (Test-Path -LiteralPath $index -PathType Leaf)) { throw 'Cached official index is missing. Re-run without -UseVerifiedCache to download it.' }
  $sourceIndex = $index
  Write-Host 'Reading the previously downloaded official index.'
} else {
  Write-Host 'Downloading official Piston package index from Windows...'
  Download-Official ($rootUrl + 'index') $indexPart 120
  $sourceIndex = $indexPart
}
# Pin known official releases; select hashes from the downloaded original index, never a mirror.
$wanted = @(
  @{language='gcc';version='10.2.0'},
  @{language='java';version='15.0.2'},
  @{language='python';version='3.12.0'}
)
$entries = @()
foreach ($pkg in $wanted) {
  $filename = "$($pkg.language)-$($pkg.version).pkg.tar.gz"
  $rows = @([IO.File]::ReadAllLines($sourceIndex) | ForEach-Object { ,($_ -split ',',4) } | Where-Object { $_.Count -eq 4 -and $_[0] -ceq $pkg.language -and $_[1] -ceq $pkg.version })
  if ($rows.Count -ne 1) { throw "Official index does not contain exactly one row for $filename." }
  $row = $rows[0]
  if ($row[2] -cnotmatch '^[a-f0-9]{64}$' -or $row[3] -cne ($rootUrl + $filename)) {
    throw "Unrecognized checksum or source URL for $filename. Nothing installed."
  }
  $entries += [PSCustomObject]@{Language=$pkg.language;Version=$pkg.version;File=$filename;Hash=$row[2];Url=$row[3]}
}
if (-not $UseVerifiedCache) { Move-Item -LiteralPath $indexPart -Destination $index -Force }
foreach ($entry in $entries) {
  $destination = Join-Path $cache $entry.File
  $part = $destination + '.part'
  if ((Test-Path -LiteralPath $destination -PathType Leaf) -and (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant() -ceq $entry.Hash) {
    Write-Host "Verified cached package: $($entry.File)"
    continue
  }
  if ($UseVerifiedCache) { throw "Cached archive missing or SHA256 mismatch: $($entry.File). No external download or Docker changes made." }
  Write-Host "Downloading $($entry.File)..."
  Download-Official $entry.Url $part 3600
  $actual = (Get-FileHash -LiteralPath $part -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actual -cne $entry.Hash) { throw "SHA256 mismatch for $($entry.File). The archive will NOT be installed." }
  Move-Item -LiteralPath $part -Destination $destination -Force
  Write-Host "SHA256 OK: $($entry.File) $actual"
}
# Check every archive again just before beginning container installation.
foreach ($entry in $entries) {
  if ((Get-FileHash -LiteralPath (Join-Path $cache $entry.File) -Algorithm SHA256).Hash.ToLowerInvariant() -cne $entry.Hash) {
    throw "Verified archive changed: $($entry.File). Nothing installed."
  }
}
# Piston expects LF-separated CSV, without a UTF-8 BOM.
$localIndex = ($entries | ForEach-Object { "$($_.Language),$($_.Version),$($_.Hash),http://127.0.0.1:2001/$($_.File)" }) -join ([char]10)
[IO.File]::WriteAllText((Join-Path $cache 'index'),$localIndex + [char]10,([Text.UTF8Encoding]::new($false)))
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'piston-offline-repository.cjs') -Destination (Join-Path $cache 'serve.cjs') -Force

$offlineId = $null
$repoId = $null
$originalStopped = $false
$installFinished = $false
try {
  # A single API owns the installed-runtimes volume at any time.
  $current = Get-Container $original
  if ($current.Id -ne $originalInfo.Id -or $current.Image -ne $image) { throw 'The original container changed during download. No containers were changed.' }
  if ($current.State.Running) { $null = Docker-Run @('container','stop','--time','20',$originalInfo.Id) }
  $originalStopped = $true
  Write-Host 'Starting temporary Piston installer on the existing private port...'
  $offlineId = (Docker-Run @(
    'run','-d','--pull=never','--name',$offlineName,'--label','org.accesslearn.offline=piston',
    '--restart','no','--privileged','-p','127.0.0.1:2000:2000',
    '--mount','type=volume,source=accesslearn-piston-packages,target=/piston/packages','--tmpfs','/tmp:exec',
    '-e','PISTON_DISABLE_NETWORKING=true','-e','PISTON_REPO_URL=http://127.0.0.1:2001/index',
    '-e','PISTON_MAX_PROCESS_COUNT=64','-e','PISTON_MAX_OPEN_FILES=64','-e','PISTON_MAX_FILE_SIZE=1048576',
    '-e','PISTON_OUTPUT_MAX_SIZE=32768','-e','PISTON_MAX_CONCURRENT_JOBS=2','-e','PISTON_COMPILE_TIMEOUT=10000',
    '-e','PISTON_RUN_TIMEOUT=5000','-e','PISTON_COMPILE_CPU_TIME=8000','-e','PISTON_RUN_CPU_TIME=2000',
    '-e','PISTON_COMPILE_MEMORY_LIMIT=536870912','-e','PISTON_RUN_MEMORY_LIMIT=536870912',$image
  ) | Select-Object -Last 1).Trim()
  if ($offlineId -notmatch '^[a-f0-9]{64}$') { throw 'Unexpected temporary container ID.' }
  Wait-Piston
  Write-Host ('Temporary Piston Node version: ' + ((Docker-Run @('exec',$offlineId,'node','--version')) -join ''))
  # Reuse already-downloaded official image, override Piston entrypoint with a
  # non-privileged static HTTP server. It shares ONLY the installer network
  # namespace: 127.0.0.1:2001 is not published to Windows or the internet.
  $repoId = (Docker-Run @(
    'run','-d','--pull=never','--name',$repoName,'--label','org.accesslearn.offline=repository',
    '--network',"container:$offlineId",'--user','1000:1000',
    '--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true',
    '--mount',"type=bind,source=$cache,target=/repo,readonly",
    '--entrypoint','node',$image,'/repo/serve.cjs'
  ) | Select-Object -Last 1).Trim()
  if ($repoId -notmatch '^[a-f0-9]{64}$') { throw 'Unexpected repository container ID.' }
  $check = "const h=require('http');const r=h.get('http://127.0.0.1:2001/index',x=>{let n=0;x.on('data',c=>n+=c.length);x.on('end',()=>{console.log('Repository HTTP '+x.statusCode+', '+n+' bytes');if(x.statusCode!==200||n<100)process.exitCode=1})});r.setTimeout(3000,()=>r.destroy(new Error('timeout')));r.on('error',e=>{console.log('Repository probe: '+e.message);process.exitCode=1})"
  $repoReady = $false
  for ($attempt=0;$attempt -lt 20;$attempt++) {
    & $dockerPath exec $offlineId node -e $check
    if ($LASTEXITCODE -eq 0) { $repoReady=$true;break }
    $repoState = Get-Container $repoId
    if (-not $repoState.State.Running) { break }
    Start-Sleep -Seconds 1
  }
  if (-not $repoReady) {
    Write-Warning 'Repository did not respond. Showing diagnostic logs before cleanup.'
    $repoState = Get-Container $repoId
    Write-Host ('Repository container state: ' + $repoState.State.Status + ', exit ' + $repoState.State.ExitCode + ', error: ' + $repoState.State.Error)
    & $dockerPath logs --tail 40 $repoId
    throw 'The private repository did not become ready. No package API request sent.'
  }
  $api = 'http://127.0.0.1:2000/api/v2'
  $packages = Invoke-RestMethod -Uri "$api/packages" -TimeoutSec 30
  foreach ($entry in $entries) {
    $choice = @($packages | Where-Object { $_.language -ceq $entry.Language -and $_.language_version -ceq $entry.Version })
    if ($choice.Count -ne 1) { throw "Private package index missing $($entry.Language) $($entry.Version)." }
    if ($choice[0].installed) { Write-Host "$($entry.Language) $($entry.Version) already installed."; continue }
    Write-Host "Installing verified $($entry.Language) $($entry.Version) locally; extraction may take several minutes..."
    $body = @{language=$entry.Language;version=$entry.Version} | ConvertTo-Json -Compress
    $null = Invoke-RestMethod -Uri "$api/packages" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 1800
    $afterInstall = Invoke-RestMethod -Uri "$api/packages" -TimeoutSec 30
    $installed = @($afterInstall | Where-Object { $_.language -ceq $entry.Language -and $_.language_version -ceq $entry.Version -and $_.installed })
    if ($installed.Count -ne 1) { throw "Piston did not confirm installation: $($entry.Language)." }
    Write-Host "Installed: $($entry.Language) $($entry.Version)"
  }
  $installFinished = $true
} finally {
  # Remove only the two temporary containers created by this script; never
  # remove the original container, compiler volume or downloaded cache.
  $cleanupOK = $true
  if ($repoId -match '^[a-f0-9]{64}$') {
    try { $null = Docker-Run @('container','rm','-f',$repoId) } catch { $cleanupOK=$false;Write-Warning $_ }
  }
  if ($offlineId -match '^[a-f0-9]{64}$') {
    try { $null = Docker-Run @('container','rm','-f',$offlineId) } catch { $cleanupOK=$false;Write-Warning $_ }
  }
  if ($originalStopped -and $cleanupOK) {
    Write-Host 'Restarting original Piston container with installed runtimes...'
    $null = Docker-Run @('container','start',$originalInfo.Id)
  }
  if (-not $cleanupOK) { throw 'Temporary container cleanup failed. Inspect only the two offline setup containers before restarting the original. The package volume has not been removed.' }
}
if (-not $installFinished) { throw 'Runtime installation incomplete. Compiler configuration was not enabled.' }
Wait-Piston
Write-Host 'Checking runtimes in the original Piston container...'
$runtimes = Invoke-RestMethod -Uri 'http://127.0.0.1:2000/api/v2/runtimes' -TimeoutSec 15
foreach ($language in @('c','c++','java','python')) {
  if ($runtimes.language -cnotcontains $language) { throw "Original container did not load runtime $language. No .env changes." }
}
$runtimes | Where-Object { $_.language -cin @('c','c++','java','python') } | Format-Table language,version -AutoSize
$env:STUDIO_EXECUTOR = 'piston'
$env:PISTON_URL = 'http://127.0.0.1:2000'
Push-Location -LiteralPath $project
try {
  Write-Host 'Running actual compiler tests through AccessLearn...'
  & $node.Source scripts/studio-live-check.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Live execution checks failed. Existing .env was not changed.' }
  $file = Join-Path $project '.env'
  $updated = if (Test-Path -LiteralPath $file) { [IO.File]::ReadAllText($file) } else { '' }
  foreach ($setting in @(@('STUDIO_EXECUTOR','piston'),@('PISTON_URL','http://127.0.0.1:2000'))) {
    $key=$setting[0];$value=$setting[1]
    $pattern = '(?m)^[ \t]*'+[regex]::Escape($key)+'[ \t]*=[^\r\n]*'
    if ([regex]::IsMatch($updated,$pattern)) { $updated=[regex]::Replace($updated,$pattern,"$key=$value") }
    else {
      if ($updated.Length -gt 0 -and -not $updated.EndsWith([char]10)) { $updated += [Environment]::NewLine }
      $updated += "$key=$value"+[Environment]::NewLine
    }
  }
  [IO.File]::WriteAllText($file,$updated,([Text.UTF8Encoding]::new($false)))
  Write-Host 'All live tests passed. Piston is enabled in AccessLearn-TARA. Restart the website.'
  Write-Host "Verified downloads remain cached at $cache for future reinstallations."
} finally { Pop-Location }
