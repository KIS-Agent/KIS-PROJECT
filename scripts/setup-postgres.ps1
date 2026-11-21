##############################################################################
#  setup-postgres.ps1
#  One-shot PostgreSQL first-time setup for Inventory Management System
#  Run from PowerShell:
#      .\scripts\setup-postgres.ps1
##############################################################################

$ErrorActionPreference = 'Stop'
$PsqlExe = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
$DbName  = 'inventory_central'
$DbUser  = 'postgres'

# Resolve root .env path (Windows PowerShell 5.1 compatible)
$RootDir = Split-Path $PSScriptRoot -Parent
$EnvFile = Join-Path $RootDir '.env'

if (-not (Test-Path $EnvFile)) {
    Write-Error "Could not find .env file at $EnvFile"
}

# ── 1. Verify psql is present ────────────────────────────────────────────────
if (-not (Test-Path $PsqlExe)) {
    Write-Error "psql.exe not found at $PsqlExe. Adjust the path at the top of this script."
}

# ── 2. Ask for the postgres password ─────────────────────────────────────────
$SecurePass = Read-Host -AsSecureString "Enter your PostgreSQL 'postgres' user password"
$PlainPass  = [System.Net.NetworkCredential]::new('', $SecurePass).Password

$env:PGPASSWORD = $PlainPass

# ── 3. Verify the credentials work ───────────────────────────────────────────
Write-Host "`n[1/3] Verifying PostgreSQL credentials..." -ForegroundColor Cyan
try {
    $result = & $PsqlExe -U $DbUser -h localhost -p 5432 -c '\conninfo' 2>&1
    if ($LASTEXITCODE -ne 0) { throw $result }
    Write-Host "      Connected successfully." -ForegroundColor Green
} catch {
    Write-Host "`nAuthentication failed. Check your password and try again." -ForegroundColor Red
    Write-Host "    Error: $_" -ForegroundColor Red
    exit 1
}

# ── 4. Create the database if it doesn't exist ───────────────────────────────
Write-Host "[2/3] Ensuring database '$DbName' exists..." -ForegroundColor Cyan
$exists = & $PsqlExe -U $DbUser -h localhost -p 5432 `
            -tAc "SELECT 1 FROM pg_database WHERE datname='$DbName';" 2>&1
if ($exists -notmatch '1') {
    & $PsqlExe -U $DbUser -h localhost -p 5432 `
        -c "CREATE DATABASE $DbName;" 2>&1 | Out-Host
    Write-Host "      Database '$DbName' created." -ForegroundColor Green
} else {
    Write-Host "      Database '$DbName' already exists." -ForegroundColor Green
}

# ── 5. Patch the .env file ───────────────────────────────────────────────────
Write-Host "[3/3] Updating DATABASE_URL in .env..." -ForegroundColor Cyan
# URL encode password in case it contains special characters (@, :, /, etc.)
Add-Type -AssemblyName System.Web
$EncodedPass = [System.Web.HttpUtility]::UrlEncode($PlainPass)
# Un-encode standard safe chars if needed, or Uri.EscapeDataString
if (-not $EncodedPass) {
    $EncodedPass = [System.Uri]::EscapeDataString($PlainPass)
}

$envContent = Get-Content $EnvFile -Raw
$newUrl = "DATABASE_URL=postgresql://${DbUser}:${EncodedPass}@localhost:5432/${DbName}"
$envContent = $envContent -replace 'DATABASE_URL=.*', $newUrl
Set-Content -Path $EnvFile -Value $envContent -NoNewline
Write-Host "      DATABASE_URL updated in $EnvFile" -ForegroundColor Green

# ── Done ─────────────────────────────────────────────────────────────────────
Write-Host @"

==============================================================
 PostgreSQL setup complete!
==============================================================
 Database : $DbName
 User     : $DbUser
 Host     : localhost:5432
 .env     : $EnvFile

 Next steps:
   1. Start the API:     pnpm --filter @inventory/api dev
   2. Start the desktop: pnpm --filter @inventory/desktop dev
==============================================================
"@ -ForegroundColor Green
