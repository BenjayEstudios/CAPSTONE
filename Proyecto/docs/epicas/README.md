# Épicas — Cotizapp

El plan del proyecto vive en Jira (proyecto KAN): 7 épicas y 167 tickets al
2026-12-11, sin contar las épicas: 115 finalizados, 16 en revisión, 9 en
curso y 27 por hacer (conteo con la API de Jira). La presentación, el guion,
el informe y la carta Gantt usan esa cifra. Las cuatro épicas de producto (KAN-85 a KAN-88) tienen un archivo
cada una, con su alcance, el estado de cada ticket y lo pendiente. Las de
documentación y de Fase 3 se siguen en las carpetas que se indican en la
tabla.

Se llaman épicas y no fases porque así está armado el backlog, y porque
"Fase" ya es el nombre de las etapas del ramo (`Fase1/`).

Al cerrar un ticket: actualizar su fila en el archivo de la épica y, si
cambia el resumen, esta tabla. La entrada de qué se hizo va en
[../cambios/](../cambios/README.md).

## Estado general

Revisado el 2026-12-10 contra Jira, los archivos de cada épica y las
entradas de [../cambios/](../cambios/README.md). "En revisión" es el estado
de Jira para lo implementado que espera la revisión del equipo antes de
cerrarse. El código de esos tickets ya está en `dev` y en QA desde el
2026-12-10 (PR #27 y #29).

| Épica | Contenido | Responsable | Tickets en Jira | Estado |
|---|---|---|---|---|
| [KAN-85](EPICA-KAN-85-ecommerce-web.md) | Ecommerce web: sitio de compra del cliente y panel web del proveedor | Benjamín González | 30, todos finalizados (KAN-245 a 251 el 11-12) | 🔄 Reabierta el 11-12 con tickets nuevos ([detalle](EPICA-KAN-85-ecommerce-web.md#pendiente-tickets-nuevos-del-11-12-benjamín)). ✅ Cliente (KAN-89 a 99: cuenta, catálogo, búsqueda, ficha con comparador, carro, checkout con Webpay, confirmación, mis pedidos y calificaciones) y panel del proveedor (KAN-100 a 111: alta, dashboard, ofertas, cómo se compara tu precio, órdenes, clientes, demanda, perfil, cobertura, documentos y liquidaciones). Las pantallas nuevas del panel (Importar desde Excel, Inventario e Integraciones) son tickets de KAN-88 |
| [KAN-86](EPICA-KAN-86-admin-site.md) | Página administradora | Sebastián Ramírez | 22: 15 finalizados y 7 por hacer (KAN-252 a 258, del 11-12) | 🔄 Reabierta el 11-12 con tickets nuevos ([detalle](EPICA-KAN-86-admin-site.md#pendiente)). ✅ Login con 2FA, shell por permisos, dashboard, moderación, proveedores, catálogo maestro, categorías, órdenes, reembolsos, usuarios, roles y permisos, liquidaciones y auditoría; en `admin.cotizapp.duckdns.org` |
| [KAN-87](EPICA-KAN-87-app-mobile.md) | App mobile para comprador y distribuidor | Samuel Alarcón | 16: 14 finalizados y 2 en revisión | 🔄 Pantallas de KAN-125 a 138 listas. En revisión: KAN-201 (la app usa la API real; APK firmados de QA y de respaldo fake para la demo, 1.0.0+5 con el selector de pasarela y el logo nuevo; falta probar el pago en un teléfono) y KAN-229 (pestaña Ofertas: pausar, reanudar, cupo y precio; Reseñas pasa a un botón del Resumen). El 12-12 se sumó **Cargar lista con IA** en Mis ofertas (KAN-236 en la app: foto, galería, PDF o texto; [entrada](../cambios/2026-12-12-mobile-lista-con-ia.md)), pendiente del APK |
| [KAN-88](EPICA-KAN-88-plataforma.md) | Plataforma: BD, API, infraestructura, pagos, QA | Equipo | 49: 29 finalizados, 13 en revisión, 1 en curso y 6 por hacer | 🔄 Base y API completas (KAN-139 a 156; falta Webpay en producción, KAN-148). QA desplegado y lista para la demo el 2026-12-10 (KAN-225, en curso hasta repetir la checklist el 11 y el 12-12; [entrada](../cambios/2026-12-10-qa-lista-para-la-demo.md)): PR #27 y #29, migraciones hasta `0006`, catálogo solo con alimentos y crontab activo (respaldos, vigilancia, `job:webhooks` y particiones). En revisión: respaldos y monitoreo (activos en QA; faltan el simulacro de restauración, la copia fuera y la rotación de logs), hardening (`endurecer.sh` sin correr), correcciones de Fase 2 (KAN-212, 213, 215, 218), Metabase, fotos de productos, cabeceras de seguridad y la incorporación de proveedores (KAN-227 Excel de ofertas, KAN-228 API con token y webhook, KAN-230 inventario MVP). Por hacer: KAN-165 (sesiones con usuarios piloto), KAN-214, KAN-216 (prototipo de predicción) y KAN-226 (vencer órdenes impagas). Asignados al equipo el 11-12 ([detalle](EPICA-KAN-88-plataforma.md#asignados-al-equipo-el-11-12)): Benjamín, KAN-238 (regresión en QA, antes del 12-12), KAN-239 (protección de ramas), KAN-240 (cobertura de pruebas en CI) y KAN-241 (búsquedas sin resultado para el proveedor), ambos ✅ finalizados el 11-12; Sebastián, KAN-226, KAN-242 (health-check de disponibilidad), KAN-243 (plan del proveedor, requiere decisión) y KAN-244 (escaneo de seguridad). Implementado el 11-12, en `dev-smy` y pendiente de desplegar ([detalle](EPICA-KAN-88-plataforma.md#implementado-el-11-12)): KAN-233 (el comprador elige Webpay o PayPal), KAN-234 (correo real y plantillas, migración `0007`), KAN-235 (tareas programadas desde el admin, migración `0008`) y KAN-236 (lista de precios con IA), y en su propia rama KAN-259 (el proveedor nuevo entra en revisión a subir sus documentos y el admin los abre con permisos para aprobarlo). Después de la presentación: KAN-231 (precios por presentación y por volumen), **NO iniciar: requiere decisión** ([decisión abierta 20](../decisiones/DECISIONES-ABIERTAS.md#20-precios-por-presentación-y-por-volumen-kan-231)), y KAN-232 (documentos tributarios por proveedor), **⚠ NO iniciar: requiere decisión y contador** ([decisión abierta 21](../decisiones/DECISIONES-ABIERTAS.md#21-documentos-tributarios-por-proveedor-kan-232)) |
| KAN-170 | Documentación de la evaluación 2 (Fase 2) | Equipo | 26, todos finalizados | ✅ Entregables de la Fase 2; sin archivo de épica |
| KAN-202 | Modelo de negocio y planificación (feedback de Fase 2) | Equipo | 5: 1 finalizado, 1 en revisión, 2 en curso y 1 por hacer | 🔄 Gantt (KAN-207) finalizada; proyección de ganancias (KAN-205) en revisión; cómo gana dinero (KAN-204) y Canvas (KAN-219) en curso; predicción por kiosco (KAN-206) por hacer. Documentos en [../negocio/](../negocio/README.md) |
| KAN-203 | Documentación y presentación de Fase 3 | Equipo | 7: 1 finalizado, 1 en revisión, 4 en curso y 1 por hacer | 🔄 Matriz de evidencias (KAN-208) finalizada; informe ajustado (KAN-209) en revisión; presentación (KAN-210), docs al día (KAN-211) y actas 010 y 011 en curso; acta 012 por hacer. Entregables en `Fase 3/`, evidencias en [../evidencias/](../evidencias/README.md) |

Leyenda: ✅ listo · 🔄 en curso o parcial · ⏳ pendiente.

## Carta Gantt (KAN-207)

Planificación del proyecto completo: Fase 1 y Fase 2 con lo realizado
(fechado con git y [../cambios/](../cambios/README.md)), y Fase 3 con lo
planificado en Jira hasta la presentación del 12-12-2026, con hitos.
Actualizada al 2026-12-10: incluye la incorporación de proveedores (KAN-227
a KAN-230), KAN-226 (después de la presentación) y los estados de Jira de ese
día.

| Archivo | Para qué |
|---|---|
| [GANTT-COTIZAPP.xlsx](GANTT-COTIZAPP.xlsx) | **Fuente editable.** Hoja `Tareas` con fechas, estado y fuente de cada fila, más dos Gantt que se dibujan solas desde ella: una por semana (todo el proyecto) y otra por día (Fase 3). |
| [GANTT-COTIZAPP.png](GANTT-COTIZAPP.png) | Imagen para el informe y la presentación. |
| [GANTT-COTIZAPP.pdf](GANTT-COTIZAPP.pdf) | La misma Gantt en PDF. |
| [generar_gantt.py](generar_gantt.py) | Dibuja la imagen y el PDF desde la hoja `Tareas` del Excel (instrucciones en su encabezado). |

La imagen y el PDF **no se actualizan solos**: si cambian las fechas o los
estados en el Excel, hay que correr `generar_gantt.py` y volver a exportarlos
con Chrome. Los conteos de tickets y commits del encabezado están arriba del
script y se cambian a mano.

Estado **En revisión** = listo pero sin cerrar: falta la revisión del equipo
(documentos) o el merge del PR (código). Es el mismo estado de Jira; hasta el
2026-12-09 la Gantt lo llamaba "Entregado".

## Numeración

El export del backlog ([../jira/](../jira/README.md)) usa IDs propios
(`E1`…`E4`, `S001`…`S081`). En Jira las épicas son KAN-85 a KAN-88 y cada
historia es **`S` + 88**: `S037` → KAN-125, `S070` → KAN-158, `S081` →
KAN-169.

Las decisiones que cruzan varias épicas viven en
[../decisiones/](../decisiones/README.md), no acá.
