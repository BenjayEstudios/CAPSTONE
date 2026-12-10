# Planes del proveedor

**Propuesta para discutir, no decidida.** Lo decidido el 07-12 es un solo
plan premium a $29.990 + IVA al mes, sobre la comisión de 8 % + IVA, y los
primeros 6 meses sin cobro (ver [MODELO-DE-NEGOCIO.md](MODELO-DE-NEGOCIO.md)).
Aquí se propone abrirlo en niveles, porque durante los 6 meses de gracia irán
apareciendo funciones que después serán pagadas.

## Propuesta de niveles

| Plan | Para quién | Qué incluye | Precio |
|---|---|---|---|
| **Básico** | Todo proveedor | Publicar ofertas con cupo, recibir pedidos y liquidación semanal, panel de ventas, "cómo se compara tu precio", alerta de los $1.000, importación de ofertas por Excel | Solo la comisión |
| **Premium** | Quien quiere decidir mejor | Lo anterior + analítica avanzada (vistas, clics, búsquedas sin resultado, demanda por comuna), predicción de precio y de demanda | $29.990 + IVA al mes (decidido) |
| **Empresa** | Quien tiene sistema o quiere uno | Lo anterior + API con token e integraciones, módulo de inventario con lector de códigos, varios usuarios o sucursales, soporte prioritario | Por definir |

**Criterio, el mismo de hoy:** lo que hace funcionar bien el marketplace queda
en el básico. Los planes pagados venden información, ahorro de tiempo e
integración, nunca el acceso a vender. Por eso la importación por Excel
va en el básico: es la puerta de entrada (ver
[INCORPORACION-DE-PROVEEDORES.md](INCORPORACION-DE-PROVEEDORES.md)).

## Por qué en niveles

- **Durante la gracia se ve qué se usa.** Con la analítica de uso se sabe qué
  funciones valoran los proveedores antes de ponerles precio.
- **El proveedor grande y el chico pagan distinto.** Al que tiene ERP le
  importa la integración; al chico, la analítica y el inventario simple.
- **Al terminar la gracia nadie pierde lo esencial.** Pasa al básico y sigue
  vendiendo.

## Efecto en la proyección

La proyección (KAN-205) supone un solo premium a $29.990 con 10 %, 20 % y
30 % de adopción según el escenario. Si se aprueban los niveles, hay que
agregar el plan Empresa como fila de supuestos en `proyeccion_modelo.py` y en
el Excel, con su precio y su adopción. Mientras no se decida, la proyección
no cambia.

## Qué falta decidir

- Si se adoptan niveles o se mantiene un solo premium.
- El precio y el contenido del plan Empresa.
- Si el premium también es gratis los primeros 6 meses (ya abierto en la
  proyección).
- Cómo se avisa al proveedor, antes del mes 6, qué pasa a ser pagado.
