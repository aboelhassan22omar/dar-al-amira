param(
  [string[]]$Service = @()
)

$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$dockerRoot = $projectRoot
$temporaryDrive = $null

# Docker Desktop Buildx can fail when its build context contains non-ASCII
# characters. A substituted drive keeps the same files and presents an ASCII
# context path to Buildx without copying the repository.
if ($projectRoot -notmatch "^[\x00-\x7F]+$") {
  foreach ($letter in @("M", "N", "P", "Q")) {
    $candidate = "${letter}:"
    if (-not (Test-Path "${candidate}\")) {
      subst $candidate $projectRoot
      if ($LASTEXITCODE -ne 0) { throw "Could not map $candidate to the project" }
      $temporaryDrive = $candidate
      $dockerRoot = "${candidate}\"
      break
    }
  }

  if (-not $temporaryDrive) {
    throw "No free temporary drive letter was found for Docker Buildx."
  }
}

try {
  Push-Location $dockerRoot
  if ($Service.Count -gt 0) {
    docker compose build @Service
    if ($LASTEXITCODE -ne 0) { throw "docker compose build failed" }
    docker compose up -d --no-deps @Service
    if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }
  }
  else {
    docker compose up --build -d --remove-orphans
    if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }
  }
}
finally {
  Pop-Location
  if ($temporaryDrive) { subst $temporaryDrive /D }
}
