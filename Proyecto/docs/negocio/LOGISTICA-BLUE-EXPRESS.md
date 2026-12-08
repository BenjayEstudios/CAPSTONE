# Blue Express y la logística de Cotizapp

**Tickets:** KAN-204 (rol en el modelo de negocio) y KAN-215 (integración) ·
**Decidido en:** [reunión del 2026-12-07](ACTA-REUNION-2026-12-07.md)

El profesor pidió en Fase 2 "integración con Blue Express". Este documento
cuenta lo que se averiguó, lo que decidió el equipo y cómo entra Blue Express
en el modelo.

## Lo que se averiguó (2026-12-07)

| Pregunta | Respuesta | Fuente |
|---|---|---|
| ¿Tiene API pública? | **No.** No hay portal de desarrolladores. Blue dice que integra "de manera personalizada o a través de plugins/API", y entrega las credenciales con contrato de empresa. | [blue.cl/businesses](https://www.blue.cl/en/businesses/), [plugin de WooCommerce](https://wordpress.org/plugins/bluex-for-woocommerce/) |
| ¿Ambiente de pruebas? | **No hay uno público.** | — |
| ¿Qué hacen los plugins oficiales? | La app de Shopify genera etiquetas, cotiza en el checkout, hace seguimiento y gestiona devoluciones, "sin costos de activación ni montos mínimos". | [Shopify App Store](https://apps.shopify.com/blueexpress-app?locale=es) |
| ¿Volumen mínimo? | El formulario de empresas pediría unos 1.000 envíos al mes ⚠ (extracto del buscador, sin confirmar). | [blue.cl, preguntas frecuentes](https://www.blue.cl/en/frequent-questions/) |
| ¿Lleva refrigerados o perecibles? | **No.** Sus términos dicen que no tiene un programa especial para perecibles ni refrigerados. | [blue.cl](https://www.blue.cl/?p=7026) |
| ¿Peso y formato? | Servicio express de 0 a 120 kg; no se encontró servicio de pallets. | [blue.cl/businesses](https://www.blue.cl/en/businesses/) |
| ¿Quién es el dueño? | Copec, que compró el 100 % en 2022. | [Diario Financiero](https://df.cl/empresas/industria/copec-concreta-la-compra-de-blue-express-y-revela-el-monto-que-pago-por) |
| ¿Hay alternativa con API abierta? | **Envíame**, un agregador de couriers. Tiene API v2/v3 documentada con ambiente *stage*, cotización, creación de envíos, etiquetas, seguimiento, retiros y webhooks, y un modo marketplace. Blue Express figura como carrier "BLX". | [docs.enviame.io](https://docs.enviame.io/en/docs/v2) |

**Conclusión:** un proyecto estudiantil no puede conectarse directo a Blue
Express. Además, Blue no sirve para la parte refrigerada del catálogo.

## Lo que decidió el equipo

- **Rol:** una **integración preparada vía Envíame**. Es un adaptador de
  courier en el backend, con implementación simulada, armado sobre la forma de
  la API de Envíame, y queda listo para conectarse con credenciales reales
  cuando haya contrato.
- **Margen sobre el despacho:** **$0 en la proyección base.** Es un ingreso
  futuro, cuando haya volumen para negociar tarifa.
- **Motivo:** el equipo desconfía de Blue Express como courier principal,
  porque no cumple tres requisitos del negocio:
  - no lleva refrigerados ni perecibles;
  - llega hasta 120 kg y no mueve pallets;
  - pediría un volumen mínimo de envíos al mes.

## Cómo entra en el modelo

- **Hoy:** cada proveedor despacha con su flota, su tarifa, su plazo y su
  monto para despacho gratis. No cambia.
- **Con la integración:** un proveedor sin flota propia podría cotizar y crear
  el envío desde su panel, para productos **no perecibles** y despachos a
  **regiones**. El costo lo paga el proveedor o se lo traspasa al comprador
  como costo de despacho, igual que hoy.
- **A futuro:** con volumen, Cotizapp negocia una tarifa con el courier y
  cobra un margen por envío. Es la capa logística que Mercado Libre explota
  con Mercado Envíos, sin copiarle el subsidio de envíos, que le bajó el
  margen operacional de 12,7 % a 11,1 % en 2025
  ([10-K, SEC](https://www.sec.gov/Archives/edgar/data/1099590/000109959026000006/meli-20251231.htm)).

## Qué significa para KAN-215

El ticket "Blue Express: cotización y seguimiento de despachos" se entrega
como **un puerto `Courier` en `domain`**, con dos adaptadores en
`infrastructure`:

- uno **simulado**, que se usa en la demo;
- otro sobre **Envíame**, que se activa con credenciales.

Es el mismo patrón que la pasarela de pago (`PasarelaPago`). Para la comisión
evaluadora, se presenta como "integración lista para conectar", **sin decir
que hay conexión real con Blue Express.**

**Por confirmar:**

- si el ambiente *stage* de Envíame permite usar BLX sin contrato con Blue;
- los precios de los planes de Envíame.
