# Acta — reunión de modelo de negocio (2026-12-07)

**Épica:** KAN-202 (KAN-204, KAN-205, KAN-206) · **Duración:** 55 min ·
**Asistentes:** Samuel Alarcón, Benjamín González, Sebastián Ramírez

**Objetivo:** cerrar las decisiones que el profesor marcó en la evaluación de
Fase 2 ("explicar claramente cómo gana dinero", dicho dos veces) para escribir
el modelo de negocio y la proyección antes de la presentación del
**sábado 12-12-2026**.

**Cómo se trabajó:**

- **Pauta:** las opciones y los datos de partida están en
  [AGENDA-REUNION-2026-12-07.md](AGENDA-REUNION-2026-12-07.md).
- **Registro:** el equipo marcó cada decisión en una página interactiva
  (artifact "Reunión modelo de negocio"), y este archivo es la copia que queda
  en el repo como evidencia.
- **Apoyo:** se comparó el modelo con el de Mercado Libre, capa por capa
  (artifact "Mercado Libre y Cotizapp").

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Segmento | Almacenes, minimarkets y kioscos, en la RM. Paga el proveedor. |
| Comisión | 8 % + IVA sobre el subtotal del proveedor, igual para todos, con 6 meses sin comisión al lanzar |
| Otras fuentes | Plan premium para proveedores, $29.990 + IVA al mes. El resto queda como crecimiento futuro. |
| Webpay | La absorbe Cotizapp |
| Comprador | Gratis |
| Blue Express | Integración preparada vía Envíame, sin margen en la proyección base |
| Predicción | Las tres variantes, pagadas por el proveedor dentro del plan premium; gratis para el kiosco |
| Regla de los $1.000 | Alerta al proveedor, con umbral = el mayor entre $1.000 y 5 % |
| Precio por mayor | Precio por caja, mostrando también el precio por unidad |

Comparación de apoyo: el modelo de Mercado Libre, revisado capa por capa
(artifact "Mercado Libre y Cotizapp"). El núcleo de Cotizapp no cambia, porque
los dos cobran al vendedor un % de la venta.

## Quedó abierto

- **Alcance por actor:** qué obtiene el comprador, el proveedor básico y el
  proveedor premium. ¿El premium también es gratis los primeros 6 meses, o
  solo la comisión?
- **Fuga de clientes:** se proponen dos medidas.
  - Comisión menor o cero sobre los clientes que el propio proveedor invita,
    como hace Faire.
  - Descuentos por comprar dentro del sistema, idea del equipo.
- **Membresía del comprador** (cashback, envío gratis): queda como idea
  futura.
- **Propuestas de la comparación con Mercado Libre:**
  - un cargo mínimo para órdenes chicas;
  - una publicación destacada con más visibilidad.
- **Responsables y fechas de KAN-204, 205 y 206, y quién presenta:** no se
  registraron en la página.
- **Tarifa vigente de Webpay:** confirmar en publico.transbank.cl/tarifas si
  es 2,29 / 1,49 % o 2,35 / 1,75 %.

## Detalle y motivo por tema

### 2. Segmentos de cliente

✅ **Decisión:**

- **Comprador:** almacenes, minimarkets y kioscos (opción A).
- **Geografía:** solo la Región Metropolitana (opción A).
- **Matiz del equipo:** el cliente que paga es el **proveedor**. Cotizapp se
  le "vende" a la distribuidora como canal para que su catálogo se vea, y los
  minimarkets y pymes ganan variedad para elegir. El comprador es el segmento
  que se atrae, no el que paga.

### 3. Fuentes de ingreso y cuánto

✅ **Decisión:**

- **Comisión:** 8 % sobre el subtotal de cada proveedor, igual para todos
  (opciones B y C).
- **Lanzamiento:** los proveedores usan el sistema **6 meses sin comisión**,
  para que se familiaricen con él y se vuelva parte de su operación.
- **Fuente adicional en la proyección base:** solo el **plan premium para
  proveedores**, a **$29.990 + IVA al mes**. Destacados, cargo al comprador,
  margen de despacho y financiamiento quedan como crecimiento futuro.

**Riesgo que levantó el equipo, la fuga de clientes:** un minimarket que ya
conoce a un proveedor podría contactarlo "por debajo" para comprarle sin la
comisión. Para evitarlo hay que darle al comprador razones para quedarse:

- descuentos por comprar dentro del sistema;
- la seguridad de que el pedido tendrá respuesta;
- no tener que gestionar el proceso engorroso de cotizar y comprar.

### 4. Quién paga qué

✅ **Decisión:**

- **Comisión de Webpay:** la absorbe Cotizapp (opción A), con el mensaje "una
  sola comisión, todo incluido".
- **IVA:** la comisión es **8 % + IVA** y se factura al proveedor (opción A).
- **Comprador:** usa la plataforma gratis y paga solo productos y despacho
  (opción A).
- **Idea del equipo para el futuro, fuera de la proyección base:** una
  membresía opcional para el comprador, con cashback y envío gratis, al estilo
  de Meli+.

### 5. Rol de Blue Express

✅ **Decisión:**

- **Rol:** integración preparada vía Envíame (opción D). Es un adaptador de
  courier en el backend, con implementación simulada, listo para conectarse
  cuando haya contrato.
- **Margen sobre el despacho:** $0 en la proyección base (opción A). Es un
  ingreso futuro, cuando haya volumen.
- **Motivo:** el equipo desconfía de Blue Express como courier principal
  porque no cumple lo que el negocio necesita:
  - no lleva refrigerados ni perecibles;
  - llega hasta 120 kg y no mueve pallets;
  - pediría unos 1.000 envíos al mes (sin confirmar).

### 6. "Predicción de precios por kiosco"

✅ **Decisión:**

- **Qué se predice:** las tres cosas.
  - Para el kiosco: si conviene comprar ahora o esperar.
  - Para el proveedor: el precio competitivo y la demanda por comuna.
  - Para el kiosco: la reposición sugerida.
- **Quién paga:** el **proveedor, dentro del plan premium**. El kiosco recibe
  sus alertas gratis (opción A).

**Duda que levantó el equipo:** qué alcance tiene cada actor en el sistema.
Se entendió que el proveedor accede a la analítica con el plan premium, gratis
durante los primeros 6 meses, pero no quedó claro qué obtiene el comprador.
Se responde con una tabla de alcance por actor en `MODELO-DE-NEGOCIO.md`, y
el equipo la valida.

### 7. Regla de los $1.000

✅ **Decisión:**

- **Acción:** se avisa con una **alerta al proveedor**, en el panel y en
  mobile (opción A).
- **Umbral:** el **mayor entre $1.000 y 5 %** sobre la oferta más barata del
  mismo producto (opción C).

### 8. Qué es el "precio por mayor"

✅ **Decisión:** el precio de la oferta es el **precio por caja**, el formato
mayorista (opción A). La app muestra además el precio por unidad calculado. Los
tramos por volumen no entran.
