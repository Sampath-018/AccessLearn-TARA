# Configure TARA locally, without transmitting or displaying the API key.
# Run only from this project's scripts folder; .env is excluded from Git.
$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if(-not (Test-Path -LiteralPath (Join-Path $project 'server/aira.mjs'))){throw 'AccessLearn-TARA project not found.'}
$envFile=Join-Path $project '.env'
$current=if(Test-Path -LiteralPath $envFile){[IO.File]::ReadAllText($envFile)}else{''}
if($current -match '(?m)^\s*GEMINI_API_KEY\s*=\s*\S'){
 if((Read-Host 'A key is already configured. Type REPLACE to replace it, or press Enter to keep it') -cne 'REPLACE'){Write-Host 'Existing settings unchanged.';return}
}
Write-Host 'Create or copy your own Gemini API key from https://aistudio.google.com/apikey.'
$secret=Read-Host 'Enter the Gemini API key here (input hidden)' -AsSecureString
$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try{
 $key=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
 if($key -notmatch '^[A-Za-z0-9_-]{15,}$'){throw 'Invalid key format. No settings changed.'}
 foreach($setting in @(@('TARA_PROVIDER','gemini'),@('GEMINI_API_KEY',$key))){
  $name=$setting[0];$value=$setting[1]
  $pattern='(?m)^[ \t]*(?:export[ \t]+)?'+[regex]::Escape($name)+'[ \t]*=[^\r\n]*'
  if([regex]::IsMatch($current,$pattern)){
   $current=[regex]::Replace($current,$pattern,("$name=$value"))
  }else{
   if($current.Length -and -not $current.EndsWith([char]10)){$current+=[Environment]::NewLine}
   $current+="$name=$value"+[Environment]::NewLine
  }
 }
 [IO.File]::WriteAllText($envFile,$current,[Text.UTF8Encoding]::new($false))
 Write-Host 'Local Gemini settings saved. Your compiler settings remain unchanged.'
 Write-Host 'Stop and restart the demo, sign in, open TARA, and choose Use Gemini AI.'
 Write-Host 'Provider authentication is not yet verified. Requests may use your API quota or incur costs.'
}finally{
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
 $key=$null;$current=$null;$secret.Dispose()
}
