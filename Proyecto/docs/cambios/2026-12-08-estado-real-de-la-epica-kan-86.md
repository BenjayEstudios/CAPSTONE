# Estado real de la épica KAN-86 (página administradora)

**Fecha:** 2026-12-08 · **Épica:** KAN-86 · **Ticket:** KAN-211

## Qué cambió

[EPICA-KAN-86-admin-site.md](../epicas/EPICA-KAN-86-admin-site.md) seguía
como "⏳ Pendiente (scaffold con lint y tests)", con 14 tickets pendientes y
uno parcial, aunque el admin-site está completo y en producción. Ahora:

- los 15 tickets (KAN-112 a 124, KAN-166 y KAN-167) quedan en ✅, como en
  Jira;
- cada fila dice en qué carpeta de `apps/admin-site/src/app/features/` está y
  el commit que lo introdujo (`d5cf41f`, `fbbee83`, `0bde4e2`, `de400fc`,
  `952b06f`, `b2002b3`, del 23 y 24 de octubre), más los cambios posteriores
  (2FA TOTP, dashboards por rol, conversión real);
- "Lo que hay hoy" describe la app real: módulos, permisos, 2FA, producción y
  tests;
- la fila de KAN-86 en [epicas/README.md](../epicas/README.md) pasa a ✅;
- la matriz de evidencias apunta a la épica en vez de advertir que estaba
  desactualizada, y `CLAUDE.md` deja de decir que el README de `features/`
  está desactualizado.

## Por qué

La épica se había quedado con el estado del scaffold de septiembre. Las
pantallas entraron en octubre con commits que nombran sus tickets, pero sin
entradas en esta bitácora. Para la presentación, la épica tiene que reflejar
lo que existe (KAN-208, evidencias de cumplimiento).

## Pendiente

- `features/en-construccion` ya no se usa en ninguna ruta; se puede borrar.

## Archivos

- `docs/epicas/EPICA-KAN-86-admin-site.md`, `docs/epicas/README.md`
- `docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`, `CLAUDE.md`
