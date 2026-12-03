#Requires -RunAsAdministrator
<#
  ADL — one-time PostgreSQL 16 + PostGIS setup (run it yourself, as Administrator).

  Why this script exists: the PostgreSQL installer did not keep the superuser password,
  so the "postgres" account cannot be used. This script:
    1. asks YOU for a new password for "postgres";
    2. temporarily allows password-less login for "postgres" from 127.0.0.1 ONLY
       (one line added at the top of pg_hba.conf), sets the new password, and
    3. ALWAYS restores the original pg_hba.conf (even on error) and restarts the service;
    4. creates the database "adl", the roles adl_owner (migrations) and adl_app (the API,
       no UPDATE/DELETE on audit_logs), and the extensions postgis, pg_trgm, fuzzystrmatch;
    5. writes the connection settings into backend\.env (MySQL settings are kept as comments).

  Usage (PowerShell as Administrator):
    powershell -ExecutionPolicy Bypass -File .\scripts\setup-postgres.ps1
#>
$ErrorActionPreference = "Stop"
$pgRoot  = "C:\Program Files\PostgreSQL\16"
$psql    = "$pgRoot\bin\psql.exe"
$hba     = "$pgRoot\data\pg_hba.conf"
$service = "postgresql-x64-16"
$envFile = Join-Path $PSScriptRoot "..\backend\.env"

if (-not (Test-Path "$pgRoot\share\extension\postgis.control")) { throw "PostGIS is not installed in $pgRoot." }

$sec = Read-Host "New password for the PostgreSQL superuser 'postgres'" -AsSecureString
$super = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if ($super.Length -lt 12) { throw "Use at least 12 characters." }

function New-Secret { -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 28 | ForEach-Object { [char]$_ }) }
$owner = New-Secret; $app = New-Secret

$backup = "$hba.adl-backup"
Copy-Item $hba $backup -Force
try {
    $original = [IO.File]::ReadAllText($hba)
    [IO.File]::WriteAllText($hba, "host all postgres 127.0.0.1/32 trust`r`n" + $original)
    Restart-Service $service; Start-Sleep 3

    $esc = $super.Replace("'", "''")
    & $psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q -c "ALTER USER postgres PASSWORD '$esc';"
    if ($LASTEXITCODE) { throw "could not set the postgres password" }
}
finally {
    Copy-Item $backup $hba -Force            # original authentication rules are back in every case
    Restart-Service $service; Start-Sleep 3
}

$env:PGPASSWORD = $super
$sql1 = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='adl_owner') THEN CREATE ROLE adl_owner LOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='adl_app')   THEN CREATE ROLE adl_app LOGIN;   END IF;
END `$`$;
ALTER ROLE adl_owner PASSWORD '$owner';
ALTER ROLE adl_app   PASSWORD '$app';
"@
& $psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q -c $sql1
$exists = & $psql -U postgres -h 127.0.0.1 -tA -c "SELECT 1 FROM pg_database WHERE datname='adl'"
if (-not $exists) { & $psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE adl OWNER adl_owner ENCODING 'UTF8' TEMPLATE template0;" }
$sql2 = @"
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;
REVOKE ALL ON DATABASE adl FROM PUBLIC;
GRANT CONNECT ON DATABASE adl TO adl_owner, adl_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO adl_owner;
GRANT USAGE ON SCHEMA public TO adl_app;
ALTER DEFAULT PRIVILEGES FOR ROLE adl_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO adl_app;
ALTER DEFAULT PRIVILEGES FOR ROLE adl_owner IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO adl_app;
GRANT SELECT ON spatial_ref_sys TO adl_owner, adl_app;
"@
& $psql -U postgres -h 127.0.0.1 -d adl -v ON_ERROR_STOP=1 -q -c $sql2
Remove-Item Env:PGPASSWORD

# backend\.env: switch to PostgreSQL (previous MySQL values kept as comments)
$c = [IO.File]::ReadAllText($envFile)
foreach ($k in "DB_CONNECTION","DB_PORT","DB_DATABASE","DB_USERNAME","DB_PASSWORD") { $c = $c -replace "(?m)^($k=.*)$", '# mysql: $1' }
$c = $c -replace "(?m)^DB_OWNER_(USERNAME|PASSWORD)=.*\r?\n", ""
$c = $c.TrimEnd() + "`r`n`r`n# PostgreSQL 16 + PostGIS (scripts/setup-postgres.ps1)`r`nDB_CONNECTION=pgsql`r`nDB_PORT=5432`r`nDB_DATABASE=adl`r`nDB_USERNAME=adl_app`r`nDB_PASSWORD=$app`r`n# migrations run as the table owner`r`nDB_OWNER_USERNAME=adl_owner`r`nDB_OWNER_PASSWORD=$owner`r`n"
[IO.File]::WriteAllText($envFile, $c)

Write-Host ""
Write-Host "Done. PostgreSQL is ready and backend\.env points to it." -ForegroundColor Green
Write-Host "Next (normal, non-admin terminal):  cd backend ; php artisan adl:migrate-pg --fresh --seed"
