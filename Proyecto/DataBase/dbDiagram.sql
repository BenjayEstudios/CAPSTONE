Enum organizacion_tipo {
  cliente
  proveedor
  interna
}

Enum organizacion_estado {
  activa
  en_revision
  suspendida
}

Enum usuario_mfa_estado {
  activo
  pendiente
  opcional
  inactivo
}

Enum usuario_estado {
  activo
  invitado
  suspendido
}

Enum categoria_estado {
  activa
  oculta
}

Enum producto_unidad {
  kg
  "L"
  unidad
}

Enum producto_estado {
  borrador
  publicado
  archivado
}

// 2026-12-12: inicio_actividades (Inicio de actividades del SII) reemplaza a carpeta_tributaria.
Enum proveedor_documento_tipo {
  inicio_actividades
  resolucion_sanitaria
  vigencia
}

Enum proveedor_documento_revision {
  pendiente
  aprobado
  rechazado
}

Enum proveedor_documento_estado {
  al_dia
  por_vencer
  vencido
}

Enum oferta_modalidad_entrega {
  despacho
  retiro
  ambos
}

Enum oferta_estado {
  borrador
  publicada
  pausada
}

Enum carro_estado {
  abierto
  convertido
  abandonado
}

Enum orden_estado {
  pendiente_pago
  pagada
  en_preparacion
  despachada
  entregada
  reembolsada
}

Enum pago_medio {
  tarjeta
  transferencia
  linea_credito
}

Enum pago_estado {
  autorizado
  pagado
  fallido
  reembolsado
}

Enum orden_linea_motivo_anulacion {
  sin_stock
  producto_danado
  error_precio
  otro
}

Enum orden_envio_modalidad {
  despacho
  retiro
}

Enum orden_envio_estado {
  por_despachar
  en_preparacion
  listo_retiro
  despachado
  entregado
  cancelado
}

Enum dte_estado_sii {
  pendiente
  enviado
  aceptado
  rechazado
}

Enum liquidacion_estado {
  pendiente
  pagada
}

Enum liquidacion_tipo {
  semanal
  anticipada
}

Enum liquidacion_solicitud_estado {
  pendiente
  aprobada
  rechazada
  cancelada
}

Enum liquidacion_corrida_origen {
  tarea
  manual
  proveedor
}

Enum tipo_cuenta_bancaria {
  corriente
  vista
  ahorro
  rut
}

Enum evento_tipo {
  vista_producto
  click_oferta
  busqueda
}

Enum evento_origen {
  catalogo
  busqueda
  directo
}

Enum auditoria_accion {
  crear
  editar
  eliminar
  aprobar
  suspender
  reembolsar
}

Enum moderacion_tipo {
  alta_proveedor
  ficha_duplicada
  precio_fuera_rango
  reembolso
}

Enum moderacion_estado {
  abierto
  resuelto
  descartado
}

Enum proveedor_webhook_entrega_estado {
  pendiente
  enviando
  entregada
  fallida
}

Enum inventario_movimiento_tipo {
  entrada
  venta_local
  venta_cotizapp
  ajuste
}

// =======================================================================
// 5.1 IDENTIDAD Y PERMISOS
// =======================================================================

Table organizacion {
  id                       bigint [pk, increment]
  tipo                     organizacion_tipo [not null]
  razon_social             varchar(180) [not null]
  rut                      varchar(12) [unique, not null]
  nombre_fantasia          varchar(180)
  giro                     varchar(180)
  email_contacto           varchar(160)
  telefono                 varchar(24)
  direccion_id             bigint [ref: > direccion.id]
  estado                   organizacion_estado [not null, default: 'en_revision']
  comision_pct             decimal(5,2) [note: 'solo aplica si tipo = proveedor']
  plazo_estandar_horas     smallint [note: 'solo proveedor']
  plazo_fuera_region_horas smallint [note: 'solo proveedor']
  hora_corte               time [note: 'solo proveedor']
  despacho_gratis_desde    "int unsigned" [note: 'solo proveedor']
  ofrece_despacho          tinyint(1) [note: 'solo proveedor']
  ofrece_retiro            tinyint(1) [note: 'solo proveedor']
  entregas_a_tiempo_pct    decimal(5,2) [note: 'solo proveedor']
  banco                    varchar(60) [note: 'solo proveedor']
  cuenta_bancaria          varchar(40) [note: 'solo proveedor']
  tipo_cuenta_bancaria     tipo_cuenta_bancaria [note: 'solo proveedor; para la nomina de pago (2026-12-12)']
  creada_en                datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    tipo
    razon_social
    // FULLTEXT (razon_social, nombre_fantasia): selector con busqueda (migracion 0003)
  }

  Note: '''
    FUSIÓN: incluye lo que antes era la tabla proveedor (relación 1:1).
    Las columnas marcadas "solo proveedor" quedan NULL cuando tipo IN
    ('cliente','interna'). El antiguo proveedor_estado (pendiente/activo/
    suspendido) se mapea a organizacion_estado (en_revision/activa/
    suspendida). Empresa compradora, proveedor o equipo interno;
    concentra los datos legales.
  '''
}

Table usuario {
  id              bigint [pk, increment]
  organizacion_id bigint [not null, ref: > organizacion.id]
  rol_id          smallint [not null, ref: > rol.id]
  nombre          varchar(120) [not null]
  email           varchar(160) [unique, not null]
  rut             varchar(12)
  telefono        varchar(24)
  hash_clave      char(60) [not null]
  mfa_estado      usuario_mfa_estado [not null, default: 'inactivo', note: 'pendiente = 2FA exigido sin enrolar; activo = TOTP enrolado (KAN-144)']
  mfa_secreto     varchar(255) [note: 'secreto TOTP cifrado con AES-256-GCM (nunca en claro); NULL si no hay enrolamiento']
  ultimo_acceso   datetime
  estado          usuario_estado [not null, default: 'invitado']

  indexes {
    estado
    nombre
    // FULLTEXT (nombre, email): busqueda del listado (migracion 0003; DBML no modela FULLTEXT)
  }

  Note: 'Cuenta de acceso: una organización, un rol.'
}

Table rol {
  id                       smallint [pk, increment]
  codigo                   varchar(40) [unique, not null]
  nombre                   varchar(80) [not null]
  descripcion              varchar(240)
  es_sistema               tinyint(1) [not null, default: 0]
  permisos                 json [not null, note: 'objeto { "codigo_permiso": "ninguno|parcial|total" }']
  permisos_actualizado_por bigint [ref: > usuario.id]
  permisos_actualizado_en  datetime

  Note: '''
    FUSIÓN: reemplaza las tablas permiso + rol_permiso. Administrador
    general, editor de catálogo, soporte, proveedor, comprador. La
    columna "permisos" guarda la matriz completa como JSON, con el
    catálogo de códigos válidos (crear_producto, cargar_imagenes,
    aprobar_proveedor, ver_todas_ordenes, ver_ordenes_propias,
    publicar_precio_stock, emitir_reembolso, liquidar_proveedor,
    crear_usuario, cambiar_permisos, ver_auditoria, gestionar_tareas) mantenido en
    aplicación. Trade-off: la matriz de permisos del panel admin ya no
    se puede consultar/filtrar con SQL relacional (JOIN, WHERE por
    nivel); se lee/escribe el objeto completo y se filtra en la app.
  '''
}

// =======================================================================
// 5.2 GEOGRAFÍA
// =======================================================================

Table comuna {
  id            smallint [pk, increment]
  codigo        varchar(8) [unique, not null]
  nombre        varchar(80) [not null]
  region_codigo varchar(8) [not null]
  region_nombre varchar(80) [not null]
  region_orden  smallint

  indexes {
    nombre
    region_codigo
  }

  Note: '''
    FUSIÓN: incluye lo que antes era la tabla region (catálogo chico y
    estático de 16 regiones de Chile, sin necesidad de tabla propia).
  '''
}

Table direccion {
  id          bigint [pk, increment]
  comuna_id   smallint [not null, ref: > comuna.id]
  calle       varchar(160) [not null]
  numero      varchar(20)
  complemento varchar(80)
  referencia  varchar(240)
  latitud     decimal(9,6)
  longitud    decimal(9,6)

  Note: 'Dirección genérica reutilizable: facturación, entrega y bodega.'
}

// =======================================================================
// 5.3 CATÁLOGO MAESTRO
// =======================================================================

Table categoria {
  id       smallint [pk, increment]
  padre_id smallint [ref: > categoria.id]
  nombre   varchar(80) [not null]
  slug     varchar(80) [unique, not null]
  orden    smallint
  estado   categoria_estado [not null, default: 'activa']

  Note: '''
    Árbol de dos niveles. Nivel 1: Alimentos, Aseo y hogar. Nivel 2 de
    Alimentos: Secos, Legumbres, Refrigerados, Congelados, Bebidas.
    Nivel 2 de Aseo y hogar: Aseo, Baño, Cocina, Muebles. padre_id NULL
    en las categorías de nivel 1.
  '''
}

Table producto {
  id                        bigint [pk, increment]
  categoria_id              smallint [not null, ref: > categoria.id]
  sku                       varchar(24) [unique, not null]
  ean                       varchar(14) [unique]
  nombre                    varchar(180) [not null]
  marca                     varchar(80)
  formato                   varchar(80)
  contenido                 decimal(10,3)
  unidad                    producto_unidad [not null]
  descripcion               text
  precio_referencia         "int unsigned"
  tope_sobre_referencia_pct smallint
  imagenes                  json [note: 'array [{url, texto_alt, orden, es_principal, subida_por, subida_en}] (+ ancho, alto y atribucion {fuente, autor, licencia, licencia_url, url_fuente} opcionales, KAN-222: fotos ajenas como Open Food Facts, CC BY-SA); una sola con es_principal=true validado en aplicación']
  estado                    producto_estado [not null, default: 'borrador']
  creado_por                bigint [ref: > usuario.id]
  creado_en                 datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    nombre [name: 'ix_producto_nombre_fulltext', note: 'FULLTEXT en MySQL (DBML no soporta el tipo): creado a mano en la migración 0001 con ALTER TABLE ... ADD FULLTEXT (KAN-140)']
    estado
  }

  Note: '''
    La ficha compartida. Solo la crea administración. contenido + unidad
    permiten normalizar precio por kg/L entre formatos distintos de
    distintos proveedores. FUSIÓN: incluye lo que antes era la tabla
    producto_imagen, ahora como columna JSON "imagenes" (galería
    simple, sin necesidad de filas propias).
  '''
}

// =======================================================================
// 5.4 PROVEEDORES
// (proveedor en sí vive ahora en organizacion; estas tablas referencian
//  organizacion.id y deben corresponder a una fila con tipo='proveedor')
// =======================================================================

Table punto_retiro {
  id           bigint [pk, increment]
  proveedor_id bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  direccion_id bigint [not null, ref: > direccion.id]
  nombre       varchar(120) [not null]
  horario      varchar(180)
  activo       tinyint(1) [not null, default: 1]

  Note: 'Bodega o local donde el cliente retira; solo aplica si organizacion.ofrece_retiro = 1.'
}

Table proveedor_cobertura {
  id             bigint [pk, increment]
  proveedor_id   bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  comuna_id      smallint [ref: > comuna.id, note: 'NULL = toda la región (usar region_codigo aparte si se requiere)']
  region_codigo  varchar(8) [not null]
  costo_despacho "int unsigned" [not null]
  plazo_horas    smallint

  indexes {
    (proveedor_id, region_codigo, comuna_id) [unique]
  }

  Note: 'Dónde despacha el proveedor y a qué costo; comuna_id NULL = toda la región (identificada por region_codigo).'
}

Table proveedor_documento {
  id           bigint [pk, increment]
  proveedor_id bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  tipo         proveedor_documento_tipo [not null]
  url          varchar(300) [not null]
  vence_en     date
  estado       proveedor_documento_estado [not null, default: 'al_dia', note: 'VIGENCIA del documento (no su revision)']
  revision_estado proveedor_documento_revision [not null, default: 'pendiente', note: 'revision manual del admin']
  revisado_por bigint [ref: > usuario.id]
  revisado_en  datetime
  motivo_rechazo varchar(240) [note: 'obligatorio al rechazar']

  indexes {
    vence_en
  }

  Note: '''
    Inicio de actividades (desde el 2026-12-12; antes carpeta tributaria),
    resolución sanitaria, vigencia.
    Los documentos se aprueban o rechazan manualmente desde admin
    (revision_estado, con motivo al rechazar); "estado" es solo vigencia.
    Para aprobar un proveedor, el documento más reciente (id mayor) de cada
    tipo debe estar en revision_estado = 'aprobado'.
  '''
}

// =======================================================================
// 5.5 OFERTAS (el corazón del comparador)
// =======================================================================

Table oferta {
  id                bigint [pk, increment]
  producto_id       bigint [not null, ref: > producto.id]
  proveedor_id      bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  precio_unitario   "int unsigned" [not null]
  unidades_por_caja smallint [note: 'unsigned']
  cajas_disponibles "int unsigned"
  cajas_iniciales   "int unsigned"
  minimo_compra     smallint [note: 'unsigned, en cajas (KAN-212)']
  plazo_horas       smallint
  modalidad_entrega oferta_modalidad_entrega [not null]
  notas_cliente     varchar(240)
  estado            oferta_estado [not null, default: 'borrador']
  actualizada_en    datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (producto_id, proveedor_id) [unique]
    (producto_id, precio_unitario) [name: 'ix_oferta_comparador', note: 'verificado con EXPLAIN (KAN-140): ref const por producto_id y orden por precio sin filesort']
    estado
  }

  Note: '''
    Una fila por producto × proveedor. Precio VIGENTE (sin versionado
    desde/hasta). El comparador lee precio_unitario directo usando el
    índice (producto_id, precio_unitario). Los cambios de precio/stock
    se registran en oferta_precio_historial (solo inserción; se
    mantiene como tabla propia, no se fusiona con auditoria_log, para
    no reabrir esa decisión ya tomada ni perder su índice dedicado).
  '''
}

Table oferta_precio_historial {
  id               bigint [pk, increment]
  oferta_id        bigint [not null, ref: > oferta.id]
  precio_anterior  "int unsigned"
  precio_nuevo     "int unsigned"
  cajas_anteriores "int unsigned"
  cajas_nuevas     "int unsigned"
  motivo           varchar(120)
  cambiado_por     bigint [ref: > usuario.id]
  cambiado_en      datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    cambiado_en
  }

  Note: 'SOLO INSERCIÓN. Bitácora de cambios de precio y stock de una oferta.'
}

// =======================================================================
// 5.6 CARRO Y ÓRDENES
// =======================================================================

Table carro {
  id             bigint [pk, increment]
  usuario_id     bigint [not null, ref: > usuario.id]
  estado         carro_estado [not null, default: 'abierto']
  items          json [not null, note: 'array [{oferta_id, cantidad, precio_visto}]; unicidad por oferta_id validada en aplicación']
  actualizado_en datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    estado
  }

  Note: '''
    Carro único del cliente; mezcla ofertas de proveedores distintos.
    FUSIÓN: incluye lo que antes era la tabla carro_linea, ahora como
    columna JSON "items" (el carro es efímero hasta convertirse en
    orden, no necesita filas propias ni FKs por línea).
  '''
}

Table orden {
  id                    bigint [pk, increment]
  codigo                varchar(16) [unique, not null]
  usuario_id            bigint [not null, ref: > usuario.id]
  organizacion_id       bigint [not null, ref: > organizacion.id]
  direccion_entrega_id  bigint [ref: > direccion.id]
  subtotal              "int unsigned" [not null]
  costo_despacho_total  "int unsigned" [not null]
  comision_total        "int unsigned" [not null]
  total                 "int unsigned" [not null]
  requiere_factura      tinyint(1) [not null, default: 0]
  estado                orden_estado [not null, default: 'pendiente_pago']
  medio_pago            pago_medio
  estado_pago           pago_estado [not null, default: 'autorizado']
  referencia_pasarela   varchar(80)
  creada_en             datetime [not null, default: `CURRENT_TIMESTAMP`]
  pagado_en             datetime

  indexes {
    estado
    estado_pago
  }

  Note: '''
    Lo que el cliente paga una sola vez. codigo es el folio visible
    (CM-90412). FUSIÓN: incluye lo que antes era la tabla pago
    (medio_pago, estado_pago, referencia_pasarela, pagado_en), alineado
    con la regla "una orden = un pago del cliente". Si en el futuro se
    necesitan reintentos de pago fallido, esta fusión se debe revertir.
  '''
}

Table orden_envio {
  id                      bigint [pk, increment]
  orden_id                bigint [not null, ref: > orden.id]
  proveedor_id            bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  modalidad               orden_envio_modalidad [not null]
  punto_retiro_id         bigint [ref: > punto_retiro.id]
  direccion_entrega_id    bigint [ref: > direccion.id]
  plazo_horas             smallint
  costo_despacho          "int unsigned"
  subtotal                "int unsigned" [not null]
  comision_pct            decimal(5,2) [not null]
  comision_monto          "int unsigned" [not null]
  estado                  orden_envio_estado [not null, default: 'por_despachar']
  liquidacion_id          bigint [ref: > liquidacion.id, note: 'se completa cuando este envío entra en un corte semanal']
  monto_bruto_liquidado   "int unsigned"
  comision_liquidada      "int unsigned"
  monto_neto_liquidado    "int unsigned"
  solicitud_anticipo_id   bigint [ref: > liquidacion_solicitud.id, note: 'reservado por una solicitud de deposito anticipado pendiente (2026-12-12); se limpia al rechazarla o cancelarla']
  actualizado_en          datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (proveedor_id, estado)
    solicitud_anticipo_id
  }

  Note: '''
    El tramo de cada proveedor dentro de una orden; es lo único que el
    proveedor ve en su panel. punto_retiro_id se exige si modalidad =
    retiro; direccion_entrega_id si modalidad = despacho; nunca ambos.
    Lo garantiza el CHECK ck_orden_envio_destino (KAN-140, migración
    0001). FUSIÓN: incluye lo que antes era la tabla
    liquidacion_detalle (liquidacion_id + montos liquidados), ya que un
    envío se liquida una sola vez (relación 1:1 real con liquidacion).
  '''
}

Table orden_linea {
  id              bigint [pk, increment]
  orden_envio_id  bigint [not null, ref: > orden_envio.id]
  oferta_id       bigint [not null, ref: > oferta.id]
  producto_id     bigint [not null, ref: > producto.id]
  nombre_producto varchar(180) [not null]
  formato         varchar(80)
  precio_unitario "int unsigned" [not null]
  cantidad        "int unsigned" [not null]
  total_linea     "int unsigned" [not null]
  anulada_en        datetime
  motivo_anulacion  orden_linea_motivo_anulacion
  detalle_anulacion varchar(200)

  Note: '''
    anulada_en/motivo_anulacion/detalle_anulacion (2026-12-12): el proveedor
    anula la línea antes de despachar; se conserva con su cantidad y total,
    y orden_envio.subtotal deja de contarla (ver
    docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md).
    Cuelga del ENVÍO, no de la orden. Congela nombre_producto, formato y
    precio_unitario al momento de la compra, para que editar la oferta
    después no altere órdenes ya emitidas. Se mantiene como tabla propia
    (no JSON) porque el panel proveedor necesita agregarla por
    producto/semana para "productos más vendidos". FK ON DELETE CASCADE.
  '''
}

Table calificacion {
  id             bigint [pk, increment]
  orden_envio_id bigint [unique, not null, ref: - orden_envio.id, note: 'una calificación por envío (1:1)']
  usuario_id     bigint [not null, ref: > usuario.id, note: 'quién califica: usuario de la organización que hizo la orden']
  puntaje        "tinyint unsigned" [not null, note: 'CHECK (puntaje BETWEEN 1 AND 5)']
  comentario     varchar(500)
  creada_en      datetime [not null, default: `CURRENT_TIMESTAMP`]

  Note: '''
    Calificación que el cliente deja al proveedor por un envío ENTREGADO
    (KAN-142). Cuelga del envío y no de la orden porque cada tramo es de
    un proveedor distinto; el proveedor calificado se obtiene por
    orden_envio.proveedor_id (no se duplica aquí). Que el envío esté
    entregado y que el usuario sea de la organización compradora cruza
    tablas y no cabe en un CHECK: lo garantiza el INSERT ... SELECT del
    repositorio (DrizzleCalificacionRepository.registrar).

    DECISIÓN: el promedio y la cantidad por proveedor que usa el
    comparador se CALCULAN con una consulta (AVG/COUNT agrupando por
    orden_envio.proveedor_id, entrando por el índice
    (proveedor_id, estado) de orden_envio y el UNIQUE de esta tabla),
    en vez de guardar columnas agregadas en organizacion. Con el volumen
    esperado (cientos o pocos miles de calificaciones por proveedor) la
    consulta es barata, y así no hay que mantener sincronizado un
    agregado con triggers o en cada caso de uso, ni corregir promedios
    descuadrados si se modera o borra una calificación. Si el comparador
    llegara a necesitarlo en cada request con mucho volumen, se puede
    agregar después promedio_calificacion/cantidad_calificaciones en
    organizacion como caché recalculada, sin cambiar esta tabla.
  '''
}

// =======================================================================
// 5.7 SII Y LIQUIDACIONES
// (pago se fusionó en orden; liquidacion_detalle se fusionó en orden_envio)
// =======================================================================

Table documento_tributario {
  id             bigint [pk, increment]
  tipo_dte       smallint [not null, note: '33 factura, 39 boleta, 52 guía, 61 nota de crédito']
  folio          "int unsigned" [not null]
  orden_id       bigint [ref: > orden.id]
  orden_envio_id bigint [ref: > orden_envio.id]
  emisor_rut     varchar(12) [not null]
  receptor_rut   varchar(12)
  neto           "int unsigned"
  iva            "int unsigned"
  total          "int unsigned" [not null]
  track_id_sii   varchar(40)
  estado_sii     dte_estado_sii [not null, default: 'pendiente']
  xml_url        varchar(300)
  pdf_url        varchar(300)
  emitido_en     datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    tipo_dte
    estado_sii
    (tipo_dte, folio, emisor_rut) [unique]
  }

  Note: '''
    DTE del SII. La guía de despacho (52) se asocia al ENVÍO
    (orden_envio_id); la boleta (39) o factura (33) a la ORDEN
    (orden_id); nota de crédito (61) para reembolsos. Folio irrepetible
    por (tipo_dte, folio, emisor_rut). Se mantiene separada de orden
    porque puede haber varios documentos por orden/envío.
  '''
}

Table liquidacion {
  id            bigint [pk, increment]
  proveedor_id  bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  periodo_desde date [not null]
  periodo_hasta date [not null]
  monto_bruto   "int unsigned" [not null]
  comision      "int unsigned" [not null]
  monto_neto    "int unsigned" [not null]
  estado        liquidacion_estado [not null, default: 'pendiente']
  pagada_en     datetime
  tipo          liquidacion_tipo [not null, default: 'semanal', note: 'anticipada = deposito pedido por el proveedor (2026-12-12)']
  comision_anticipo "int unsigned" [not null, default: 0, note: 'comision por deposito anticipado, ya descontada de monto_neto']
  corrida_id    bigint [ref: > liquidacion_corrida.id, note: 'nomina de pago en que salio; NULL en las anteriores al 2026-12-12']

  indexes {
    estado
    (proveedor_id, tipo, estado) [name: 'liquidacion_proveedor_tipo_estado_idx']
  }

  Note: '''
    Corte semanal por proveedor (lo entregado y confirmado la semana
    anterior; se liquida los martes). El detalle por envío ya no vive
    en una tabla aparte: se obtiene con
    orden_envio WHERE liquidacion_id = liquidacion.id.
    monto_neto = monto_bruto - comision - comision_anticipo (lo que se deposita).
  '''
}

Table liquidacion_solicitud {
  id                 bigint [pk, increment]
  proveedor_id       bigint [not null, ref: > organizacion.id]
  estado             liquidacion_solicitud_estado [not null, default: 'pendiente']
  cantidad_envios    "int unsigned" [not null]
  monto_bruto        "int unsigned" [not null]
  comision           "int unsigned" [not null]
  comision_anticipo  "int unsigned" [not null]
  monto_neto         "int unsigned" [not null, note: 'neto a recibir = monto_bruto - comision - comision_anticipo']
  envios             json [not null, note: 'foto de las entregas elegidas: envioId, ordenId, ordenCodigo, cliente, entregadoEn y montos']
  solicitada_por     bigint [ref: > usuario.id]
  solicitada_en      datetime [not null, default: `CURRENT_TIMESTAMP`]
  resuelta_por       bigint [ref: > usuario.id, note: 'admin que aprobo o rechazo, o usuario del proveedor que cancelo']
  resuelta_en        datetime
  motivo_rechazo     varchar(300)
  liquidacion_id     bigint [ref: > liquidacion.id, note: 'la liquidacion anticipada creada al aprobar']

  indexes {
    (proveedor_id, estado)
    (estado, solicitada_en)
  }

  Note: '''
    Solicitud de deposito anticipado (2026-12-12). La crea el proveedor con
    las entregas elegidas (quedan reservadas en orden_envio.solicitud_anticipo_id)
    y la aprueba (se liquida) o rechaza el admin; el proveedor puede cancelarla
    mientras este pendiente. Una pendiente a la vez por proveedor.
  '''
}

Table liquidacion_corrida {
  id                bigint [pk, increment]
  tipo              liquidacion_tipo [not null]
  origen            liquidacion_corrida_origen [not null, note: 'tarea programada, Generar del admin o deposito anticipado del proveedor']
  periodo_desde     date [not null]
  periodo_hasta     date [not null]
  cantidad          "int unsigned" [not null, default: 0]
  monto_neto        "int unsigned" [not null, default: 0]
  creada_por        bigint [ref: > usuario.id, note: 'NULL = la tarea programada']
  creada_en         datetime [not null, default: `CURRENT_TIMESTAMP`]
  correo_enviado_a  varchar(400) [note: 'casillas de LIQUIDACIONES_CORREO_BANCO; NULL = no se envio']
  correo_enviado_en datetime
  correo_error      varchar(300)

  indexes {
    creada_en
  }

  Note: '''
    Una ejecucion que genero liquidaciones (2026-12-12). Su Excel de nomina
    de pago se arma al descargarlo con las liquidaciones de la corrida
    (formato en docs/desarrollo/NOMINA-DE-PAGO.md).
  '''
}

// =======================================================================
// 5.8 ANALÍTICA (evento único; particionar por mes en creado_en)
// =======================================================================

Table evento_analitico {
  id           bigint [increment, not null]
  tipo_evento  evento_tipo [not null]
  producto_id  bigint [note: '-> producto.id, SIN FK (tabla particionada); usado en vista_producto y click_oferta']
  oferta_id    bigint [note: '-> oferta.id, SIN FK; usado solo en click_oferta']
  usuario_id   bigint [note: '-> usuario.id, SIN FK; NULL si anónimo']
  sesion_id    char(36) [not null]
  comuna_id    smallint [note: '-> comuna.id, SIN FK']
  origen       evento_origen [note: 'usado solo en vista_producto']
  convirtio    tinyint(1) [note: 'usado solo en click_oferta']
  termino      varchar(160) [note: 'usado solo en busqueda']
  resultados   smallint [note: 'unsigned; usado solo en busqueda']
  detalle      json [note: 'payload adicional libre por tipo_evento, si se necesita']
  creado_en    datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (id, creado_en) [pk, note: 'la columna de partición debe estar en toda PK/UNIQUE']
    tipo_evento
    sesion_id
    creado_en
    producto_id
    oferta_id
  }

  Note: '''
    FUSIÓN: reemplaza producto_vista + oferta_click + busqueda. Una
    fila por evento; las columnas no aplicables al tipo_evento quedan
    NULL (ver notas por columna). Vistas vs clicks (agrupando por
    producto_id/oferta_id) siguen dando la conversión del panel
    proveedor; búsquedas con resultados = 0 siguen indicando huecos de
    catálogo. Trade-off: se pierde algo de tipado estricto por columna
    a cambio de una sola tabla con un solo set de índices que mantener.

    PARTICIONADA por mes (KAN-140, migración 0001): PARTITION BY RANGE
    COLUMNS(creado_en), una partición pAAAAMM por mes + pmax (MAXVALUE)
    de resguardo para que un insert nunca falle. `pnpm db:particiones`
    crea los meses siguientes (correrlo una vez al mes). DBML no expresa
    particiones: el DDL está en la migración.

    TRADE-OFF: InnoDB no admite foreign keys en tablas particionadas y
    exige la columna de partición en toda PK/UNIQUE. Por eso la PK es
    (id, creado_en) y producto_id, oferta_id, usuario_id y comuna_id son
    referencias lógicas SIN FK: el backend valida que existan al
    registrar el evento. Se acepta porque es telemetría de solo
    inserción y producto/oferta nunca se borran (se archivan/pausan).
    A cambio: las consultas por rango de fechas leen solo las
    particiones del rango (pruning, verificado con EXPLAIN) y la
    retención se aplica con DROP PARTITION en vez de un DELETE masivo.
  '''
}

// =======================================================================
// 5.9 AUDITORÍA
// =======================================================================

Table auditoria_log {
  id            bigint [pk, increment]
  usuario_id    bigint [ref: > usuario.id]
  entidad       varchar(60) [not null, note: 'nombre de la tabla afectada (referencia polimórfica)']
  entidad_id    bigint [not null]
  accion        auditoria_accion [not null]
  datos_antes   json
  datos_despues json
  ip            varbinary(16)
  creado_en     datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    entidad
    creado_en
  }

  Note: '''
    SOLO INSERCIÓN. Aprobaciones de proveedor, ediciones de ficha,
    reembolsos, cambios de permisos. entidad + entidad_id es una
    referencia polimórfica: no lleva FK declarada, se resuelve en
    aplicación según el valor de "entidad".
  '''
}

Table moderacion_caso {
  id          bigint [pk, increment]
  tipo        moderacion_tipo [not null]
  entidad     varchar(60) [not null, note: 'referencia polimórfica, igual que auditoria_log']
  entidad_id  bigint [not null]
  detalle     varchar(300)
  estado      moderacion_estado [not null, default: 'abierto']
  asignado_a  bigint [ref: > usuario.id]
  creado_en   datetime [not null, default: `CURRENT_TIMESTAMP`]
  resuelto_en datetime

  indexes {
    tipo
    estado
  }

  Note: 'La cola del panel de administración: altas de proveedor, fichas duplicadas, precio fuera de rango, reembolsos.'
}

// =======================================================================
// 5.10 INTEGRACIÓN DE PROVEEDORES (KAN-228)
// =======================================================================

Table proveedor_api_token {
  id              bigint [pk, increment]
  organizacion_id bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  nombre          varchar(80) [not null, note: 'para que el proveedor reconozca dónde lo usa (ERP, planilla...)']
  prefijo         varchar(16) [not null, note: 'primeros 12 caracteres del token (ctz_ + 8): se muestran en el panel']
  token_hash      char(64) [not null, unique, note: 'SHA-256 (hex) del token completo; el token en claro nunca se guarda']
  creado_por      bigint [not null, ref: > usuario.id]
  creado_en       datetime [not null, default: `CURRENT_TIMESTAMP`]
  ultimo_uso_en   datetime [note: 'se actualiza a lo más una vez por minuto']
  revocado_en     datetime
  revocado_por    bigint [ref: > usuario.id]

  indexes {
    (organizacion_id, revocado_en) [name: 'ix_proveedor_api_token_organizacion']
  }

  Note: '''
    Token de la API de integración (/integracion/v1) que Cotizapp emite al
    proveedor desde su panel: nunca se piden claves del sistema del
    proveedor. El token completo se muestra una sola vez; se autentica
    buscando por token_hash. Revocar no borra la fila (queda la traza).
  '''
}

Table proveedor_webhook {
  id              bigint [pk, increment]
  organizacion_id bigint [not null, unique, ref: > organizacion.id]
  url             varchar(500) [not null, note: 'https (http solo en desarrollo)']
  secreto         varchar(80) [not null, note: 'whsec_...: firma HMAC-SHA256 de cada envío. Legible porque hay que firmar con él']
  activo          tinyint(1) [not null, default: 1]
  creado_en       datetime [not null, default: `CURRENT_TIMESTAMP`]
  actualizado_en  datetime [not null, default: `CURRENT_TIMESTAMP`]
  actualizado_por bigint [ref: > usuario.id]

  Note: 'Un webhook por proveedor: dónde Cotizapp avisa cada venta pagada (evento venta.pagada).'
}

Table proveedor_webhook_entrega {
  id                 bigint [pk, increment]
  organizacion_id    bigint [not null, ref: > organizacion.id]
  evento             varchar(40) [not null, note: 'venta.pagada | prueba']
  orden_id           bigint [ref: > orden.id, note: 'NULL en los eventos de prueba']
  payload            mediumtext [not null, note: 'cuerpo exacto que se firma y envía (texto, no json: MySQL reordena las claves de un json)']
  estado             proveedor_webhook_entrega_estado [not null, default: 'pendiente']
  intentos           smallint [not null, default: 0, note: 'unsigned']
  proximo_intento_en datetime [note: 'backoff exponencial: 1, 2, 4... min, tope 6 h; 10 intentos']
  ultimo_intento_en  datetime
  ultimo_codigo_http smallint [note: 'unsigned']
  ultimo_error       varchar(300)
  entregada_en       datetime
  creada_en          datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (organizacion_id, evento, orden_id) [unique, name: 'ux_proveedor_webhook_entrega_evento', note: 'una venta no se encola dos veces']
    (estado, proximo_intento_en) [name: 'ix_proveedor_webhook_entrega_cola']
    (organizacion_id, creada_en) [name: 'ix_proveedor_webhook_entrega_organizacion']
  }

  Note: '''
    Cola de envíos del webhook. La procesa job:webhooks (y un primer intento
    inmediato al encolar). La URL y el secreto se leen de proveedor_webhook
    al enviar, así un reintento usa la configuración vigente.
  '''
}

// =======================================================================
// 5.11 INVENTARIO DEL PROVEEDOR (KAN-230, plan Empresa; opcional)
// =======================================================================

Table inventario_stock {
  id             bigint [pk, increment]
  proveedor_id   bigint [not null, ref: > organizacion.id, note: 'debe ser una organizacion con tipo = proveedor']
  producto_id    bigint [not null, ref: > producto.id]
  cajas          "int unsigned" [not null, default: 0, note: 'en cajas, como el cupo de la oferta (KAN-212); nunca negativo']
  actualizado_en datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (proveedor_id, producto_id) [unique, name: 'inventario_stock_proveedor_producto_uq']
  }

  Note: '''
    Stock en bodega de un producto del catálogo maestro, por proveedor.
    Solo existe para quien usa el módulo de inventario; el primer
    movimiento crea la fila. Se cambia únicamente junto con su fila de
    inventario_movimiento, en la misma transacción. No reemplaza al cupo
    (oferta.cajas_disponibles): "igualar cupo" copia este stock, menos
    lo reservado por órdenes por pagar, a la oferta.
  '''
}

Table inventario_movimiento {
  id                bigint [pk, increment]
  proveedor_id      bigint [not null, ref: > organizacion.id]
  producto_id       bigint [not null, ref: > producto.id]
  tipo              inventario_movimiento_tipo [not null]
  cantidad          int [not null, note: 'con signo: + entra, - sale; un ajuste lleva la diferencia contra el conteo']
  cajas_resultantes "int unsigned" [not null, note: 'stock que dejó el movimiento']
  nota              varchar(160)
  orden_id          bigint [ref: > orden.id, note: 'venta_cotizapp: la orden pagada']
  usuario_id        bigint [ref: > usuario.id, note: 'NULL = lo registró el sistema (venta_cotizapp)']
  creado_en         datetime [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (proveedor_id, creado_en) [name: 'ix_inventario_movimiento_proveedor']
    (orden_id, tipo, proveedor_id, producto_id) [unique, name: 'inventario_movimiento_orden_uq', note: 'una venta de una orden se descuenta una sola vez; con orden_id NULL no restringe']
  }

  Note: 'SOLO INSERCIÓN. Bitácora del inventario: entradas, ventas del local, ventas por Cotizapp y ajustes a un conteo.'
}

// =======================================================================
// 5.12 CORREO (KAN-234)
// =======================================================================

Table plantilla_correo {
  id              int [pk, increment]
  clave           varchar(60) [not null, unique, note: 'evento del sistema: confirmacion_compra, nueva_orden_proveedor, recuperacion_clave, invitacion_usuario']
  nombre          varchar(120) [not null]
  descripcion     varchar(255)
  asunto          varchar(200) [not null, note: 'con variables {{variable}}']
  cuerpo_html     text [not null, note: 'HTML parcial con variables {{variable}}; los valores se escapan y el diseño común se agrega al enviar']
  cuerpo_texto    text [note: 'texto alternativo; NULL = se deriva del HTML']
  activa          tinyint(1) [not null, default: 1, note: '0 = se envía el contenido por defecto del catálogo (con el mismo diseño)']
  variables       json [not null, note: '[{ nombre, descripcion, ejemplo, bloque? }] que entrega el evento (copia del catálogo de domain); bloque = tabla o botón que arma el sistema']
  actualizado_por bigint [ref: > usuario.id, note: 'NULL = contenido del seed']
  actualizado_en  datetime [not null, default: `CURRENT_TIMESTAMP`]

  Note: 'Plantilla administrable de cada correo transaccional. Sin fila o inactiva, el backend envía el texto del código (respaldo): un correo nunca deja de salir por la plantilla.'
}

// =======================================================================
// 5.13 TAREAS PROGRAMADAS (KAN-235)
// =======================================================================

Enum tarea_resultado {
  ok
  error
}

Enum tarea_ejecucion_estado {
  en_curso
  ok
  error
}

Enum tarea_ejecucion_origen {
  planificador [note: 'el planificador del backend (SCHEDULER_ENABLED=true)']
  manual       [note: 'Ejecutar ahora del admin; usuario_id = quien la lanzó']
  cron         [note: 'un script job:* lanzado por el cron del sistema']
}

Table tarea_programada {
  id                 smallint [pk, increment]
  clave              varchar(40) [unique, not null, note: 'liquidaciones | vigencia-documentos | webhooks | particiones (fija, una por job)']
  nombre             varchar(80) [not null]
  descripcion        varchar(240) [not null]
  expresion_cron     varchar(120) [not null, note: '5 campos: minuto hora día-del-mes mes día-de-la-semana; validada con croner']
  zona_horaria       varchar(60) [not null, default: 'America/Santiago', note: 'zona IANA en que se interpreta la expresión']
  activa             tinyint(1) [not null, default: 1]
  en_ejecucion       tinyint(1) [not null, default: 0, note: 'candado']
  bloqueada_desde    "datetime(3)" [note: 'cuándo se tomó el candado; identifica al dueño al liberarlo. Vence a los 30 min (proceso caído)']
  ultima_ejecucion   datetime
  ultimo_resultado   tarea_resultado
  ultima_duracion_ms "int unsigned"
  ultimo_resumen     varchar(500) [note: 'resumen si ok, error si falló']
  proxima_ejecucion  datetime [note: 'calculada; NULL si está pausada o nadie la calculó aún']
  actualizado_en     datetime [not null, default: `CURRENT_TIMESTAMP`]

  Note: '''
    Configuración y estado de los jobs del backend, editables desde el
    admin. El planificador la relee cada 30 s. El candado se toma con un
    UPDATE condicional (en_ejecucion = 0 o candado vencido): de dos
    intentos simultáneos (dos backends, o el backend y el cron del
    sistema) gana uno solo. Las 4 filas las inserta la migración 0008.
  '''
}

Table tarea_ejecucion {
  id          bigint [pk, increment]
  tarea_id    smallint [not null, ref: > tarea_programada.id]
  inicio      "datetime(3)" [not null]
  fin         "datetime(3)"
  estado      tarea_ejecucion_estado [not null, default: 'en_curso']
  origen      tarea_ejecucion_origen [not null]
  usuario_id  bigint [ref: > usuario.id, note: 'solo origen = manual']
  duracion_ms "int unsigned"
  resumen     varchar(500)
  error       varchar(1000) [note: 'truncado']

  indexes {
    (tarea_id, id) [name: 'ix_tarea_ejecucion_tarea']
    inicio [name: 'ix_tarea_ejecucion_inicio']
  }

  Note: 'Historial de ejecuciones. Se conservan las últimas 500 por tarea (webhooks corre cada minuto).'
}

// =======================================================================
// TABLE GROUPS (los nueve dominios, ajustados a las fusiones)
// =======================================================================

TableGroup "5.1 Identidad y permisos" {
  organizacion
  usuario
  rol
}

TableGroup "5.2 Geografía" {
  comuna
  direccion
}

TableGroup "5.3 Catálogo maestro" {
  categoria
  producto
}

TableGroup "5.4 Proveedores" {
  punto_retiro
  proveedor_cobertura
  proveedor_documento
}

TableGroup "5.5 Ofertas" {
  oferta
  oferta_precio_historial
}

TableGroup "5.6 Carro y órdenes" {
  carro
  orden
  orden_envio
  orden_linea
  calificacion
}

TableGroup "5.7 SII y liquidaciones" {
  documento_tributario
  liquidacion
  liquidacion_corrida
  liquidacion_solicitud
}

TableGroup "5.8 Analítica" {
  evento_analitico
}

TableGroup "5.9 Auditoría" {
  auditoria_log
  moderacion_caso
}

TableGroup "5.10 Integración de proveedores" {
  proveedor_api_token
  proveedor_webhook
  proveedor_webhook_entrega
}

TableGroup "5.11 Inventario del proveedor" {
  inventario_stock
  inventario_movimiento
}

TableGroup "5.12 Correo" {
  plantilla_correo
}

TableGroup "5.13 Tareas programadas" {
  tarea_programada
  tarea_ejecucion
}
