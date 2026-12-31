param(
  [string[]]$Targets = @("runtime", "api", "restaurant", "hotel", "veranda-hotel"),
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $RepoRoot

# Load Cloudflare credentials from cloudflare_tokens_ without printing secrets
$TokenFile = Join-Path $RepoRoot "cloudflare_tokens_\cloudflare_tokens_token"
$AccIdFile = Join-Path $RepoRoot "cloudflare_tokens_\cloudflare_tokens_accid"

if (-not $env:CLOUDFLARE_API_TOKEN -and (Test-Path $TokenFile)) {
  $env:CLOUDFLARE_API_TOKEN = (Get-Content -Raw $TokenFile).Trim()
}
if (-not $env:CLOUDFLARE_ACCOUNT_ID -and (Test-Path $AccIdFile)) {
  $env:CLOUDFLARE_ACCOUNT_ID = (Get-Content -Raw $AccIdFile).Trim()
}

if (-not $env:CLOUDFLARE_API_TOKEN -or -not $env:CLOUDFLARE_ACCOUNT_ID) {
  throw "Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID (expected in env or cloudflare_tokens_/)."
}

# Verify Docker daemon is reachable (required by wrangler deploy to build Dockerfiles locally)
docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Docker engine is not running. Start Docker Desktop first, then re-run this script."
}

if (-not $SkipBuild) {
  Write-Host "Building core platform and all 3 demo frontends..."
  $env:VITE_API_BASE_URL = ""
  $env:VITE_HOSTED_RUNTIME_URL = "https://agentmesh-runtime.arnavadvik2003.workers.dev"
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  npm --workspace=@agentmesh/restaurant run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  npm --workspace=@agentmesh/hotel run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  npm --workspace=@agentmesh/veranda-hotel run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

foreach ($t in $Targets) {
  $cfg = Join-Path $PSScriptRoot "$t\wrangler.jsonc"
  if (-not (Test-Path $cfg)) {
    throw "Unknown target '$t' (missing $cfg)"
  }
  Write-Host "`nDeploying $t via $cfg..."
  npx --yes wrangler deploy -c $cfg
  if ($LASTEXITCODE -ne 0) {
    throw "Deploy failed for target '$t' (exit $LASTEXITCODE)"
  }
}

Write-Host "`nAll requested Cloudflare Workers + Containers deployed!"
Write-Host "  AgentMesh (Web + API):       https://agentmesh.arnavadvik2003.workers.dev"
Write-Host "  Hosted Runtime:              https://agentmesh-runtime.arnavadvik2003.workers.dev"
Write-Host "  DineBook (Restaurant demo):  https://agentmesh-dinebook.arnavadvik2003.workers.dev"
Write-Host "  StayFinder (Hotel demo):     https://agentmesh-stayfinder.arnavadvik2003.workers.dev"
Write-Host "  Palm Courtyard Hotel demo:   https://agentmesh-palm-courtyard.arnavadvik2003.workers.dev"
