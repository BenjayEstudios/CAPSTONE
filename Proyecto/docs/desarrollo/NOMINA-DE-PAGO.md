# Nómina de pago de liquidaciones (Excel para el banco)

Desde el 2026-12-12, cada corrida de liquidaciones genera un Excel para cargar
en el portal de **pagos masivos a terceros** del banco. Hay tres tipos de
corrida:

- la tarea semanal de los martes;
- "Generar liquidaciones" en el admin;
- cada depósito anticipado que pide un proveedor, al aprobarlo el admin.

La regla de negocio está en
[LIQUIDACION-ANTICIPADA.md](../decisiones/LIQUIDACION-ANTICIPADA.md).

## Dónde se obtiene

- **admin-site → Liquidaciones → Nóminas de pago:** una fila por corrida y el
  botón **Descargar Excel** (`GET /liquidaciones/corridas/:id/nomina`,
  permiso `liquidar_proveedor`).
- **Por correo**, adjunto, a las casillas de `LIQUIDACIONES_CORREO_BANCO`
  (hasta 5, separadas por coma). Usa la plantilla `nomina_liquidaciones`,
  que se edita en Plantillas de correo. Si la variable está vacía, no se
  envía nada y la corrida queda como "no enviado". Si el envío falla, el
  error queda guardado en la corrida y las liquidaciones no se tocan.
- **El Excel no se guarda en disco:** se arma en cada descarga con las
  liquidaciones de la corrida y los datos bancarios vigentes del proveedor.

## Formato

Es un formato genérico: los bancos chilenos piden estos mismos campos en sus
plantillas de pago a proveedores. Si el banco de Cotizapp exige un orden de
columnas o un archivo de texto de ancho fijo, se cambia solo el adaptador
(`apps/backend/src/lib/nomina-pago.ts`); las filas ya vienen armadas desde
application (`armarNominaPago`).

### Hoja «Nomina» (la que se carga en el banco)

El encabezado va en la fila 1 y después una fila por proveedor, sin celdas
combinadas ni totales.

| Columna | Contenido | Ejemplo |
|---|---|---|
| N° | Correlativo | 1 |
| RUT beneficiario | Sin puntos, con guion, DV en mayúscula (texto) | 76543210-3 |
| Nombre beneficiario | Razón social en mayúsculas, sin tildes ni ñ, máx. 60 | DISTRIBUIDORA LOS ANDES LTDA. |
| Código banco | Código de la institución financiera (texto, con ceros) | 001 |
| Banco | Nombre guardado en el perfil | Banco de Chile |
| Tipo de cuenta | Cuenta corriente, Cuenta vista, Cuenta de ahorro o CuentaRUT | Cuenta corriente |
| N° de cuenta | Solo dígitos (texto, conserva ceros) | 000024821302 |
| Monto | Neto a depositar, CLP entero | 307427 |
| Glosa | `COTIZAPP LIQ <id> dd-mm AL dd-mm` (anticipo: `COTIZAPP ANTICIPO ...`), máx. 40 | COTIZAPP LIQ 18 30-11 AL 06-12 |
| Email aviso | Email de contacto del proveedor | ventas@losandes.test |
| ID liquidación | Para conciliar con Cotizapp | 18 |

### Hoja «Resumen»

Contiene:

- la corrida, el tipo y el periodo;
- la fecha de generación;
- cuántas liquidaciones tiene la corrida y cuántas filas entraron a la
  nómina;
- el total a depositar;
- lo que quedó fuera: sin datos bancarios o en $0.

### Hoja «Sin datos bancarios» (solo si hay)

Las liquidaciones con monto que **no** se pueden depositar porque falta
alguno de estos datos:

- el banco;
- un banco reconocido;
- el tipo de cuenta;
- el número de cuenta.

La columna «Falta» dice cuál. El proveedor los completa en su panel
(**Perfil de empresa**) y el admin vuelve a descargar el Excel de la
corrida. Las liquidaciones en $0 (toda la venta se fue en comisión) no se
depositan.

## Datos bancarios del proveedor

Están en `organizacion` y el proveedor los edita en Perfil de empresa:

| Campo | Qué es |
|---|---|
| `banco` | Texto. El código se reconoce por el nombre con `codigoBanco()` de domain, sin importar tildes, mayúsculas ni la palabra "Banco". |
| `tipo_cuenta_bancaria` | Columna nueva: `corriente`, `vista`, `ahorro` o `rut`. |
| `cuenta_bancaria` | Número de cuenta. |

Bancos reconocidos, con su código: 001 Banco de Chile (y Edwards), 009
Internacional, 012 BancoEstado, 014 Scotiabank, 016 BCI, 028 BICE, 031 HSBC,
037 Santander, 039 Itaú, 049 Security, 051 Falabella, 053 Ripley, 055
Consorcio y 672 Coopeuch. Están en `BANCOS_CHILE`
(`packages/domain/src/entities/banco.entity.ts`).

## Probarlo en local

```bash
# backend con correo a archivos y una casilla de nómina
MAIL_DRIVER=consola MAIL_OUT_DIR=/tmp/correos LIQUIDACIONES_CORREO_BANCO="pagos@banco.test" pnpm --filter=@cotizapp/backend dev
# admin-site → Liquidaciones → Generar liquidaciones (o Tareas programadas → Ejecutar ahora)
# El correo queda en MAIL_OUT_DIR con el .xlsx al lado.
```
