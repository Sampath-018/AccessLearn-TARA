# Tune only Java's bounded source-launcher CPU/wall budget. Keep the official
# Piston image, local API, existing runtime volume and original container.
param()
$ErrorActionPreference = 'Stop'
$project=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$docker=Get-Command docker.exe -ErrorAction SilentlyContinue
if(-not $docker){
 foreach($candidate in @((Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'),(Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'))){
  if(Test-Path -LiteralPath $candidate -PathType Leaf){$docker=Get-Command $candidate;break}
 }
}
if(-not $docker){throw 'Start Docker Desktop in your own Windows session.'}
$dockerPath=$docker.Source
function Docker-Run {
 param([string[]]$Arguments)
 $result=& $dockerPath @Arguments
 if($LASTEXITCODE -ne 0){throw "Docker command failed: $($Arguments[0]) (exit $LASTEXITCODE)."}
 $result
}
function Inspect-Container([string]$Name) {
 @(((Docker-Run @('container','inspect',$Name)) -join [Environment]::NewLine) | ConvertFrom-Json)[0]
}
function Wait-Piston {
 for($i=0;$i -lt 40;$i++){
  try{$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:2000/api/v2/runtimes' -TimeoutSec 3;if($r.StatusCode -eq 200){return}}catch{}
  Start-Sleep -Seconds 2
 }
 throw 'Local Piston did not start.'
}
function Test-Live {
 $env:STUDIO_EXECUTOR='piston'
 $env:PISTON_URL='http://127.0.0.1:2000'
 $env:PISTON_JAVA_EXTENDED_LIMITS='1'
 Push-Location -LiteralPath $project
 try{ & node.exe scripts/studio-live-check.mjs; if($LASTEXITCODE -ne 0){throw 'Live checks failed; the original container will be preserved.'} } finally{Pop-Location}
}
function Enable-Studio {
 $file=Join-Path $project '.env'
 $updated=if(Test-Path -LiteralPath $file){[IO.File]::ReadAllText($file)}else{''}
 foreach($setting in @(@('STUDIO_EXECUTOR','piston'),@('PISTON_URL','http://127.0.0.1:2000'),@('PISTON_JAVA_EXTENDED_LIMITS','1'))){
  $key=$setting[0];$value=$setting[1]
  $pattern='(?m)^[ \t]*'+[regex]::Escape($key)+'[ \t]*=[^\r\n]*'
  if([regex]::IsMatch($updated,$pattern)){$updated=[regex]::Replace($updated,$pattern,"$key=$value")}
  else{if($updated.Length -gt 0 -and -not $updated.EndsWith([char]10)){$updated+=[Environment]::NewLine};$updated+="$key=$value"+[Environment]::NewLine}
 }
 [IO.File]::WriteAllText($file,$updated,([Text.UTF8Encoding]::new($false)))
}
if(((Docker-Run @('info','--format','{{.OSType}} {{.CgroupVersion}}')) -join '') -ne 'linux 2'){throw 'Expected Linux Docker with cgroup v2.'}
$original='accesslearn-piston'
$backup='accesslearn-piston-before-java-tuning'
$temporary='accesslearn-piston-java-tuning'
$info=Inspect-Container $original
$mounts=@($info.Mounts | Where-Object {$_.Type -ne 'tmpfs'})
$bindings=@($info.HostConfig.PortBindings.'2000/tcp')
if($info.Config.Labels.'org.accesslearn.compiler' -ne 'piston' -or -not $info.HostConfig.Privileged -or
 @($info.HostConfig.PortBindings.PSObject.Properties).Count -ne 1 -or $bindings.Count -ne 1 -or
 $bindings[0].HostIp -ne '127.0.0.1' -or $bindings[0].HostPort -ne '2000' -or
 $mounts.Count -ne 1 -or $mounts[0].Type -ne 'volume' -or $mounts[0].Name -ne 'accesslearn-piston-packages' -or $mounts[0].Destination -ne '/piston/packages' -or -not $mounts[0].RW -or
 $info.HostConfig.NetworkMode -eq 'host' -or $info.Config.Env -notcontains 'PISTON_DISABLE_NETWORKING=true'){
 throw 'Unexpected original Piston configuration; nothing changed.'
}
$image=$info.Image
if($image -notmatch '^sha256:[a-f0-9]{64}$'){throw 'Cannot identify installed Piston image.'}
$imageInfo=@(((Docker-Run @('image','inspect',$image)) -join [Environment]::NewLine)|ConvertFrom-Json)[0]
if(-not @($imageInfo.RepoDigests | Where-Object {$_ -match '^ghcr\.io/engineer-man/piston@sha256:[a-f0-9]{64}$'}).Count){throw 'Not the official Piston image. Nothing changed.'}
$override='PISTON_LIMIT_OVERRIDES={"java":{"run_timeout":12000,"run_cpu_time":5000}}'
$existing=@($info.Config.Env | Where-Object {$_ -like 'PISTON_LIMIT_OVERRIDES=*'})
if($existing -contains $override){
 Write-Host 'Java limits already configured; testing live execution.'
 if(-not $info.State.Running){$null=Docker-Run @('container','start',$info.Id)}
 Wait-Piston;Test-Live;Enable-Studio;Write-Host 'All live tests passed. Code Studio enabled.';exit 0
}
if($existing.Count -gt 0){throw 'Existing custom limit overrides detected; no changes made. Review the existing configuration manually.'}
$names=@(Docker-Run @('container','ls','-a','--format','{{.Names}}'))
if($names -contains $backup -or $names -contains $temporary){throw 'A Java tuning or backup container already exists. No changes made.'}
Write-Host 'Java source-file compilation can exceed the old 2 second CPU limit.'
Write-Host 'Only Java will be allowed up to 5 seconds CPU and 12 seconds wall time. Other languages, sandbox isolation, network disabled, and memory limits remain unchanged.'
Write-Host 'The original container will be kept stopped for rollback. Installed packages are reused; no compiler downloads.'
if((Read-Host 'Apply Java-only limits and live-test? Type YES') -cne 'YES'){exit 1}
$envFile=[IO.Path]::GetTempFileName()
$newId=$null;$stopped=$false;$renamed=$false;$success=$false
try{
 $settings=@($info.Config.Env | Where-Object {$_ -match '^PISTON_[A-Z0-9_]+='})
 if(@($settings | Where-Object {$_ -match '[\r\n]'}).Count){throw 'Unexpected multiline compiler setting.'}
 [IO.File]::WriteAllLines($envFile,[string[]]($settings+@($override)),([Text.UTF8Encoding]::new($false)))
 if($info.State.Running){$null=Docker-Run @('container','stop','--time','20',$info.Id)}
 $stopped=$true
 $newId=(Docker-Run @('run','-d','--pull=never','--name',$temporary,'--label','org.accesslearn.compiler=piston','--restart','unless-stopped','--privileged','-p','127.0.0.1:2000:2000','--mount','type=volume,source=accesslearn-piston-packages,target=/piston/packages','--tmpfs','/tmp:exec','--env-file',$envFile,$image) | Select-Object -Last 1).Trim()
 if($newId -notmatch '^[a-f0-9]{64}$'){throw 'Unexpected temporary container ID.'}
 Wait-Piston
 Test-Live
 $null=Docker-Run @('container','rename',$info.Id,$backup)
 $renamed=$true
 $null=Docker-Run @('container','rename',$newId,$original)
 Enable-Studio
 $success=$true
 Write-Host 'All actual live tests passed. Java limits configured and Code Studio enabled.'
 Write-Host "Original stopped backup retained as $backup."
} finally {
 if(-not $success){
  $clean=$true
  if($newId -match '^[a-f0-9]{64}$'){try{$null=Docker-Run @('container','rm','-f',$newId)}catch{$clean=$false;Write-Warning $_}}
  if($renamed -and $clean){try{$null=Docker-Run @('container','rename',$info.Id,$original)}catch{$clean=$false;Write-Warning $_}}
  if($stopped -and $clean){$null=Docker-Run @('container','start',$info.Id)}
  if(-not $clean){Write-Warning 'Inspect the temporary and original containers before restarting; the installed volume was not deleted.'}
 }
 Remove-Item -LiteralPath $envFile -ErrorAction SilentlyContinue
}
