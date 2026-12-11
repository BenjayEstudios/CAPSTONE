# Diagramas de infraestructura

Diagramas al estilo de las arquitecturas de referencia: íconos con su
etiqueta, cajas de agrupación, flechas numeradas y una leyenda. Los íconos
son propios, dibujados en SVG; no se usan los oficiales de ningún proveedor.
Formato 16:9 (1920×1080) para pegar en una presentación.

| Diagrama | Qué muestra | Archivos |
|---|---|---|
| Infraestructura actual (QA) | El droplet `cotizapp-dev` (NYC1, 1 GB) con Docker Compose, el cron, los servicios externos y el CI/CD que despliega | [SVG](infra-actual-qa.svg) · [PNG](infra-actual-qa.png) |
| Infraestructura objetivo (producción) | El plan de [INFRA-OBJETIVO.md](../INFRA-OBJETIVO.md) | [SVG](infra-objetivo.svg) · [PNG](infra-objetivo.png) |
| CI/CD hoy | Qué corre en cada push y PR, en el merge a `dev` y en un rollback | [SVG](cicd-flujo.svg) · [PNG](cicd-flujo.png) |

La infraestructura objetivo incluye:

- Cloudflare delante;
- los frontends como Static Sites;
- el backend en App Platform con autoscaling (mínimo 2 instancias, máximo N) y un worker;
- MySQL y Valkey administrados en una VPC privada;
- Spaces;
- la observabilidad;
- el CI/CD con aprobación manual.

**Spaces no está dentro de la VPC:** es almacenamiento de objetos con su
propio endpoint y CDN, así que el diagrama lo deja fuera de la caja de la
VPC.

Los datos de la infraestructura actual se verificaron el 2026-12-11 en
`infra/` y `.github/workflows/`. La infraestructura objetivo es un plan, no
algo implementado.

## Regenerar

`generar.py` dibuja los tres diagramas con Python, sin dependencias, y los
exporta a PNG con Chrome headless. Escribe en la carpeta que recibe como
argumento:

- los `.svg`;
- los `.png` de 1920×1080;
- los `@2x.png` de 3840×2160.

```bash
python3 docs/arquitectura/diagramas/generar.py /tmp/diagramas
```

En el repo solo se guardan los SVG y los PNG 1x. La copia de trabajo, con
los PNG 2x para la presentación, está fuera del repo, en
`cotizapp-demo/diagramas/`. Después de regenerar, mira cada PNG antes de
copiarlo: el layout está fijado a mano, y un texto más largo puede quedar
encima de una flecha.
