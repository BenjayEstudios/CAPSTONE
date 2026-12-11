# Carga de la lista de precios con IA

**Fecha:** 2026-12-11 · **Épica:** KAN-88 · **Ticket:** KAN-236 (incorporación de proveedores, sigue a KAN-227)

## Qué cambió

El proveedor sube su lista de precios **como la tiene**: una foto, un PDF o
un `.txt`/`.csv`, o pega el texto. Un modelo de IA la lee, el backend asocia
cada fila a un producto del catálogo maestro y la pasa por **la misma
importación de ofertas de KAN-227**, con su simulación. El proveedor revisa
fila a fila, desmarca lo que no quiera y aplica. Es la "carga asistida" de
[INCORPORACION-DE-PROVEEDORES](../negocio/INCORPORACION-DE-PROVEEDORES.md)
hecha por el propio proveedor, sin plantilla.

| Pieza | Cómo |
|---|---|
| Puerto | `ExtractorListaPrecios` en `domain/services/extractor-lista-precios.ts`: recibe la imagen, el PDF o el texto y devuelve filas `{ nombre, marca, formato, precioCaja, unidadesPorCaja, cajasDisponibles, sku, ean, confianza, nota }`. Solo lanza `ErrorExtractorLista` |
| Adaptador real | `ExtractorListaPreciosClaude` (infrastructure/src/ia) con el SDK oficial `@anthropic-ai/sdk`: una llamada a Messages; imagen y PDF como bloques de visión (base64), texto como documento de texto plano; **salida estructurada** con JSON Schema (`output_config.format`) y validación con Zod; respaldo del servidor ante un rechazo por política (`fallbacks: "default"`); timeout de 55 s sin reintentos; prompt de sistema que trata el archivo como **datos, nunca instrucciones** |
| Adaptador falso | `ExtractorListaPreciosFalso`: determinista y sin red. Lee texto de verdad (separadores `\|`, `;`, tabulador o coma; reconoce EAN y SKU por su forma) y para fotos y PDF devuelve siempre la lista de ejemplo de Los Andes. `IA_EXTRACTOR=falso`, prohibido en producción |
| Asociación | `asociar-producto-lista.ts`: por EAN y luego SKU (confianza alta); si no, nombre + marca con el FULLTEXT del catálogo (`ProductoRepository.buscarCandidatos`, cualquiera de las palabras) y un puntaje propio: nombre 60 %, marca 25 %, formato 15 %. Alta ≥ 0,8, media ≥ 0,6, baja ≥ 0,4; menos, "no encontrado". Si el segundo candidato queda a menos de 0,05, baja un nivel. Solo productos publicados |
| Mismas reglas | Las filas asociadas se convierten en una planilla (`sku` del producto, precio, unidades y cajas si vinieron) y pasan por `importarOfertas` de KAN-227 **sin cambios de reglas**: tope de precio por unidad, empresa activa, producto publicado, repetidos en el archivo, historial. Solo cambia el motivo del historial: "Carga de lista de precios con IA". Una fila sin stock no borra el cupo que ya tenía la oferta |
| Aplicar | El panel reenvía las filas marcadas con su producto (`{ filas }`): aplicar **no vuelve a llamar a la IA**, así no cuesta de nuevo y la lectura no cambia entre la simulación y la aplicación. Esas filas vuelven a pasar por todas las reglas |
| Privacidad | El archivo se lee en memoria y no se guarda ni se escribe en logs |
| Ecommerce | En "Mis productos", junto a "Importar desde Excel", **Cargar lista con IA**: subir archivo o pegar texto → **Leer y simular** → tabla con lo que leyó la IA, el producto del catálogo, la confianza con color (alta teal, media crema, baja salmón), el resultado y el detalle; casillas para desmarcar (las de confianza baja empiezan desmarcadas) → **Aplicar N filas** |

## API

- **Nuevo** `POST /ofertas/importar-ia?simular=true|false` (`requireAuth` +
  `publicar_precio_stock`, el mismo guard de `/ofertas/importar`). Entradas:
  - multipart con `archivo` (JPG, PNG, PDF, `.txt` o `.csv`, hasta 5 MB; el
    tipo se decide por los bytes, no por el nombre) o el campo `texto`;
  - JSON `{ "texto": "..." }` (hasta 60.000 caracteres);
  - JSON `{ "filas": [{ "fila", "productoId", "extraida", "confianza" }] }`:
    filas ya confirmadas, sin IA.

  Ejemplo:

  ```bash
  curl -X POST "http://localhost:8000/ofertas/importar-ia?simular=true" \
    -H "Authorization: Bearer $TOKEN" -F "archivo=@lista-precios-ejemplo.png"
  ```

  Respuesta (como la de la importación por Excel, más lo extraído, el producto
  asociado y la confianza de cada fila):

  ```json
  {
    "simulacion": true, "totalFilas": 6, "modelo": "claude-opus-5-5",
    "resumen": { "creadas": 2, "actualizadas": 3, "sinCambios": 0, "errores": 0, "noEncontradas": 1 },
    "filas": [
      { "fila": 1, "sku": "ACE-0001", "ean": null, "producto": "Aceite vegetal maravilla", "accion": "actualizar", "ofertaId": 1,
        "estado": "publicada", "cambios": ["precio $49.960 -> $48.960", "cajas 40 -> 35"],
        "extraida": { "nombre": "Aceite vegetal maravilla", "marca": "Belmont", "formato": "Bidón 5 L", "precioCaja": 48960,
                      "unidadesPorCaja": 4, "cajasDisponibles": 35, "sku": null, "ean": null, "confianza": "alta", "nota": null },
        "productoAsociado": { "id": 1, "sku": "ACE-0001", "ean": null, "nombre": "Aceite vegetal maravilla", "marca": "Belmont", "formato": "Bidón 5 L" },
        "asociacion": { "via": "nombre", "confianza": "alta" }, "confianza": "alta" },
      { "fila": 6, "sku": null, "ean": null, "accion": "no_encontrado",
        "error": { "codigo": "PRODUCTO_NO_ENCONTRADO", "mensaje": "No se encontro un producto parecido en el catalogo de Cotizapp" },
        "extraida": { "nombre": "Salsa de soya", "marca": "Kikkoman", "...": "..." },
        "productoAsociado": null, "asociacion": null, "confianza": null }
    ]
  }
  ```

  `confianza` es la menor entre la de lectura (`extraida.confianza`) y la de
  asociación. `asociacion.via`: `ean`, `sku`, `nombre` o `confirmada`.

- Errores de toda la carga: `503 IA_NO_CONFIGURADA` ("La carga con IA no esta
  configurada en este entorno") sin `ANTHROPIC_API_KEY`; `400
  ARCHIVO_REQUERIDO`, `ARCHIVO_INVALIDO`, `ARCHIVO_VACIO`; `413
  ARCHIVO_DEMASIADO_GRANDE`, `LISTA_DEMASIADO_LARGA`; `422 LISTA_SIN_FILAS`,
  `IA_RECHAZO`, `IA_RESPUESTA_INVALIDA`; `502 IA_NO_DISPONIBLE` (timeout,
  clave inválida, sobrecarga); `429 RATE_LIMIT` pasado el límite por usuario.
- **Cambiado (interno):** `importarOfertas` acepta `opciones.motivo` (por
  defecto el de Excel). `ProductoRepository` suma `buscarCandidatos`.

## Variables

| Variable | Default | Qué hace |
|---|---|---|
| `ANTHROPIC_API_KEY` | vacía | Sin ella la carga con IA queda apagada (503) |
| `IA_EXTRACTOR` | `claude` | `falso` = extractor de prueba, solo fuera de producción |
| `IA_MODELO` | `claude-opus-5-5` | Modelo de la API |
| `IA_TIMEOUT_MS` | `55000` | Bajo los 60 s con que Nginx corta |
| `IA_RATE_LIMIT_MAX` / `IA_RATE_LIMIT_WINDOW_SEC` | `10` / `600` | Lecturas con IA por usuario en la ventana (aplicar filas confirmadas no cuenta) |

`infra/docker-compose.prod.yml` pasa `ANTHROPIC_API_KEY` e `IA_MODELO` desde
`infra/.env`, vacías por defecto. Configuración, costo y demo en
[IA-LISTA-DE-PRECIOS.md](../desarrollo/IA-LISTA-DE-PRECIOS.md).

## Por qué

- **Por qué IA y no OCR + reglas:** las listas reales mezclan formatos
  (precio por unidad o por caja, "x12", columnas sin título). Un modelo con
  visión las lee con un prompt, y la salida estructurada garantiza el JSON.
- **Por qué pasar por la importación de KAN-227:** las reglas de las ofertas
  viven en un solo lugar (`ofertas.use-cases.ts`). La IA solo produce una
  planilla; nada de lo que lea puede saltarse el tope de precio ni tocar
  ofertas de otro proveedor.
- **Por qué reenviar las filas al aplicar:** cada lectura cuesta y no es
  determinista. Lo que el proveedor revisó es exactamente lo que se aplica.
- **Por qué Claude Opus 5.5 por defecto:** es el modelo recomendado por la guía
  del SDK de Anthropic para uso general, con visión y PDF. Se cambia con
  `IA_MODELO` sin tocar código.
- **Sin migración:** no hay tablas nuevas; el archivo no se guarda.

## Archivos

- `packages/domain/src/services/extractor-lista-precios.ts`,
  `dtos/importar-ofertas-ia.dto.ts`, `repositories/producto.repository.ts`.
- `packages/application/src/use-cases/importar-ofertas-ia.use-case.ts` (+ test),
  `asociar-producto-lista.ts`, `importar-ofertas.use-case.ts` (motivo).
- `packages/infrastructure/src/ia/` (adaptador real, falso y sus tests),
  `repositories/producto.repository.ts` y `catalogo.repository.ts`
  (`buscarCandidatos`), `test/producto-candidatos.repository.test.ts`,
  dependencia `@anthropic-ai/sdk` 1.18.
- `apps/backend/src/routes/ofertas/importar-ia.ts` (+ test), `lib/ia.ts`,
  `config/env.ts` (+ test), `server/app.ts`, `types/fastify.d.ts`.
- `apps/ecommerce/src/app/features/proveedor/cargar-lista-ia.component.*`
  (+ spec), `productos.component.*`, `core/proveedor/ofertas-proveedor.service.ts`.
- `infra/docker-compose.prod.yml`, `infra/.env.example`.
