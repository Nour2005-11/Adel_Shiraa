# Start the ADL AI service on 127.0.0.1:8001 (never on a public interface).
# Reads ADL_AI_KEY from .env next to this script; the same key must be in backend/.env.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) {
    py -3.12 -m venv .venv 2>$null; if (-not (Test-Path .venv)) { python -m venv .venv }
    .\.venv\Scripts\python.exe -m pip install --timeout 120 -r requirements.txt
}
Get-Content .env -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim())
}
if (-not $env:ADL_AI_KEY) { Write-Warning "ADL_AI_KEY is not set: the service will accept requests without a key." }
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
