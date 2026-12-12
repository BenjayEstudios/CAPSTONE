# Desarrollo

Lo que hace falta para trabajar en el proyecto y no se deduce del código:
cuentas de prueba, datos sembrados, comandos que se usan poco y se olvidan.

| Archivo | Qué contiene |
|---|---|
| [AGENTES.md](AGENTES.md) | Cómo trabajan en paralelo los agentes de Claude Code: un agente por módulo (definiciones en `.claude/agents/`), solo el agente git escribe en git, reglas comunes e informe al terminar. |
| [CUENTAS-DE-PRUEBA.md](CUENTAS-DE-PRUEBA.md) | Usuarios del seed, para qué sirve cada uno y qué datos de demo hay |
| [OPERAR-LA-BASE.md](OPERAR-LA-BASE.md) | Migraciones, seed, particiones mensuales, tests de repositorios y lo que no hay que hacer |
| [DEMO-12-12.md](DEMO-12-12.md) | Demo de la presentación final (KAN-225): recorrido por rol con las cuentas (incluida la incorporación de proveedores: importar ofertas en simulación, Integraciones, Inventario y Ofertas en la app), datos que deben existir en QA; el checklist previo está en DEMO-12-12-CHECKLIST-QA.md |
| [DEMO-12-12-CHECKLIST-QA.md](DEMO-12-12-CHECKLIST-QA.md) | Checklist de verificación previa en QA para la demo del 12-12 (KAN-225): lo verificado el 10-12 y lo que falta, incluida la integración del 11-12 (migraciones `0007` y `0008`) |
| [CARGAR-SECRETOS-QA.md](CARGAR-SECRETOS-QA.md) | Cargar en el droplet de QA los secretos de correo, PayPal, IA, Redis y el aviso de vigilancia con `infra/deploy/cargar-secretos.sh`, sin que pasen por nadie más; orden después del deploy y cómo volver atrás |
| [PAYPAL-EN-QA.md](PAYPAL-EN-QA.md) | Activar PayPal junto a Webpay en QA (KAN-233): credenciales del sandbox de PayPal, cuenta de comprador sandbox, variables de `infra/.env` del droplet, verificación y cómo volver atrás |
| [DEMO-12-12-PLAN-B-LOCAL.md](DEMO-12-12-PLAN-B-LOCAL.md) | Plan B de la demo: el mismo recorrido en local con Docker, qué no funciona tal como está y cómo preparar la base el día antes |
| [CORREO.md](CORREO.md) | Correo real en QA (KAN-234): Brevo o Gmail paso a paso, variables de `infra/.env`, puertos SMTP bloqueados en el droplet, `MAIL_REDIRIGIR_A`, cómo probar con "Enviar correo de prueba" y resumen del diseño de los correos |
| [CORREO-DISENO.md](CORREO-DISENO.md) | Diseño de los correos: marco común, cuerpo editable como HTML parcial, variables y bloques de cada correo, criterios para Gmail/Outlook/Apple Mail y cómo renderizar muestras |
| [METABASE.md](METABASE.md) | BI con Metabase (KAN-221): levantarlo en local con el perfil `bi`, usuario MySQL de solo lectura, base con los datos de la demo y el tablero **Cotizapp · BI** armado con `DataBase/bi/armar-tableros.py` (ventas, embudo, comunas, búsquedas sin resultado) |
| [FOTOS-DE-PRODUCTOS.md](FOTOS-DE-PRODUCTOS.md) | Script `fotos:off`: fotos de productos sin imagen desde Open Food Facts, revisión humana, subida por la API y licencia CC BY-SA |
| [ATAJOS-DE-TERMINAL.md](ATAJOS-DE-TERMINAL.md) | Funciones de bash para levantar el emulador, correr la app mobile y el backend (`mobile-demo`, `backend-cotizapp`, ...) |
| [API-PARA-PROVEEDORES.md](API-PARA-PROVEEDORES.md) | API de integración para proveedores (KAN-228): obtener el token, endpoints `/integracion/v1` con curl, webhook `venta.pagada` (firma HMAC con ejemplo en Node, reintentos), límites y operación del `job:webhooks` |
| [API-ORDENES-PROVEEDOR.md](API-ORDENES-PROVEEDOR.md) | Órdenes de venta del proveedor (2026-12-12): filtros de `GET /proveedor/ventas`, resumen para el badge y el aviso de nueva orden, detalle de un pedido, anulación de productos con reembolso y correo al comprador por cambio de estado. Lo usan la web y la app |
| [IA-LISTA-DE-PRECIOS.md](IA-LISTA-DE-PRECIOS.md) | Carga de la lista de precios con IA (KAN-236): configurar `ANTHROPIC_API_KEY` en local y en el droplet, costo por lista, privacidad (el archivo no se guarda) y cómo mostrarlo en la demo, con o sin clave |
| [NOMINA-DE-PAGO.md](NOMINA-DE-PAGO.md) | Excel de nómina de pago de cada corrida de liquidaciones (2026-12-12): dónde se descarga, envío a `LIQUIDACIONES_CORREO_BANCO`, columnas para el banco, datos bancarios del proveedor y cómo probarlo |
| [TAREAS-PROGRAMADAS.md](TAREAS-PROGRAMADAS.md) | Tareas programadas del backend (KAN-235): planificador con `SCHEDULER_ENABLED`, candado e historial, API del admin, scripts `job:*` y cómo activarlo en QA quitando del crontab del droplet las líneas de los jobs |
| [postman/](postman/README.md) | Colección de Postman con todos los endpoints del backend, login automático y tokens de comprador/proveedor para dev |
| [crud/](crud/README.md) | Guía para hacer un CRUD de punta a punta (tabla → domain → application → infrastructure → ruta Fastify → Angular), con `categoria` de ejemplo y las trampas actuales |

Lo que ya está en otro README no se repite acá:

- Levantar el entorno (Docker o local), hot-reload, agregar una feature,
  proteger una ruta → [README del proyecto](../../README.md).
- Despliegue, CI, operar el droplet, probar producción en local, permisos
  del compose → [infra/README.md](../../infra/README.md).
- Correr la app mobile y el recorrido de la demo →
  [apps/mobile/README.md](../../apps/mobile/README.md).
- Flujo de ramas → [README de la raíz del repo](../../../README.md).

No va acá la arquitectura ni el plan: eso vive en
[arquitectura/](../arquitectura/README.md) y [epicas/](../epicas/README.md).
