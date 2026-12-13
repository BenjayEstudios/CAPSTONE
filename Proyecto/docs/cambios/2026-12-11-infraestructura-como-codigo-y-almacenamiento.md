# Infraestructura como código y almacenamiento, explicados

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211

## Por qué

La presentación y el banco nunca explicaban qué parte de la infraestructura
está como código ni dónde se guardan los archivos. Son preguntas probables
de la comisión, y la respuesta tiene matices: hay código versionado, pero
no es IaC completa, y los documentos de los proveedores no se pueden
descargar desde la web.

## Lo que se verificó en el repo

- **Versionado como código:**
  - `infra/deploy/cloud-init.yml`: Docker, usuario `deploy`, ufw 22/80/443,
    swap, clon del repo, `.env` con secretos generados en el servidor y
    hardening;
  - `infra/docker-compose.prod.yml`;
  - `infra/nginx/`;
  - `.github/workflows/` y `desplegar.sh`;
  - los scripts de operación y el crontab;
  - `cargar-secretos.sh`.
- **Hecho a mano:**
  - el droplet `cotizapp-dev`, creado en el panel el 2026-11-20 con el
    cloud-init como *user-data*. Ese primer arranque falló por las tildes y
    los pasos se corrieron a mano;
  - el DNS de DuckDNS;
  - los secretos de GitHub.
- **Firewall:** no hay registro de un *Cloud Firewall* de DigitalOcean.
- **Almacenamiento:**
  - `STORAGE_DRIVER` solo acepta `local`;
  - el puerto `AlmacenArchivos` ya existe;
  - la URL guardada incluye `PUBLIC_BASE_URL`.
- **Corrección respecto de lo que se suponía:** en QA los documentos de los
  proveedores **no** son públicos. nginx solo sirve
  `/uploads/productos/*.jpg|png` y responde 404 al resto, igual que
  `/api/uploads/`. Pero tampoco hay un endpoint con permisos, así que no se
  pueden descargar desde la web. Solo en desarrollo local el backend los
  sirve sin autenticación.
- **Precio de Spaces:** US$5 al mes, con 250 GiB y 1 TiB de transferencia.
  Se leyó en la página pública de DigitalOcean el 2026-12-11.

## Qué cambió

- **`arquitectura/INFRA-COMO-CODIGO.md`, nuevo.** Incluye:
  - la tabla de qué está como código y cómo se aplica, y qué se hizo a
    mano;
  - cómo se levanta hoy un ambiente nuevo;
  - el objetivo: Terraform con el proveedor `digitalocean` (o el app spec
    de App Platform), con `plan` en cada PR y `apply` con aprobación, y una
    tabla de hoy frente al objetivo;
  - el almacenamiento de archivos: hoy, por qué no Spaces todavía, y el
    objetivo con dos buckets, URLs firmadas y su costo.
- **`arquitectura/INFRA-OBJETIVO.md`:** suma una sección corta,
  «Infraestructura como código», que enlaza al archivo nuevo. INFRA-OBJETIVO
  queda en 198 líneas, bajo el tope de ~200.
- **`arquitectura/README.md`:** nueva fila para el archivo.
- **`decisiones/DECISIONES-ABIERTAS.md`, decisión 19:** una nota con el
  estado al 11-12. No se reescribe el planteamiento.
- **Banco de preguntas:**
  - preguntas nuevas 71 b («¿Usan infraestructura como código?»), 71 c
    («¿Cómo levantarían un ambiente nuevo desde cero?») y 71 d («¿Dónde
    guardan las imágenes y los documentos, y por qué no en Spaces
    todavía?»), en la sección de infraestructura, sin renumerar el resto;
  - «Consejos para responder» pasa al inicio, después del índice. Así la
    última página no queda casi vacía: el PDF tiene 14 páginas, y la última
    llega a la mitad.
- **Presentación:**
  - nota de la diapositiva 8: «Toda esta infraestructura está como código
    en el repo… el objetivo es declararlos con Terraform». No cabía como
    punto en la diapositiva sin desbordar;
  - solo cambia `notesSlide8.xml`, y `validar.py` da 0 errores;
  - guion: 20:00 y 8 páginas.
- **Artifact «Infraestructura de Cotizapp»:** secciones nuevas
  «Infraestructura como código» y «Almacenamiento de archivos», con sus
  enlaces en la navegación.

## Archivos

- `Proyecto/docs/arquitectura/INFRA-COMO-CODIGO.md` (nuevo),
  `INFRA-OBJETIVO.md` y `README.md`
- `Proyecto/docs/decisiones/DECISIONES-ABIERTAS.md`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Proyecto/docs/cambios/2026-12-11-infraestructura-como-codigo-y-almacenamiento.md`
  y `cambios/README.md`
- Fuera del repo, en `cotizapp-demo/generadores-presentacion/`:
  `secciones_samuel.py`, `preguntas.py` y `spec.py`; y
  `cotizapp-demo/vista-previa-diapositivas/`
