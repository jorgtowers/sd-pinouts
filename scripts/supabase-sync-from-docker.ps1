# Volca la BD local Docker (pinouts_postgres) y la aplica al proyecto Supabase enlazado (Pinouts-DB).
# Requisitos: Docker pinouts_postgres corriendo, supabase login + supabase link hechos.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$DumpFile = Join-Path $Root 'supabase\pinouts-docker-dump.sql'

Write-Host 'Verificando contenedor pinouts_postgres...' -ForegroundColor Cyan
docker ps --filter 'name=pinouts_postgres' --format '{{.Names}}' | Select-String 'pinouts_postgres' | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw 'Contenedor pinouts_postgres no encontrado. Ejecuta: npm run db:up'
}

Write-Host 'Generando dump desde Docker...' -ForegroundColor Cyan
docker exec pinouts_postgres pg_dump -U pinouts -d pinouts_db --no-owner --no-acl --schema=public --exclude-table-data=public.user_sessions -F p |
  Set-Content -Path $DumpFile -Encoding utf8

$sizeKb = [math]::Round((Get-Item $DumpFile).Length / 1KB, 1)
Write-Host "Dump listo ($sizeKb KB): $DumpFile" -ForegroundColor Green

Write-Host 'Aplicando dump en Supabase remoto...' -ForegroundColor Cyan
Push-Location $Root
try {
  npx supabase db query --linked -f $DumpFile --yes
  if ($LASTEXITCODE -ne 0) { throw 'supabase db query falló' }
  Write-Host 'Listo. Revisa Table Editor en Supabase Dashboard.' -ForegroundColor Green
} finally {
  Pop-Location
}
