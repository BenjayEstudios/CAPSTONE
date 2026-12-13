# Calificaciones recibidas en el panel del proveedor

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web: panel del proveedor) ·
**Ticket:** KAN-246 · **Rama:** `dev-benjaycosas`

## Antes

- Los compradores califican cada envío entregado (KAN-99) y el promedio sale
  en el comparador, pero ninguna pantalla web usaba
  `GET /calificaciones/recibidas` (KAN-200).
- El proveedor solo veía su promedio y los comentarios en la app (botón
  "Reseñas", KAN-135).

## Qué cambió

- **Pestaña "Calificaciones"** (`/proveedor/calificaciones`) en el panel,
  entre Clientes y Demanda.
- **Resumen:**
  - el promedio con formato chileno ("4,67") y sus estrellas;
  - la cantidad de calificaciones;
  - el **% de entregas a tiempo**, si el backend lo manda;
  - la **distribución de 5 a 1 estrellas** con barras. Es una tabla con
    `caption` y encabezados ocultos, así que un lector de pantalla la lee
    como tabla (puntaje, proporción y cantidad).
- **Lista**, de la más nueva a la más antigua: estrellas (con `aria-label`
  "N de 5 estrellas"), cliente, folio, fecha y comentario ("Sin comentario."
  si no dejó). "Ver más" carga de a 20 sin repetir; si falla, avisa y deja el
  botón.
- **Estados:** vacío ("Todavía no tienes calificaciones…") y error con
  "Reintentar".
- **Pestañas del panel:** con esta son 11 y ya no cabían en el ancho del
  contenido (sobraban ~96 px y "Integraciones" quedaba cortada). El espacio
  entre pestañas bajó de 22 a 14 px y la letra de 14,5 a 14 px.

**Sin cambios en el backend.** La forma de la respuesta está en
`apps/mobile/API_CONTRACT.md` (sección `GET /calificaciones/recibidas`).

## Por qué

El proveedor tiene que saber qué dicen de él sin abrir la app: el promedio es
lo que ve el comprador junto a su precio, y los comentarios dicen qué
corregir.

## Pruebas

- `calificaciones.spec.ts` (Karma, 9 casos): la pestaña existe; resumen
  (4,45 con 11, 96,5 %, distribución y ancho de la barra); lista con
  estrellas, folio, fecha y comentario; "Ver más" sin repetir; error en
  "Ver más"; vacío; error con Reintentar; sin % de entregas a tiempo; y las
  funciones de formato.
- Suite completa del ecommerce: 208 pruebas en verde; `ng lint` y
  `tsc --noEmit` sin errores.
- Probado en local con Los Andes (`ventas@losandes.test`): 4,67 con 6
  calificaciones (en QA el ticket espera 4,45 con 11), 96,5 % a tiempo,
  distribución 4 de 5 estrellas y 2 de 4, y los comentarios del seed. Las 11
  pestañas caben sin scroll.

## Archivos

- `apps/ecommerce/src/app/core/proveedor/calificaciones-proveedor.service.ts` (nuevo).
- `apps/ecommerce/src/app/features/proveedor/calificaciones.component.{ts,html,css}`
  y `calificaciones.spec.ts` (nuevos).
- `apps/ecommerce/src/app/features/proveedor/panel-proveedor.component.ts`:
  pestaña nueva y espacio entre pestañas.
- `apps/ecommerce/src/app/app.routes.ts`: ruta `calificaciones`.
- `apps/ecommerce/README.md`: sección Calificaciones recibidas.
