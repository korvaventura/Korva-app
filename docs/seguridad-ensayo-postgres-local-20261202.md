# Ensayo real PostgreSQL aislado — vinculación de compra previa

Archivos:
- `backend/tests/sql/fusionStagingFixture.sql`: esquema MINIMO ficticio, incluye Auth simulado.
- `backend/tests/sql/fusionStagingCases.sql`: casos reales 1) éxito, 2) rollback por trigger, 3) bloqueado por referencia externa, 4) Auth sin verificar.
- `backend/tests/probarFusionPostgres.ps1`: launcher local con Docker Desktop. Usa `postgres:16-alpine`, contenedor efímero `--network none`, sin puerto publicado, se elimina en `finally`.
- `docs/sql/vincular_compra_previa_STAGING_ONLY.sql`: borrador que se ejecuta SOLO dentro de ese contenedor.

## Forma de ejecución

En PowerShell (desde cualquier carpeta del worktree `Korva-seguridad-pruebas`), con Docker Desktop encendido:

```powershell
$raiz = (git rev-parse --show-toplevel).Trim()
Set-Location $raiz
.\backend\tests\probarFusionPostgres.ps1
```

Se espera `4 ESCENARIOS SQL REALES SUPERADOS`. Si algo falla, no cambiar producción: copiar el mensaje de error.

## Lo que la prueba garantiza y lo que NO

- Un error SQL a mitad de la transferencia provoca rollback del cambio de email, los km y actividades del fixture (lo verifica con consultas SQL).
- Conservar id de inscripción, km_completed, km_base, serial de certificado, external_id y bib.
- Bloqueo de referencias a otras tablas y Auth sin verificar.
- NO demuestra que el SQL sea seguro para Supabase real: faltan triggers, constraints y políticas completas; concurrencia, seguridad de permisos, integración app/Shopify/garmin y el pipeline de migración.
- No cargar fixture en ninguna base remota. El launcher no usa ningún token externo, variable de Supabase, Railway ni ninguna URL de producción.

**Estado actual**: pruebas escritas en rama de seguridad; pendiente ejecución en Docker. No aplicar ni desplegar.
