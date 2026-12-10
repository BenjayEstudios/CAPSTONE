# Mobile: diseño Laguna y app lista para la API real, integrados en `main`

**Fecha:** 2026-12-08 · **Épica:** KAN-87 · **Ticket:** KAN-201

## Qué cambió

El trabajo de mobile del 21-11-2026 nunca se commiteó. Quedó guardado en la
rama local `respaldo/dev-smy-local-2026-12-08` y ahora se porta sobre `main`.
Lo que trae está descrito en tres entradas de ese día:

- [diseño Laguna](2026-11-21-mobile-diseno-laguna.md);
- [app lista para la API real](2026-11-21-mobile-lista-para-la-api-real.md);
- [prueba contra la API de QA](2026-11-21-mobile-prueba-con-la-api-productiva.md).

Junto con mobile se suben:

- `packages/infrastructure/datos-qa/` y el script `datos-qa:generar`
  ([entrada](2026-11-20-datos-de-qa.md));
- la entrada de [HTTPS activo en QA](2026-11-21-https-activo-en-qa.md), que
  también había quedado fuera.

## Cómo se portó

- Se aplicó el diff del respaldo contra su base (`968c1ec`) con merge de 3
  vías, restringido a mobile, `datos-qa` y sus docs.
- Desde esa base, `main` solo había cambiado dos archivos de mobile:
  `API_CONTRACT.md` y `pantalla_pendiente.dart`.
- **No se portaron las entradas `api-*` del respaldo:** describen un backend
  paralelo que se descartó porque `main` ya tenía el de Benjamín.

## Ajustes al integrar

- **`pantalla_pendiente.dart`:** usaba colores del tema anterior (`magenta`,
  `acento` y `amarillo`), que Laguna ya no tiene. Ahora usa `turquesa`,
  `aqua` y `arena`.
- **`API_CONTRACT.md`:** se juntaron las dos versiones.
  - Queda el comportamiento real de `main`: 2FA TOTP solo para internos, y
    pago con `metodo` y `token`.
  - De la versión de mobile se suman `GET /auth/me` y la decisión de perfil
    por `organizacion.tipo`.
  - Se dejaron solo los pendientes que siguen abiertos.
- **`IDENTIDAD-VISUAL.md`:** mobile ahora usa Manrope.

## Verificación

- `flutter analyze`: sin problemas.
- `flutter test`: 121 tests en verde.
