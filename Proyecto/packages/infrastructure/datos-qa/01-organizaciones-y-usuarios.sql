-- Datos de QA 01: proveedores y compradores nuevos, sus usuarios, cobertura y documentos
-- GENERADO por datos-qa/generar.ts: no editar a mano (cambiar el generador y regenerar).
-- Idempotente: aplicarlo dos veces no duplica filas. Va DESPUES del seed (pnpm db:seed).
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO `direccion` (`id`, `comuna_id`, `calle`, `numero`, `complemento`, `referencia`) VALUES
  (1000, 19, 'Av. Pajaritos', '4500', NULL, NULL),
  (1001, 5, 'Gran Avenida José Miguel Carrera', '11250', NULL, NULL),
  (1002, 25, 'Av. Américo Vespucio', '1755', NULL, NULL),
  (1003, 28, 'Av. Domingo Santa María', '3820', NULL, NULL),
  (1004, 1, 'San Pablo', '1230', NULL, NULL),
  (1005, 25, 'Av. Los Libertadores', '16500', 'Galpón 4', 'Recepción de mercadería por acceso de camiones, andén 2'),
  (1006, 23, 'Av. Nueva Providencia', '2110', NULL, NULL),
  (1007, 20, 'Av. Italia', '1480', NULL, NULL),
  (1008, 10, 'Av. Vicuña Mackenna Oriente', '7120', NULL, NULL),
  (1009, 33, 'Av. Concha y Toro', '3200', NULL, NULL),
  (1020, 19, 'Av. Pajaritos', '4500', 'Retiro de pedidos', NULL),
  (1021, 28, 'Av. Domingo Santa María', '3820', 'Retiro de pedidos', NULL)
AS nuevo ON DUPLICATE KEY UPDATE `comuna_id` = nuevo.`comuna_id`, `calle` = nuevo.`calle`, `numero` = nuevo.`numero`, `complemento` = nuevo.`complemento`, `referencia` = nuevo.`referencia`;

INSERT INTO `organizacion` (`id`, `tipo`, `razon_social`, `rut`, `nombre_fantasia`, `giro`, `email_contacto`, `telefono`, `direccion_id`, `estado`, `comision_pct`, `plazo_estandar_horas`, `plazo_fuera_region_horas`, `hora_corte`, `despacho_gratis_desde`, `ofrece_despacho`, `ofrece_retiro`, `entregas_a_tiempo_pct`, `banco`, `cuenta_bancaria`, `creada_en`) VALUES
  (1000, 'proveedor', 'Comercializadora Huerta del Maipo SpA', '76881204-7', 'Huerta del Maipo', 'Venta al por mayor de frutas y hortalizas', 'ventas@huertadelmaipo.test', '+56 2 2852 4410', 1000, 'activa', '7.00', 24, 72, '11:00:00', 60000, 1, 1, '97.20', 'Banco de Chile', '00-000-76881-01', '2026-07-12 00:00:00'),
  (1001, 'proveedor', 'Panificadora y Distribuidora Los Aromos Ltda.', '77412905-7', 'Panificadora Los Aromos', 'Elaboración y distribución de insumos de panadería', 'pedidos@losaromos.test', '+56 2 2555 7720', 1001, 'activa', '8.00', 48, 144, '13:00:00', 100000, 1, 0, '93.10', 'Banco Santander', '00-001-77412-02', '2026-07-18 00:00:00'),
  (1002, 'proveedor', 'Distribuidora Andina de Bebidas y Aseo S.A.', '96733118-K', 'Distribuidora Andina', 'Distribución de bebidas, artículos de aseo y desechables', 'comercial@andina-dist.test', '+56 2 2490 3300', 1002, 'activa', '6.50', 48, 144, '15:00:00', 180000, 1, 0, '89.40', 'BancoEstado', '00-002-96733-03', '2026-07-24 00:00:00'),
  (1003, 'proveedor', 'Comercial Carnes Austral Ltda.', '76298871-2', 'Carnes Austral', 'Venta al por mayor de carnes y productos cárnicos', 'ventas@carnesaustral.test', '+56 2 2640 1180', 1003, 'activa', '9.00', 24, 72, '12:00:00', 140000, 1, 1, '95.80', 'Banco BCI', '00-003-76298-04', '2026-07-30 00:00:00'),
  (1004, 'proveedor', 'Pesquera Caleta Sur SpA', '77650342-8', 'Pesquera Caleta Sur', 'Comercialización de pescados y mariscos', 'contacto@caletasur.test', '+56 9 7788 1203', 1004, 'en_revision', '9.00', 48, 144, '10:00:00', 120000, 1, 0, '0.00', 'Banco Itaú', '00-004-77650-05', '2026-08-05 00:00:00'),
  (1005, 'cliente', 'Servicios de Alimentación Los Libertadores S.A.', '96512007-6', 'Casino Los Libertadores', 'Casino y servicios de alimentación institucional', 'abastecimiento@casinolibertadores.test', '+56 2 2738 5500', 1005, 'activa', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-22 00:00:00'),
  (1006, 'cliente', 'Inmobiliaria y Hotelera Plaza Providencia Ltda.', '76455890-1', 'Hotel Plaza Providencia', 'Hotelería y restaurante', 'compras@hotelplazaprovidencia.test', '+56 2 2233 4100', 1006, 'activa', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-27 00:00:00'),
  (1007, 'cliente', 'Café Barrio Italia SpA', '77901553-K', 'Café Barrio Italia', 'Cafetería y pastelería', 'hola@cafebarrioitalia.test', '+56 9 6123 4455', 1007, 'activa', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-08-01 00:00:00'),
  (1008, 'cliente', 'Comercial Don Lucho E.I.R.L.', '76044781-1', 'Minimarket Don Lucho', 'Minimarket y almacén', 'donlucho@minimarket.test', '+56 9 8456 1290', 1008, 'activa', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-08-06 00:00:00'),
  (1009, 'cliente', 'Food Truck La Picá Rodante SpA', '77288116-9', 'La Picá Rodante', 'Venta de comida rápida en carro móvil', 'pedidos@lapicarodante.test', '+56 9 5544 7781', 1009, 'activa', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-08-11 00:00:00')
AS nuevo ON DUPLICATE KEY UPDATE `tipo` = nuevo.`tipo`, `razon_social` = nuevo.`razon_social`, `rut` = nuevo.`rut`, `nombre_fantasia` = nuevo.`nombre_fantasia`, `giro` = nuevo.`giro`, `email_contacto` = nuevo.`email_contacto`, `telefono` = nuevo.`telefono`, `direccion_id` = nuevo.`direccion_id`, `estado` = nuevo.`estado`, `comision_pct` = nuevo.`comision_pct`, `plazo_estandar_horas` = nuevo.`plazo_estandar_horas`, `plazo_fuera_region_horas` = nuevo.`plazo_fuera_region_horas`, `hora_corte` = nuevo.`hora_corte`, `despacho_gratis_desde` = nuevo.`despacho_gratis_desde`, `ofrece_despacho` = nuevo.`ofrece_despacho`, `ofrece_retiro` = nuevo.`ofrece_retiro`, `entregas_a_tiempo_pct` = nuevo.`entregas_a_tiempo_pct`, `banco` = nuevo.`banco`, `cuenta_bancaria` = nuevo.`cuenta_bancaria`, `creada_en` = nuevo.`creada_en`;

INSERT INTO `usuario` (`id`, `organizacion_id`, `rol_id`, `nombre`, `email`, `rut`, `telefono`, `hash_clave`, `mfa_estado`, `ultimo_acceso`, `estado`) VALUES
  (1000, 1000, 4, 'Ventas Huerta del Maipo', 'ventas@huertadelmaipo.test', NULL, '+56 2 2852 4410', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1001, 1001, 4, 'Ventas Panificadora Los Aromos', 'pedidos@losaromos.test', NULL, '+56 2 2555 7720', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1002, 1002, 4, 'Ventas Distribuidora Andina', 'comercial@andina-dist.test', NULL, '+56 2 2490 3300', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1003, 1003, 4, 'Ventas Carnes Austral', 'ventas@carnesaustral.test', NULL, '+56 2 2640 1180', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1004, 1004, 4, 'Ventas Pesquera Caleta Sur', 'contacto@caletasur.test', NULL, '+56 9 7788 1203', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'invitado'),
  (1005, 1005, 5, 'Abastecimiento Casino Los Libertadores', 'abastecimiento@casinolibertadores.test', NULL, '+56 2 2738 5500', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1006, 1006, 5, 'Compras Hotel Plaza Providencia', 'compras@hotelplazaprovidencia.test', NULL, '+56 2 2233 4100', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1007, 1007, 5, 'Café Barrio Italia', 'hola@cafebarrioitalia.test', NULL, '+56 9 6123 4455', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1008, 1008, 5, 'Luis Contreras', 'donlucho@minimarket.test', NULL, '+56 9 8456 1290', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo'),
  (1009, 1009, 5, 'La Picá Rodante', 'pedidos@lapicarodante.test', NULL, '+56 9 5544 7781', '$2b$10$CotizappDatosQAsemillOkgQm3qnIelrE2l5I9HJyZ1X3AY04KqW', 'inactivo', NULL, 'activo')
AS nuevo ON DUPLICATE KEY UPDATE `organizacion_id` = nuevo.`organizacion_id`, `rol_id` = nuevo.`rol_id`, `nombre` = nuevo.`nombre`, `email` = nuevo.`email`, `rut` = nuevo.`rut`, `telefono` = nuevo.`telefono`, `hash_clave` = nuevo.`hash_clave`, `mfa_estado` = nuevo.`mfa_estado`, `ultimo_acceso` = nuevo.`ultimo_acceso`, `estado` = nuevo.`estado`;

INSERT INTO `punto_retiro` (`id`, `proveedor_id`, `direccion_id`, `nombre`, `horario`, `activo`) VALUES
  (1000, 1000, 1020, 'Bodega Maipú', 'Lun a Sáb 06:00-14:00', 1),
  (1001, 1003, 1021, 'Planta Renca', 'Lun a Vie 07:00-15:30', 1)
AS nuevo ON DUPLICATE KEY UPDATE `proveedor_id` = nuevo.`proveedor_id`, `direccion_id` = nuevo.`direccion_id`, `nombre` = nuevo.`nombre`, `horario` = nuevo.`horario`, `activo` = nuevo.`activo`;

INSERT INTO `proveedor_cobertura` (`id`, `proveedor_id`, `comuna_id`, `region_codigo`, `costo_despacho`, `plazo_horas`) VALUES
  (1000, 1000, NULL, '13', 3990, 24),
  (1001, 1000, NULL, '05', 9980, 72),
  (1002, 1001, NULL, '13', 4490, 48),
  (1003, 1002, NULL, '13', 5490, 48),
  (1004, 1003, NULL, '13', 6490, 24),
  (1005, 1003, NULL, '05', 14980, 72),
  (1006, 1004, NULL, '13', 5990, 48)
AS nuevo ON DUPLICATE KEY UPDATE `proveedor_id` = nuevo.`proveedor_id`, `comuna_id` = nuevo.`comuna_id`, `region_codigo` = nuevo.`region_codigo`, `costo_despacho` = nuevo.`costo_despacho`, `plazo_horas` = nuevo.`plazo_horas`;

INSERT INTO `proveedor_documento` (`id`, `proveedor_id`, `tipo`, `url`, `vence_en`, `estado`, `revision_estado`, `revisado_por`, `revisado_en`, `motivo_rechazo`) VALUES
  (1000, 1000, 'inicio_actividades', 'https://storage.cotizapp.test/proveedores/1000/inicio_actividades.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-18 00:00:00', NULL),
  (1001, 1000, 'resolucion_sanitaria', 'https://storage.cotizapp.test/proveedores/1000/resolucion_sanitaria.pdf', '2027-02-28', 'al_dia', 'aprobado', 3, '2026-07-18 00:00:00', NULL),
  (1100, 1000, 'vigencia', 'https://storage.cotizapp.test/proveedores/1000/vigencia.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-18 00:00:00', NULL),
  (1002, 1001, 'inicio_actividades', 'https://storage.cotizapp.test/proveedores/1001/inicio_actividades.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-24 00:00:00', NULL),
  (1003, 1001, 'resolucion_sanitaria', 'https://storage.cotizapp.test/proveedores/1001/resolucion_sanitaria.pdf', '2027-04-28', 'al_dia', 'aprobado', 3, '2026-07-24 00:00:00', NULL),
  (1101, 1001, 'vigencia', 'https://storage.cotizapp.test/proveedores/1001/vigencia.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-24 00:00:00', NULL),
  (1004, 1002, 'inicio_actividades', 'https://storage.cotizapp.test/proveedores/1002/inicio_actividades.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-30 00:00:00', NULL),
  (1005, 1002, 'resolucion_sanitaria', 'https://storage.cotizapp.test/proveedores/1002/resolucion_sanitaria.pdf', '2026-12-15', 'por_vencer', 'aprobado', 3, '2026-07-30 00:00:00', NULL),
  (1102, 1002, 'vigencia', 'https://storage.cotizapp.test/proveedores/1002/vigencia.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-07-30 00:00:00', NULL),
  (1006, 1003, 'inicio_actividades', 'https://storage.cotizapp.test/proveedores/1003/inicio_actividades.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-08-05 00:00:00', NULL),
  (1007, 1003, 'resolucion_sanitaria', 'https://storage.cotizapp.test/proveedores/1003/resolucion_sanitaria.pdf', '2027-08-28', 'al_dia', 'aprobado', 3, '2026-08-05 00:00:00', NULL),
  (1103, 1003, 'vigencia', 'https://storage.cotizapp.test/proveedores/1003/vigencia.pdf', NULL, 'al_dia', 'aprobado', 3, '2026-08-05 00:00:00', NULL),
  (1008, 1004, 'inicio_actividades', 'https://storage.cotizapp.test/proveedores/1004/inicio_actividades.pdf', NULL, 'al_dia', 'pendiente', NULL, NULL, NULL),
  (1009, 1004, 'resolucion_sanitaria', 'https://storage.cotizapp.test/proveedores/1004/resolucion_sanitaria.pdf', '2027-10-28', 'al_dia', 'pendiente', NULL, NULL, NULL),
  (1104, 1004, 'vigencia', 'https://storage.cotizapp.test/proveedores/1004/vigencia.pdf', NULL, 'al_dia', 'pendiente', NULL, NULL, NULL)
AS nuevo ON DUPLICATE KEY UPDATE `proveedor_id` = nuevo.`proveedor_id`, `tipo` = nuevo.`tipo`, `url` = nuevo.`url`, `vence_en` = nuevo.`vence_en`, `estado` = nuevo.`estado`, `revision_estado` = nuevo.`revision_estado`, `revisado_por` = nuevo.`revisado_por`, `revisado_en` = nuevo.`revisado_en`, `motivo_rechazo` = nuevo.`motivo_rechazo`;

INSERT INTO `auditoria_log` (`id`, `usuario_id`, `entidad`, `entidad_id`, `accion`, `datos_antes`, `datos_despues`, `ip`, `creado_en`) VALUES
  (1000, 1, 'organizacion', 1000, 'aprobar', '{"estado":"en_revision"}', '{"estado":"activa"}', NULL, '2026-07-19 00:00:00'),
  (1001, 1, 'organizacion', 1001, 'aprobar', '{"estado":"en_revision"}', '{"estado":"activa"}', NULL, '2026-07-25 00:00:00'),
  (1002, 1, 'organizacion', 1002, 'aprobar', '{"estado":"en_revision"}', '{"estado":"activa"}', NULL, '2026-07-31 00:00:00'),
  (1003, 1, 'organizacion', 1003, 'aprobar', '{"estado":"en_revision"}', '{"estado":"activa"}', NULL, '2026-08-06 00:00:00')
AS nuevo ON DUPLICATE KEY UPDATE `usuario_id` = nuevo.`usuario_id`, `entidad` = nuevo.`entidad`, `entidad_id` = nuevo.`entidad_id`, `accion` = nuevo.`accion`, `datos_antes` = nuevo.`datos_antes`, `datos_despues` = nuevo.`datos_despues`, `ip` = nuevo.`ip`, `creado_en` = nuevo.`creado_en`;

INSERT INTO `moderacion_caso` (`id`, `tipo`, `entidad`, `entidad_id`, `detalle`, `estado`, `asignado_a`, `creado_en`, `resuelto_en`) VALUES
  (1000, 'alta_proveedor', 'organizacion', 1004, 'Solicitud de alta de Pesquera Caleta Sur: falta revisar inicio de actividades y resolución sanitaria', 'abierto', 3, '2026-11-17 12:00:00', NULL)
AS nuevo ON DUPLICATE KEY UPDATE `tipo` = nuevo.`tipo`, `entidad` = nuevo.`entidad`, `entidad_id` = nuevo.`entidad_id`, `detalle` = nuevo.`detalle`, `estado` = nuevo.`estado`, `asignado_a` = nuevo.`asignado_a`, `creado_en` = nuevo.`creado_en`, `resuelto_en` = nuevo.`resuelto_en`;

COMMIT;
