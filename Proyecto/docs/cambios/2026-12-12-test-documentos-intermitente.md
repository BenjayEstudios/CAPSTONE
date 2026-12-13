# Prueba de Documentos del proveedor que fallaba a veces en CI

- **Fecha:** 2026-12-12
- **Épica:** KAN-85 (ecommerce web)
- **Ticket:** KAN-110 (documentos del proveedor). Solo cambian pruebas.
- **Autor:** agente web

## El síntoma

`apps/ecommerce/src/app/features/proveedor/documentos.spec.ts` fallaba de vez
en cuando en CI, en el caso `it("textos y calculos")`, con:

```
TypeError: Cannot read properties of undefined (reading 'verify')
```

Al reintentar, pasaba.

## La causa

El `describe` declaraba `let ctrl: HttpTestingController`. El controlador se
asignaba dentro de `montar()`, y el `afterEach(() => ctrl.verify())` lo usaba
después de cada caso. "textos y calculos" prueba funciones puras y no llama a
`montar()`.

Jasmine corre los casos en **orden aleatorio**, así que había dos
situaciones:

- **El caso salía primero:** `ctrl` seguía en `undefined` y el `afterEach`
  reventaba. Es la falla de CI.
- **El caso salía después:** `ctrl` conservaba el controlador del caso
  anterior, ya verificado. Pasaba, pero los casos quedaban acoplados entre
  sí.

`cargar-lista-ia.spec.ts` (KAN-236, "textos y mensajes") e
`importar-ofertas.spec.ts` (KAN-227, "textos de producto y detalle") tenían el
mismo patrón. Ahí se había parchado con `ctrl?.verify()`. Eso evitaba la
falla, pero el acoplamiento seguía. Además, si un caso que **sí** debía montar
el componente olvidaba hacerlo, la verificación se saltaba sin avisar.

**Revisión del resto:** se revisaron los specs con `afterEach` del ecommerce
y del admin-site (`status`, `productos`, `inventario`, `panel-proveedor`,
`detalle-venta`, `avisos-ventas`, `auth` y los del admin). En todos, la
variable del `afterEach` la asigna un `beforeEach`, o la asignan todos los
casos de su `describe`. No hubo que tocarlos.

## La corrección

En los tres specs, el caso de funciones puras pasa a un **`describe` propio,
sin `afterEach`**. Lo que se prueba no cambia: son las mismas aserciones.

- "Documentos del proveedor: textos y cálculos (KAN-110)";
- "Cargar lista de precios con IA: textos (KAN-236)";
- "Importar ofertas desde Excel: textos (KAN-227)".

En los dos últimos, el `afterEach` vuelve a ser estricto:
`ctrl.verify()` en vez de `ctrl?.verify()`. Ahora todos los casos de esos
`describe` montan el componente. Si uno nuevo no lo hace, falla en vez de
saltarse la verificación.

La convención quedó en la sección Tests de `apps/ecommerce/README.md`.

## Cómo se probó

Para fijar el orden se usó una configuración de Karma temporal, fuera del
repo. Fija `client.jasmine.seed` y lista los casos en el orden en que
corren. El orden de Jasmine 4.6 se simuló en Node y coincidió caso por caso
con la corrida real. Con esa simulación se eligió la semilla 10, que pone
primero el caso de textos, tanto en el archivo original como en el
corregido.

- **Archivo original, semilla 10:** `#1 [FALLA] textos y calculos` con
  `TypeError: Cannot read properties of undefined (reading 'verify')`
  (10 casos bien y 1 falla). La falla de CI quedó reproducida.
- **Archivo corregido, semilla 10:** `#1 [ok] Documentos del proveedor:
  textos y cálculos`. Pasaron los 11 casos. También pasaron los 11 con las
  semillas 2, 4, 9 y 777.
- **`cargar-lista-ia.spec.ts` e `importar-ofertas.spec.ts`:** con la semilla
  10, el `describe` de textos corre primero. Pasaron 7 de 7 en cada uno con
  las semillas 10 y 3.
- **Suite completa del ecommerce:** 341 de 341 en verde con cada una de las
  semillas 10, 42, 2026, 31337 y 98765. Los tres casos de textos cayeron en
  posiciones distintas en cada corrida: con 2026, "textos y calculos" corrió
  en el puesto 21. También quedó en verde con
  `pnpm --filter=@cotizapp/ecommerce test`, que usa una semilla aleatoria.
- **El admin-site no se tocó.** Ninguno de sus specs tenía el patrón.
- **Lint, tipos y build:** `pnpm lint` y `pnpm check-types` en `Proyecto/`,
  en verde. El build de producción del ecommerce, también en verde.

## Archivos

- `apps/ecommerce/src/app/features/proveedor/documentos.spec.ts`
- `apps/ecommerce/src/app/features/proveedor/cargar-lista-ia.spec.ts`
- `apps/ecommerce/src/app/features/proveedor/importar-ofertas.spec.ts`
- `apps/ecommerce/README.md` (sección Tests)
- Esta entrada y su fila en `cambios/README.md`.
