# Páginas de Privacidad, Términos y 404

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** KAN-247 ·
**Rama:** `dev-benjaycosas`

## Antes

- No había política de privacidad ni términos y condiciones. Lo reconocía la
  pregunta 20 del banco de preguntas y lo anotaba
  `docs/negocio/INCORPORACION-DE-PROVEEDORES.md` ("Seguridad de sus datos:
  contrato y privacidad").
- El pie solo enlazaba Catálogo y Vender en Cotizapp.
- Una URL inexistente redirigía a la portada sin avisar
  (`{ path: "**", redirectTo: "" }`).
- `features/README.md` decía que ninguna feature estaba implementada.

## Qué cambió

- **`/privacidad`** (`features/legal/privacidad.component.ts`): qué datos se
  usan (cuenta, compras, pago y uso), para qué, que la tarjeta se ingresa en
  la pasarela y nunca pasa por Cotizapp, que el contacto del comprador se
  muestra al distribuidor desde su primera orden pagada con él, que la
  analítica usa solo agregados anónimos, los datos de los distribuidores, los
  derechos (acceso, corrección, portabilidad y borrado) y la Ley 21.719.
- **`/terminos`** (`features/legal/terminos.component.ts`): qué es
  Cotizapp, reglas para compradores (precio por caja, pago único,
  reembolso por la misma pasarela, plazo y calificación) y para
  distribuidores (alta con documentos, **sus datos son suyos**, exportarlos y
  borrarlos al irse, comisión solo por lo vendido con 6 meses de gracia y
  liquidación semanal).
- Ambas llevan el aviso **"Borrador para la demo"**: el texto no está revisado
  legalmente. No fijan cifras que el equipo no decidió: la comisión, el cupo y
  el plazo de confirmación quedan "en el contrato". El canal de contacto
  definitivo queda por publicar antes de producción.
- **Precisión sobre los precios:** los precios de cada distribuidor sí se
  publican en el comparador para los compradores; lo que nunca ve otro
  distribuidor es su inventario, sus ventas ni quién es el más barato.
- **Enlaces:** "Términos" y "Privacidad" en el pie. En `/registro` y
  `/vender`, una línea sobre el botón dice que al enviar se aceptan.
- **404** (`features/legal/no-encontrada.component.ts`): la ruta comodín
  muestra "No encontramos esta página" con la URL pedida y los botones "Ir al
  inicio" y "Ver el catálogo". La URL no cambia y el título de la pestaña es
  "Página no encontrada · Cotizapp". También cubre rutas hijas inexistentes,
  como `/proveedor/no-existe`.
- **`features/README.md`** reescrito: tabla de carpetas con lo que tienen y
  sus tickets.

## Por qué

Un marketplace que guarda datos de compradores y de distribuidores necesita
decir qué hace con ellos, y la pregunta 20 del banco lo marcaba como falta.
La 404 evita que un enlace roto lleve a la portada sin explicar qué pasó.

**Pendiente fuera del código:** avisar a Samuel para actualizar la pregunta
20 del banco: ya hay una política y términos en borrador.

## Pruebas

- `features/legal/legal.spec.ts` (Karma, 6 casos), con las rutas reales de
  `app.routes.ts` y `RouterTestingHarness`: `/xyz/abc` muestra la 404 con sus
  dos enlaces y el título; `/privacidad` y `/terminos` con el aviso de
  borrador, sus secciones y el enlace entre ellas; el pie con los 4 enlaces;
  y la línea de aceptación en `/registro` y `/vender`.
- Suite completa del ecommerce: 214 pruebas en verde; `ng lint` y
  `tsc --noEmit` sin errores.
- Probado en local: `/xyz`, `/proveedor/no-existe`, `/privacidad`,
  `/terminos` y los enlaces del pie.

## Archivos

- `apps/ecommerce/src/app/features/legal/` (nuevo): `privacidad.component.ts`,
  `terminos.component.ts`, `no-encontrada.component.ts`, `legal.css` y
  `legal.spec.ts`.
- `apps/ecommerce/src/app/app.routes.ts`: rutas `privacidad`, `terminos` y
  `**`.
- `apps/ecommerce/src/app/app.component.html`: enlaces del pie.
- `apps/ecommerce/src/app/features/cuenta/registro.component.html`,
  `vender.component.html` y `cuenta.css`: línea de aceptación.
- `apps/ecommerce/src/app/features/README.md` y `apps/ecommerce/README.md`.
