# Matriz de riesgos

**Fecha:** 2026-12-12 · **Épica:** KAN-202 · Fase 3

Riesgos del proyecto y del negocio, con su causa, mitigación, contingencia
y responsable. Se presentan en la lámina «Matriz de riesgos» de
`Fase 3/Defensa_final_Cotizap_diciembre.pptx`. La matriz editable, con fórmulas y el
mapa de calor, es `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx`.

## Escala

- **Probabilidad (P) e impacto (I):** de 1 a 5.
- **Nivel:** P × I.
- **Clasificación:**
  - crítico: 15 a 25;
  - alto: 10 a 14;
  - medio: 5 a 9;
  - bajo: 1 a 4.

## Resultado

- **19 riesgos:** 3 críticos, 11 altos, 5 medios y 0 bajos.
- **6 ya mitigados en el sistema:** R3, R10, R13, R14, R17, R19.
- **Los críticos son de negocio y de caja, no técnicos:**
  - R1, adopción de proveedores (20);
  - R2, fuga de clientes (16);
  - R5, caja o crédito (15).

## Mapa de calor

Probabilidad en las columnas e impacto en las filas: más arriba y más a la
derecha es más grave.

| Impacto \\ Probabilidad | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **5** | · | R9 R12 R13 | R5 | R1 | · |
| **4** | · | · | R3 R4 R6 R8 R11 R14 R18 | R2 | · |
| **3** | · | R19 | R10 R15 R16 | R7 | · |
| **2** | · | · | · | R17 | · |
| **1** | · | · | · | · | · |

## Riesgos

| ID | Categoría | Riesgo | P | I | Nivel | Clasificación | Mitigación | Contingencia | Responsable | Estado |
|---|---|---|---|---|---|---|---|---|---|---|
| R1 | Negocio | Baja adopción de proveedores: no digitalizan su catálogo ni mantienen precios al día | 4 | 5 | 20 | Crítico | Cupo Cotizapp (no exige inventario completo), carga de lista con IA desde foto o celular, Excel y API; 6 meses sin comisión; alta asistida con los 10 productos más vendidos | Carga asistida por el equipo de Cotizapp; priorizar proveedores ancla por rubro | Equipo | En curso |
| R2 | Negocio | Fuga de clientes: comprador y proveedor cierran por fuera para evitar la comisión | 4 | 4 | 16 | Crítico | Valor que no existe fuera: un carro y un pago para varios proveedores, historial, comparación por unidad, calificaciones; comisión menor o cero en clientes que invita el propio proveedor | Planes con mensualidad (Premium y Empresa) que no dependen de la comisión | Equipo | Planificado |
| R3 | Negocio | Competidor grande (Mercado Libre Negocios B2B) | 3 | 4 | 12 | Alto | Especialización en alimentos, precio por caja comparado por unidad, carro multiproveedor y comisión menor sin cargo fijo | Nicho regional y servicios al proveedor (inventario, nómina, API) | Equipo | Mitigado |
| R4 | Negocio | La demanda real es menor que la proyectada | 3 | 4 | 12 | Alto | Proyección con escenarios pesimista, base y optimista; validación con usuarios piloto antes de escalar | Postergar sueldos e infraestructura objetivo hasta tener tracción | Equipo | En curso |
| R5 | Financiero | Caja negativa o crédito de la empresa no otorgado | 3 | 5 | 15 | Crítico | Escenario ajustado (adoptado el 12-12): socios sin sueldo el año 1 y gastos por tramos; inversión máxima de $2,8 M financiada con 3 créditos de socios de $2 M, sin crédito de empresa y con caja mínima de $1,9 M | Volver al escenario anterior con un crédito tipo Fogape de $25,5 M; Capital Semilla (Sercotec, Corfo) o aval de los socios | Equipo | Planificado |
| R6 | Financiero | Los créditos de los socios son deuda personal | 3 | 4 | 12 | Alto | Cuotas pagadas por el flujo del proyecto; equilibrio en el mes 14 | Reestructurar plazos o reducir sueldos de los socios | Socios | Planificado |
| R7 | Financiero | La pasarela de pago se lleva una parte grande de la comisión | 4 | 3 | 12 | Alto | Cargo mínimo para órdenes chicas; varias pasarelas detrás de un puerto (Webpay, PayPal) | Comparar con Flow o Mercado Pago cuando haya volumen | Samuel | En curso |
| R8 | Legal y tributario | Facturación electrónica: hoy los documentos son de demostración | 3 | 4 | 12 | Alto | Integración vía API con un proveedor autorizado por el SII; costo ya incluido en el flujo ($40.000/mes desde el mes 7) | Cada proveedor emite con su propio sistema y Cotizapp registra el folio | Equipo | Planificado |
| R9 | Legal y tributario | Protección de datos personales (Ley 21.719) | 2 | 5 | 10 | Alto | Roles y permisos, auditoría de acciones, documentos de proveedores privados (nunca públicos), datos mínimos | Política de privacidad, encargado de datos y procedimiento ante incidentes | Samuel | En curso |
| R10 | Legal y tributario | Proveedor incumple: sobreventa o no despacha | 3 | 3 | 9 | Medio | Cupo Cotizapp separado del stock del local; anulación de líneas con reembolso automático; calificaciones | Contrato de reserva en evaluación; suspensión del proveedor | Equipo | Mitigado |
| R11 | Técnico | Caída del servidor: QA corre en un solo droplet de 1 GB | 3 | 4 | 12 | Alto | Respaldo diario verificado, vigilancia cada 5 minutos, deploy automático y reversible | Infraestructura objetivo: App Platform con autoescalado y MySQL gestionado | Samuel | Planificado |
| R12 | Técnico | Ataque o filtración de secretos | 2 | 5 | 10 | Alto | Secretos fuera del repo y cargados por script, HTTPS, cabeceras de seguridad, JWT, 2FA del admin, límites de tasa, tokens de API guardados como hash | Rotar claves, endurecer.sh (firewall y SSH), WAF con Cloudflare | Samuel | En curso |
| R13 | Técnico | Errores en el dinero: liquidaciones, reembolsos y anticipos | 2 | 5 | 10 | Alto | Transacciones con candado, el proveedor confirma el neto que vio, aprobación del admin en anticipos, auditoría y 2.160 pruebas automáticas | Nota de crédito y ajuste manual auditado | Equipo | Mitigado |
| R14 | Técnico | La IA lee mal una lista de precios | 3 | 4 | 12 | Alto | Siempre simula antes de guardar, muestra la confianza por fila, el proveedor desmarca y aplica; alerta si el precio se aleja más de $1.000 o 5 % | Carga por Excel o edición manual | Equipo | Mitigado |
| R15 | Técnico | Dependencia de servicios externos (Anthropic, Brevo, Transbank, DuckDNS) | 3 | 3 | 9 | Medio | Puertos y adaptadores intercambiables; sin IA la carga sigue por Excel; el correo nunca bloquea una venta | Dominio .cl con Cloudflare; cambiar de proveedor de correo o pasarela | Samuel | En curso |
| R16 | Operación | Despacho: proveedores sin flota propia | 3 | 3 | 9 | Medio | Tres modalidades: retiro en tienda, despacho propio del proveedor y, a futuro, logística Cotizapp | Acuerdo con courier (Envíame / Blue Express preparado) | Equipo | Planificado |
| R17 | Operación | Calidad del catálogo: productos sin foto o con datos errados | 4 | 2 | 8 | Medio | Catálogo maestro moderado; despublicar uno, varios, sin imagen o por categoría | Revisión periódica desde el admin | Sebastián | Mitigado |
| R18 | Proyecto | Equipo de 3: conocimiento concentrado y plazos ajustados | 3 | 4 | 12 | Alto | Documentación por cambio, épicas en Jira, CI con pruebas y revisión por PR | Priorizar por épica y recortar alcance antes que calidad | Equipo | En curso |
| R19 | Proyecto | Regresiones al desplegar | 2 | 3 | 6 | Medio | CI con lint, tipos, pruebas por capa y E2E; QA antes de producción; migraciones versionadas | Volver a la versión anterior desde GitHub y restaurar el respaldo | Samuel | Mitigado |

## Causas

| ID | Causa |
|---|---|
| R1 | Pymes sin sistema y sin tiempo para cargar productos |
| R2 | Relación directa después de la primera compra |
| R3 | Unidad B2B lanzada en Chile en 2025 |
| R4 | No hay cifra pública del mercado de distribuidoras en la RM |
| R5 | Empresa nueva sin historia; Fogape suele pedir ventas previas |
| R6 | 3 créditos de consumo de $3 M |
| R7 | Webpay cobra por transacción |
| R8 | La emisión real requiere un emisor autorizado por el SII |
| R9 | Datos de usuarios, RUT y documentos de proveedores |
| R10 | Vende lo mismo en su local y por Cotizapp |
| R11 | Sin redundancia ni base gestionada |
| R12 | Claves de pago, correo e IA |
| R13 | Cálculos con comisión, despacho y tramos |
| R14 | Foto borrosa, formatos distintos |
| R15 | Caída o cambio de precio de un tercero |
| R16 | Pymes pequeñas |
| R17 | Fuentes de fotos y datos variadas |
| R18 | Muchas funciones en poco tiempo |
| R19 | Cambios grandes integrados el mismo día |

## Archivos

- **Datos:** [`matriz_riesgos.json`](matriz_riesgos.json).
- **Generador del Excel:** [`matriz_riesgos_excel.py`](matriz_riesgos_excel.py),
  con el mismo método que el flujo de caja.
  - Ejecutarlo escribe `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx`.
  - El nivel y la clasificación son fórmulas.
  - El color de la clasificación es un formato condicional.

**Al cambiar un riesgo:** se edita el JSON y se regeneran el Excel y la
lámina; la lámina se arma con `editar.py` del deck de Canva.
