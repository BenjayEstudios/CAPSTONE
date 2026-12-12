# Sin el sello "Tecnología emergente" en el Dashboard del admin

- **Fecha:** 2026-12-12
- **Épica:** KAN-86 (admin-site)
- **Ticket:** KAN-236 (la tarjeta muestra el uso de la lectura con IA)
- **Autor:** agente backend

## Qué cambió

La tarjeta del Dashboard que muestra el uso de la lectura de listas de
precios con IA (`TecnologiaIaComponent`, en el análisis descriptivo) llevaba
arriba del título un sello con el texto **"Tecnología emergente"**. Se quitó
el sello y su CSS (`.sello`), y el título queda sin margen superior. La
tarjeta se presenta solo con su título, que describe lo que es: **"Lectura de
listas de precios con IA"**. Las cifras, el supuesto y los pasos no cambian.

Los comentarios que presentaban la tarjeta como "tecnología emergente"
(componente, modelo del admin, DTO de domain y el caso de uso de importar con
IA) ahora la nombran por lo que muestra. No se renombró ningún archivo ni
selector (`app-tecnologia-ia` y `TecnologiaIaComponent` siguen igual, para no
romper imports).

## Por qué

Pedido de Samuel: "no es necesario que se anuncie de tal manera". La
tecnología emergente es un requisito de la rúbrica y se explica en la
presentación ([decisión 14](../decisiones/DECISIONES-ABIERTAS.md#14-tecnología-emergente-que-pide-la-rúbrica)).
La pantalla del admin no necesita anunciarla como tal.

**Fuera de alcance:** la presentación y los documentos de Fase 3 no se
tocaron. Las entradas antiguas de `cambios/` tampoco, porque describen lo
que era cierto en su fecha.

## Revisión de otros textos visibles

`grep -rni "emergente"` en `apps/ecommerce/src`, `apps/admin-site/src` y
`apps/mobile/lib` solo encuentra este sello. Después del cambio, la única
mención es la aserción del spec que comprueba que **no** aparece.

## Cómo se probó

- `analisis-descriptivo.component.spec.ts`: el test de la tarjeta sigue
  pidiendo el título "Lectura de listas de precios con IA", el ahorro y el
  medidor, y ahora exige que el texto **no** contenga "Tecnología emergente".
- Tests del admin-site: 307 de 307 en verde. `pnpm lint` y
  `pnpm check-types` en `Proyecto/` en verde.
- `ng build` del admin-site: el bundle no contiene "Tecnología emergente"
  ni la clase `.sello`, y sí el título de la tarjeta.
- Backend local en un puerto libre contra una base propia sembrada:
  `GET /dashboard/analisis?periodo=30d` como `admin@cotizapp.test` responde
  200 con `listaPreciosIA` igual que antes (la API no cambió).

## Archivos

- **`apps/admin-site/src/app/features/dashboard/tecnologia-ia.component.ts`:**
  sin el sello ni `.sello`, y el comentario.
- **`apps/admin-site/src/app/features/dashboard/analisis-descriptivo.component.ts`**
  y **`.spec.ts`**: comentario y aserción.
- **`apps/admin-site/src/app/core/models/dashboard.models.ts`**,
  **`packages/domain/src/dtos/dashboard.dto.ts`** y
  **`packages/application/src/use-cases/importar-ofertas-ia.use-case.ts`:**
  comentarios.
- **`apps/admin-site/README.md`** y **`apps/admin-site/src/app/features/README.md`:**
  la tarjeta por su nombre.
- **`docs/desarrollo/IA-LISTA-DE-PRECIOS.md`:** el nombre de la tarjeta.
- **Esta entrada** y su fila en `cambios/README.md`.
