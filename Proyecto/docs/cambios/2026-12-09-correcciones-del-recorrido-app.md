# Correcciones del recorrido: admin-site y app mobile

**Fecha:** 2026-12-09 · **Épica:** KAN-86, KAN-87 · **Ticket:** —

## Por qué

El 2026-12-08 se recorrió el sistema completo para sacar las capturas del
manual de usuario. La lista de observaciones está en el índice de capturas
(fuera del repo).

Este cambio corrige lo que tocaba al admin-site y a la app mobile. El backend,
el seed y el ecommerce los corrige otro trabajo en paralelo.

## Qué cambió

### Admin-site

1. **La ficha de producto muestra su categoría.**
   - **Problema:** al abrir un producto existente, el selector decía
     "Selecciona…" y guardar podía perder la categoría.
   - **Causa:** el backend manda los ids de categoría como número y la ficha
     los compara como texto.
   - **Arreglo:** `etiquetasCategorias` normaliza los ids a texto
     (`features/catalogo/catalogo.service.ts`).
2. **Aviso al entrar a una sección sin permiso.**
   - **Problema:** `permisoGuard` devolvía al inicio sin decir nada.
   - **Arreglo:** ahora vuelve con `?sinPermiso=<sección>`, y el shell muestra
     un aviso (`role="alert"`) que la nombra: "No tienes permiso para entrar a
     «Órdenes»…". El aviso se puede cerrar.
3. **Contraste de las tarjetas KPI oscuras.** El título quedaba oscuro sobre
   el fondo oscuro, porque la regla `.kpi h3` le ganaba por orden a la de
   `.kpi-destacado`. Ahora el título va en menta y el valor en blanco.
4. **Fechas en es-CL.** Los inputs nativos `type="month"` y `type="date"`
   salían en el idioma del navegador ("December 2026", "mm/dd/yyyy"). Se
   reemplazaron por controles propios en `shared/ui/`:
   - `app-selector-mes`: un `<select>` con "diciembre 2026", etc.
   - `app-campo-fecha`: escribe y muestra `dd-mm-aaaa`, emite la fecha ISO y
     conserva el calendario nativo detrás de un botón.
   - Se usan en los dos dashboards, auditoría y liquidaciones (filtros,
     generar y fecha de pago).
   - Además: `LOCALE_ID` es-CL y `<html lang="es-CL">`.
5. **Se borró `features/en-construccion`.** Todas las secciones del menú ya
   tienen ruta propia, así que el relleno no lo usaba ninguna. También salió
   la generación de rutas automáticas de `app.routes.ts`.

### Mobile

6. **La transferencia ya no se puede elegir.** Transferencia y línea de crédito
   quedan deshabilitadas, con "Próximamente", igual que en la web (decisión
   abierta 16). Solo la tarjeta se puede elegir.
7. **Nombre del medio de pago, igual que en la web.** En "Mis pedidos" y en el
   detalle, la tarjeta se nombra por la pasarela (`etiquetaMedioPago`):

   | `pasarela` en la API | Nombre en la app |
   |---|---|
   | `webpay` o sin campo | Tarjeta (Webpay) |
   | `paypal` | Tarjeta (PayPal) |
   | `simulada` | Tarjeta (pago de prueba) |

   `pasarela` es un campo aditivo nuevo, documentado como pendiente (⏳) en
   `apps/mobile/API_CONTRACT.md`.
8. **Ahorro del carro.** Se mostraba como "-$2.400"; ahora dice "Frente al más
   caro · Ahorras $2.400".
9. **"Mis pedidos" se actualiza después de pagar.** Con la API real el pago se
   confirma en el navegador, y la lista seguía en "Pendiente de pago". Ahora
   se vuelve a pedir en dos casos:
   - al volver a la app;
   - cuando la orden pasa a pagada, en `ResultadoPagoPage`.
10. **Estrellas de una calificación enviada.** En mobile ya se ven en el color
    de estrella (`AppColors.estrella`). Las estrellas grises del recorrido eran
    del ecommerce web y las corrige el otro trabajo.
11. **Otros arreglos:**
    - El aviso "agregado al carro", al tener el botón "Ver carro", quedaba fijo
      (Flutter lo deja así por defecto). Tapaba el carro y el botón "Ir a
      pagar". Ahora dura 3 s (`persist: false`) y se cierra al tocar "Ver
      carro".
    - El README de mobile explica cómo pagar en local con el emulador:
      `adb reverse tcp:8000 tcp:8000`, porque la pasarela simulada redirige a
      `PUBLIC_BASE_URL`.

### No se tocó acá (otro trabajo o backend)

- **El estado "Despachada" / "En camino" de una orden con un envío pendiente**
  lo calcula el backend.
- **Las fechas en UTC del panel web** también son del backend. Mobile usa la
  hora de Chile; por eso el resumen de diciembre del distribuidor mostraba
  $0 contra $49.960 en la web.
- **El campo `pasarela` en `GET /ordenes`** falta en el backend. Mientras no
  llegue, mobile muestra "Tarjeta (Webpay)".

## Verificación

- **Admin-site:** `check-types`, `lint`, `test` (168) y `build` en verde.
- **Tests nuevos del admin-site:**
  - la ficha con categoría numérica;
  - el aviso sin permiso del shell;
  - el guard con `?sinPermiso`;
  - los controles de fecha y mes.
- **Monorepo:** `pnpm check-types && pnpm lint && pnpm test && pnpm build` en
  verde. La integración corrió contra una base propia, `cotizapp_fixapp`.
- **Mobile:** `flutter analyze` sin issues y `flutter test` (153) en verde.
- **Test nuevo de mobile:** `test/features/checkout/correcciones_recorrido_test.dart`.
  Incluye el caso de la API real: se comprobó que falla sin el arreglo de la
  lista de pedidos.

## Archivos

| App | Archivos |
|---|---|
| Admin-site | `core/auth/guards.ts` (+ spec), `features/shell/*` (+ spec), `features/catalogo/catalogo.service.ts` (+ spec), `features/catalogo/producto-ficha.component.spec.ts`, `features/dashboard/*`, `features/auditoria/auditoria-list.component.*`, `features/liquidaciones/liquidaciones-lista.component.*`, `shared/ui/{fechas,selector-mes.component,campo-fecha.component}.ts` (+ spec), `app.routes.ts`, `app.config.ts`, `index.html`, `features/README.md`; se borró `features/en-construccion/` |
| Mobile | `lib/features/ordenes/domain/orden.dart`, `lib/features/ordenes/data/ordenes_repository_impl.dart`, `lib/features/ordenes/presentation/cliente/{mis_pedidos_page,pedido_page}.dart`, `lib/features/checkout/presentation/{checkout_page,resultado_pago_page}.dart`, `lib/features/carro/presentation/{carro_page,agregar_rapido}.dart`, `lib/features/catalogo/presentation/producto_page.dart`, `test/features/checkout/correcciones_recorrido_test.dart`, `API_CONTRACT.md`, `README.md` |
