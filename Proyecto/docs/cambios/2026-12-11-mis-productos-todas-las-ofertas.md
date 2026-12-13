# Mis productos muestra todas las ofertas cuando pasan de 100

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** KAN-250 ·
**Rama:** `dev-benjaycosas`

## Antes

`productos.component.ts` pedía `GET /ofertas?pagina=1&tamano=100` (el máximo
que acepta la API, `oferta.dto.ts`) e ignoraba `total`. Si un proveedor tiene
más de 100 ofertas, el resto no aparecía y no había aviso. Eso pasa fácil con
la importación desde Excel (KAN-227) o la lista con IA (KAN-236). Los
contadores por estado y los filtros salían solo de lo cargado.

## Qué cambió

- **`OfertasProveedorService.listarTodas()`** (nuevo): pide la página 1 de a
  100 y las siguientes mientras `items.length < total`.
  - Quita las repetidas por id: una oferta puede correrse de página si otra
    se crea o se borra entre dos pedidos.
  - Se corta si una página llega vacía o a las 50 páginas (5.000 ofertas),
    para no quedar en un bucle si el total cambia mientras se carga.
  - Las constantes son `TAMANO_PAGINA_OFERTAS` y `MAX_PAGINAS_OFERTAS`.
- **Mis productos** usa `listarTodas()`. Los filtros, la búsqueda y los
  contadores ya eran del lado del cliente, así que ahora cubren todas las
  ofertas.
- Si no se alcanzó a cargar todo, la pantalla muestra "Mostrando N de M
  productos" con "Volver a cargar".

Se eligió cargar todo en vez de "Ver más" porque los filtros y los contadores
son del lado del cliente: con "Ver más" mentirían hasta cargar la última
página. Un proveedor con cientos de ofertas hace pocos pedidos de a 100.

## Corrección de paso: prueba inestable de KAN-248

Al correr la suite completa, dos casos de `volver-a-comprar.spec.ts` fallaron
una vez con `Expected no open requests, found 1: GET /api/carro`.

- **Causa:** `CarroState` carga el carro apenas hay un comprador en sesión.
  Según el orden aleatorio de Jasmine, otra spec podía dejar una sesión de
  comprador en `localStorage`.
- **Arreglo:** el bloque de `CarroState.volverAComprar` limpia `localStorage`
  antes y después de cada caso.

## Pruebas

- `features/proveedor/productos.spec.ts`, bloque KAN-250 (3 casos):
  - con 150 ofertas simuladas (120 publicadas, 20 pausadas y 10 borradores)
    pide la página 2, muestra las 150, los contadores cuadran y el filtro
    "Borradores" encuentra las 10;
  - si la página 2 llega vacía, se detiene y avisa "Mostrando 100 de 150";
  - con 100 o menos no pide más páginas.
- En el navegador, con la API real y Los Andes:
  - se forzaron páginas de 4 reescribiendo la URL en el navegador;
  - la pantalla pidió las páginas 1 a 4 y mostró las 13 ofertas;
  - contadores: 12 publicadas y 1 pausada.
- Suite completa del ecommerce: 234 pruebas en verde tres veces seguidas;
  `ng lint` y `tsc --noEmit` sin errores.

## Archivos

- `apps/ecommerce/src/app/core/proveedor/ofertas-proveedor.service.ts`:
  `listarTodas()` y sus constantes.
- `apps/ecommerce/src/app/features/proveedor/productos.component.{ts,html}`:
  `listarTodas()`, `totalServidor`, `incompleto` y el aviso.
- `apps/ecommerce/src/app/features/proveedor/productos.spec.ts`: bloque KAN-250.
- `apps/ecommerce/src/app/features/pedidos/volver-a-comprar.spec.ts`: limpia la
  sesión.
- `apps/ecommerce/README.md`: sección Mis productos.
