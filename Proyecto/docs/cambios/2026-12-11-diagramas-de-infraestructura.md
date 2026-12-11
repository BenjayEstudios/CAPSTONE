# Diagramas de la infraestructura actual, la objetivo y el CI/CD

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Ticket:** KAN-211

## Por qué

Samuel explica la infraestructura en la presentación del 12-12 y necesitaba
diagramas al estilo de las arquitecturas de referencia, pero con
DigitalOcean. La diapositiva de infraestructura tenía un diagrama del
servidor de QA y otro del CI/CD, y ninguno de la infraestructura objetivo de
[INFRA-OBJETIVO.md](../arquitectura/INFRA-OBJETIVO.md).

## Qué cambió

Tres diagramas en `docs/arquitectura/diagramas/`, en SVG y PNG de
1920×1080 (16:9). Cada uno tiene:

- íconos propios dibujados en SVG, sin íconos oficiales de proveedores;
- una etiqueta y una línea de detalle por servicio;
- cajas de agrupación;
- flechas numeradas que no se cruzan, y una leyenda.

Los colores siguen una regla: azul `#0069FF` para DigitalOcean, verde
azulado para los servicios externos y gris para el CI/CD.

| Diagrama | Contenido |
|---|---|
| `infra-actual-qa` | Usuarios → DuckDNS → droplet `cotizapp-dev` (NYC1, 1 vCPU, 1 GB, US$6/mes, ufw 22/80/443) con Docker Compose: nginx 1.30 (TLS; sirve las webs y pasa `/api/` y `/pagos/`), backend Fastify en Node 22, MySQL 8.4 con volumen y certbot. Redis en línea punteada (KAN-237, apagado). El cron de `deploy`: respaldo 03:30 UTC, `vigilar.sh` cada 5 minutos sin webhook en QA, y los jobs. Servicios externos: Webpay de integración, PayPal sandbox, Brevo `:2525` y Anthropic. CI/CD: GitHub → Actions → GHCR → SSH → `desplegar.sh` |
| `infra-objetivo` | Usuarios → Cloudflare (DNS, WAF, TLS) → Static Sites con CDN y backend en App Platform (mínimo 2 y máximo N instancias, worker, secretos cifrados). En una VPC privada, MySQL administrado con nodo de reserva y Valkey (Redis). Spaces con CDN, DO Monitoring, observabilidad externa y CI/CD con aprobación manual en GitHub Environments |
| `cicd-flujo` | Los tres jobs en paralelo de `ci.yml`; el merge a `dev` con build por SHA, GHCR, SSH y los pasos de `desplegar.sh`; y el rollback por `workflow_dispatch` |

Se agregó el índice `diagramas/README.md`, que explica cómo regenerarlos
con `generar.py`. Se enlazaron desde `INFRA-OBJETIVO.md` y desde el índice
de `arquitectura/`.

La copia de trabajo, con los PNG 2x de 3840×2160 que Samuel pega en la
presentación, está fuera del repo, en `cotizapp-demo/diagramas/`. La
presentación no se tocó.

## Decisiones del dibujo

- **Spaces queda fuera de la VPC.** Es almacenamiento de objetos con
  endpoint propio y CDN, no un recurso dentro de una red privada.
- **El CI dibuja los tres jobs en paralelo.** Es lo que hace `ci.yml`.
  Flutter va en línea punteada porque solo corre si cambió la app.
- **La región del objetivo se dejó en NYC1,** la misma de hoy. Todavía no
  hay una decisión.

## Cómo se verificó

- Los datos del droplet, los servicios del compose, las rutas de nginx,
  las imágenes base, el cron y los workflows se revisaron en `infra/` y
  `.github/workflows/`.
- Los tres SVG son XML válido.
- Cada PNG se revisó a 1x y al menos una zona a 2x. Se corrigieron flechas
  que pasaban sobre textos (la 4 y la 6 del actual; la 2, la 3 y la 7 del
  objetivo) y el carril del CI, que antes mostraba los jobs en secuencia.

## Archivos

- `Proyecto/docs/arquitectura/diagramas/`: `README.md`, `generar.py`, y los
  `.svg` y `.png` de `infra-actual-qa`, `infra-objetivo` y `cicd-flujo`
- `Proyecto/docs/arquitectura/README.md` e `INFRA-OBJETIVO.md`
- `Proyecto/docs/cambios/2026-12-11-diagramas-de-infraestructura.md` y
  `cambios/README.md`
