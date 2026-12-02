# PostgreSQL REAL, contenedor DESCARTABLE, sin conexiones a Supabase/Railway.
# Requiere Docker Desktop iniciado.
$ErrorActionPreference = "Stop"
$root = (git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0) { throw "No estas dentro del repositorio de pruebas." }
$fixture = Join-Path $root "backend/tests/sql/fusionStagingFixture.sql"
$cases = Join-Path $root "backend/tests/sql/fusionStagingCases.sql"
$funcion = Join-Path $root "docs/sql/vincular_compra_previa_STAGING_ONLY.sql"
foreach ($archivo in @($fixture,$cases,$funcion)) {
  if (-not (Test-Path $archivo)) { throw "Falta el archivo: $archivo" }
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "No se encontro Docker. Se necesita Docker Desktop para el ensayo aislado."
}
docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Docker Desktop no responde." }
$contenedor = "korva-sql-ensayo-" + [guid]::NewGuid().ToString("N").Substring(0,12)
try {
  Write-Host "Iniciando PostgreSQL descartable sin red externa..." -ForegroundColor Cyan
  docker run --detach --rm --network none --name $contenedor --env POSTGRES_PASSWORD=prueba_solo_local --env POSTGRES_DB=korva_ensayo postgres:16-alpine | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "No se pudo iniciar PostgreSQL." }
  $listo = $false
  for ($i=0; $i -lt 40; $i++) {
    docker exec $contenedor pg_isready -U postgres -d korva_ensayo *> $null
    if ($LASTEXITCODE -eq 0) { $listo = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $listo) { throw "PostgreSQL de ensayo no inicio." }
  docker cp $fixture ("${contenedor}:/tmp/fixture.sql")
  if ($LASTEXITCODE -ne 0) { throw "No se pudo copiar fixture." }
  docker cp $funcion ("${contenedor}:/tmp/funcion.sql")
  if ($LASTEXITCODE -ne 0) { throw "No se pudo copiar funcion." }
  docker cp $cases ("${contenedor}:/tmp/casos.sql")
  if ($LASTEXITCODE -ne 0) { throw "No se pudieron copiar casos." }
  foreach ($sql in @("/tmp/fixture.sql","/tmp/funcion.sql","/tmp/casos.sql")) {
    Write-Host "Ejecutando $sql" -ForegroundColor Cyan
    docker exec $contenedor psql -X -v ON_ERROR_STOP=1 -U postgres -d korva_ensayo -f $sql
    if ($LASTEXITCODE -ne 0) { throw "Fallo PostgreSQL en $sql. No publicar." }
  }
  Write-Host "4 ESCENARIOS SQL REALES SUPERADOS" -ForegroundColor Green
} finally {
  docker rm --force $contenedor *> $null
  Write-Host "Contenedor de ensayo descartado: $contenedor"
}
