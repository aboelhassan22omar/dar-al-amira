param([Parameter(Mandatory=$true)][string]$OutputDirectory)
$resolved=[System.IO.Path]::GetFullPath($OutputDirectory)
if(-not(Test-Path -LiteralPath $resolved)){New-Item -ItemType Directory -Path $resolved|Out-Null}
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
docker compose exec -T postgres pg_dump -U amira -Fc amira | Set-Content -Encoding Byte -LiteralPath (Join-Path $resolved "amira-$stamp.dump")
Write-Output "Database backup written to $resolved"
