-- Esquema de desarrollo del MySQL de Docker: el resultado EXACTO de aplicar
-- packages/infrastructure/migrations (0000 en adelante), con particiones,
-- FULLTEXT, CHECK, indices, FKs y __drizzle_migrations con sus filas, asi que
-- un `db:migrate` posterior no aplica nada.
--
-- NO EDITAR A MANO. Se genera con:
--   cd packages/infrastructure && bash scripts/generar-schema-init.sh
-- y se regenera cada vez que se agrega una migracion.
--
-- MySQL lo ejecuta solo en el primer arranque (volumen de datos vacio), sobre
-- la base MYSQL_DATABASE. Las particiones de evento_analitico llegan hasta las
-- que crea 0001; despues del arranque, `pnpm db:particiones` agrega los meses
-- que falten.


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `auditoria_log` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `usuario_id` bigint DEFAULT NULL,
  `entidad` varchar(60) NOT NULL,
  `entidad_id` bigint NOT NULL,
  `accion` enum('crear','editar','eliminar','aprobar','suspender','reembolsar') NOT NULL,
  `datos_antes` json DEFAULT NULL,
  `datos_despues` json DEFAULT NULL,
  `ip` varbinary(16) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `auditoria_log_usuario_id_usuario_id_fk` (`usuario_id`),
  KEY `auditoria_log_entidad_idx` (`entidad`),
  KEY `auditoria_log_creado_en_idx` (`creado_en`),
  CONSTRAINT `auditoria_log_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `calificacion` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `orden_envio_id` bigint NOT NULL,
  `usuario_id` bigint NOT NULL,
  `puntaje` tinyint unsigned NOT NULL,
  `comentario` varchar(500) DEFAULT NULL,
  `creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_calificacion_orden_envio` (`orden_envio_id`),
  KEY `calificacion_usuario_id_usuario_id_fk` (`usuario_id`),
  CONSTRAINT `calificacion_orden_envio_id_orden_envio_id_fk` FOREIGN KEY (`orden_envio_id`) REFERENCES `orden_envio` (`id`),
  CONSTRAINT `calificacion_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`),
  CONSTRAINT `ck_calificacion_puntaje` CHECK ((`puntaje` between 1 and 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `carro` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `usuario_id` bigint NOT NULL,
  `estado` enum('abierto','convertido','abandonado') NOT NULL DEFAULT 'abierto',
  `items` json NOT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `carro_usuario_id_usuario_id_fk` (`usuario_id`),
  KEY `carro_estado_idx` (`estado`),
  CONSTRAINT `carro_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categoria` (
  `id` smallint NOT NULL AUTO_INCREMENT,
  `padre_id` smallint DEFAULT NULL,
  `nombre` varchar(80) NOT NULL,
  `slug` varchar(80) NOT NULL,
  `orden` smallint DEFAULT NULL,
  `estado` enum('activa','oculta') NOT NULL DEFAULT 'activa',
  PRIMARY KEY (`id`),
  UNIQUE KEY `categoria_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `comuna` (
  `id` smallint NOT NULL AUTO_INCREMENT,
  `codigo` varchar(8) NOT NULL,
  `nombre` varchar(80) NOT NULL,
  `region_codigo` varchar(8) NOT NULL,
  `region_nombre` varchar(80) NOT NULL,
  `region_orden` smallint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `comuna_codigo_unique` (`codigo`),
  KEY `comuna_nombre_idx` (`nombre`),
  KEY `comuna_region_codigo_idx` (`region_codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `direccion` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `comuna_id` smallint NOT NULL,
  `calle` varchar(160) NOT NULL,
  `numero` varchar(20) DEFAULT NULL,
  `complemento` varchar(80) DEFAULT NULL,
  `referencia` varchar(240) DEFAULT NULL,
  `latitud` decimal(9,6) DEFAULT NULL,
  `longitud` decimal(9,6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `direccion_comuna_id_comuna_id_fk` (`comuna_id`),
  CONSTRAINT `direccion_comuna_id_comuna_id_fk` FOREIGN KEY (`comuna_id`) REFERENCES `comuna` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `documento_tributario` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tipo_dte` smallint NOT NULL,
  `folio` int unsigned NOT NULL,
  `orden_id` bigint DEFAULT NULL,
  `orden_envio_id` bigint DEFAULT NULL,
  `emisor_rut` varchar(12) NOT NULL,
  `receptor_rut` varchar(12) DEFAULT NULL,
  `neto` int unsigned DEFAULT NULL,
  `iva` int unsigned DEFAULT NULL,
  `total` int unsigned NOT NULL,
  `track_id_sii` varchar(40) DEFAULT NULL,
  `estado_sii` enum('pendiente','enviado','aceptado','rechazado') NOT NULL DEFAULT 'pendiente',
  `xml_url` varchar(300) DEFAULT NULL,
  `pdf_url` varchar(300) DEFAULT NULL,
  `emitido_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `documento_tributario_folio_uq` (`tipo_dte`,`folio`,`emisor_rut`),
  KEY `documento_tributario_orden_id_orden_id_fk` (`orden_id`),
  KEY `documento_tributario_orden_envio_id_orden_envio_id_fk` (`orden_envio_id`),
  KEY `documento_tributario_tipo_dte_idx` (`tipo_dte`),
  KEY `documento_tributario_estado_sii_idx` (`estado_sii`),
  CONSTRAINT `documento_tributario_orden_envio_id_orden_envio_id_fk` FOREIGN KEY (`orden_envio_id`) REFERENCES `orden_envio` (`id`),
  CONSTRAINT `documento_tributario_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `evento_analitico` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tipo_evento` enum('vista_producto','click_oferta','busqueda') NOT NULL,
  `producto_id` bigint DEFAULT NULL,
  `oferta_id` bigint DEFAULT NULL,
  `usuario_id` bigint DEFAULT NULL,
  `sesion_id` char(36) NOT NULL,
  `comuna_id` smallint DEFAULT NULL,
  `origen` enum('catalogo','busqueda','directo') DEFAULT NULL,
  `convirtio` tinyint DEFAULT NULL,
  `termino` varchar(160) DEFAULT NULL,
  `resultados` smallint unsigned DEFAULT NULL,
  `detalle` json DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`,`creado_en`),
  KEY `evento_analitico_sesion_id_idx` (`sesion_id`),
  KEY `evento_analitico_creado_en_idx` (`creado_en`),
  KEY `ix_evento_analitico_tipo_evento` (`tipo_evento`,`creado_en`),
  KEY `ix_evento_analitico_producto_id` (`producto_id`,`tipo_evento`,`creado_en`),
  KEY `ix_evento_analitico_oferta_id` (`oferta_id`,`creado_en`,`convirtio`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
/*!50500 PARTITION BY RANGE  COLUMNS(creado_en)
(PARTITION p_anterior VALUES LESS THAN ('2026-09-01') ENGINE = InnoDB,
 PARTITION p202609 VALUES LESS THAN ('2026-10-01') ENGINE = InnoDB,
 PARTITION p202610 VALUES LESS THAN ('2026-11-01') ENGINE = InnoDB,
 PARTITION p202611 VALUES LESS THAN ('2026-12-01') ENGINE = InnoDB,
 PARTITION p202612 VALUES LESS THAN ('2027-01-01') ENGINE = InnoDB,
 PARTITION p202701 VALUES LESS THAN ('2027-02-01') ENGINE = InnoDB,
 PARTITION p202702 VALUES LESS THAN ('2027-03-01') ENGINE = InnoDB,
 PARTITION pmax VALUES LESS THAN (MAXVALUE) ENGINE = InnoDB) */;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventario_movimiento` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `producto_id` bigint NOT NULL,
  `tipo` enum('entrada','venta_local','venta_cotizapp','ajuste') NOT NULL,
  `cantidad` int NOT NULL,
  `cajas_resultantes` int unsigned NOT NULL,
  `nota` varchar(160) DEFAULT NULL,
  `orden_id` bigint DEFAULT NULL,
  `usuario_id` bigint DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventario_movimiento_orden_uq` (`orden_id`,`tipo`,`proveedor_id`,`producto_id`),
  KEY `inventario_movimiento_producto_id_producto_id_fk` (`producto_id`),
  KEY `inventario_movimiento_usuario_id_usuario_id_fk` (`usuario_id`),
  KEY `ix_inventario_movimiento_proveedor` (`proveedor_id`,`creado_en`),
  CONSTRAINT `inventario_movimiento_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden` (`id`),
  CONSTRAINT `inventario_movimiento_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`id`),
  CONSTRAINT `inventario_movimiento_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `inventario_movimiento_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventario_stock` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `producto_id` bigint NOT NULL,
  `cajas` int unsigned NOT NULL DEFAULT '0',
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventario_stock_proveedor_producto_uq` (`proveedor_id`,`producto_id`),
  KEY `inventario_stock_producto_id_producto_id_fk` (`producto_id`),
  CONSTRAINT `inventario_stock_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`id`),
  CONSTRAINT `inventario_stock_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `liquidacion` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `periodo_desde` date NOT NULL,
  `periodo_hasta` date NOT NULL,
  `monto_bruto` int unsigned NOT NULL,
  `comision` int unsigned NOT NULL,
  `monto_neto` int unsigned NOT NULL,
  `estado` enum('pendiente','pagada') NOT NULL DEFAULT 'pendiente',
  `pagada_en` datetime DEFAULT NULL,
  `tipo` enum('semanal','anticipada') NOT NULL DEFAULT 'semanal',
  `comision_anticipo` int unsigned NOT NULL DEFAULT '0',
  `corrida_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `liquidacion_estado_idx` (`estado`),
  KEY `liquidacion_corrida_id_liquidacion_corrida_id_fk` (`corrida_id`),
  KEY `liquidacion_proveedor_tipo_estado_idx` (`proveedor_id`,`tipo`,`estado`),
  CONSTRAINT `liquidacion_corrida_id_liquidacion_corrida_id_fk` FOREIGN KEY (`corrida_id`) REFERENCES `liquidacion_corrida` (`id`),
  CONSTRAINT `liquidacion_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `liquidacion_corrida` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tipo` enum('semanal','anticipada') NOT NULL,
  `origen` enum('tarea','manual','proveedor') NOT NULL,
  `periodo_desde` date NOT NULL,
  `periodo_hasta` date NOT NULL,
  `cantidad` int unsigned NOT NULL DEFAULT '0',
  `monto_neto` int unsigned NOT NULL DEFAULT '0',
  `creada_por` bigint DEFAULT NULL,
  `creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `correo_enviado_a` varchar(400) DEFAULT NULL,
  `correo_enviado_en` datetime DEFAULT NULL,
  `correo_error` varchar(300) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `liquidacion_corrida_creada_por_usuario_id_fk` (`creada_por`),
  KEY `liquidacion_corrida_creada_en_idx` (`creada_en`),
  CONSTRAINT `liquidacion_corrida_creada_por_usuario_id_fk` FOREIGN KEY (`creada_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `liquidacion_solicitud` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `estado` enum('pendiente','aprobada','rechazada','cancelada') NOT NULL DEFAULT 'pendiente',
  `cantidad_envios` int unsigned NOT NULL,
  `monto_bruto` int unsigned NOT NULL,
  `comision` int unsigned NOT NULL,
  `comision_anticipo` int unsigned NOT NULL,
  `monto_neto` int unsigned NOT NULL,
  `envios` json NOT NULL,
  `solicitada_por` bigint DEFAULT NULL,
  `solicitada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resuelta_por` bigint DEFAULT NULL,
  `resuelta_en` datetime DEFAULT NULL,
  `motivo_rechazo` varchar(300) DEFAULT NULL,
  `liquidacion_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `liquidacion_solicitud_solicitada_por_usuario_id_fk` (`solicitada_por`),
  KEY `liquidacion_solicitud_resuelta_por_usuario_id_fk` (`resuelta_por`),
  KEY `liquidacion_solicitud_liquidacion_id_liquidacion_id_fk` (`liquidacion_id`),
  KEY `liquidacion_solicitud_proveedor_estado_idx` (`proveedor_id`,`estado`),
  KEY `liquidacion_solicitud_estado_fecha_idx` (`estado`,`solicitada_en`),
  CONSTRAINT `liquidacion_solicitud_liquidacion_id_liquidacion_id_fk` FOREIGN KEY (`liquidacion_id`) REFERENCES `liquidacion` (`id`),
  CONSTRAINT `liquidacion_solicitud_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `liquidacion_solicitud_resuelta_por_usuario_id_fk` FOREIGN KEY (`resuelta_por`) REFERENCES `usuario` (`id`),
  CONSTRAINT `liquidacion_solicitud_solicitada_por_usuario_id_fk` FOREIGN KEY (`solicitada_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `moderacion_caso` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tipo` enum('alta_proveedor','ficha_duplicada','precio_fuera_rango','reembolso') NOT NULL,
  `entidad` varchar(60) NOT NULL,
  `entidad_id` bigint NOT NULL,
  `detalle` varchar(300) DEFAULT NULL,
  `estado` enum('abierto','resuelto','descartado') NOT NULL DEFAULT 'abierto',
  `asignado_a` bigint DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resuelto_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `moderacion_caso_asignado_a_usuario_id_fk` (`asignado_a`),
  KEY `moderacion_caso_tipo_idx` (`tipo`),
  KEY `moderacion_caso_estado_idx` (`estado`),
  CONSTRAINT `moderacion_caso_asignado_a_usuario_id_fk` FOREIGN KEY (`asignado_a`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `oferta` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `producto_id` bigint NOT NULL,
  `proveedor_id` bigint NOT NULL,
  `precio_unitario` int unsigned NOT NULL,
  `unidades_por_caja` smallint unsigned DEFAULT NULL,
  `cajas_disponibles` int unsigned DEFAULT NULL,
  `cajas_iniciales` int unsigned DEFAULT NULL,
  `minimo_compra` smallint unsigned DEFAULT NULL,
  `plazo_horas` smallint DEFAULT NULL,
  `modalidad_entrega` enum('despacho','retiro','ambos') NOT NULL,
  `notas_cliente` varchar(240) DEFAULT NULL,
  `estado` enum('borrador','publicada','pausada') NOT NULL DEFAULT 'borrador',
  `actualizada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `oferta_producto_proveedor_uq` (`producto_id`,`proveedor_id`),
  KEY `oferta_proveedor_id_organizacion_id_fk` (`proveedor_id`),
  KEY `ix_oferta_comparador` (`producto_id`,`precio_unitario`),
  KEY `oferta_estado_idx` (`estado`),
  CONSTRAINT `oferta_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`id`),
  CONSTRAINT `oferta_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `oferta_precio_historial` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `oferta_id` bigint NOT NULL,
  `precio_anterior` int unsigned DEFAULT NULL,
  `precio_nuevo` int unsigned DEFAULT NULL,
  `cajas_anteriores` int unsigned DEFAULT NULL,
  `cajas_nuevas` int unsigned DEFAULT NULL,
  `motivo` varchar(120) DEFAULT NULL,
  `cambiado_por` bigint DEFAULT NULL,
  `cambiado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `oferta_precio_historial_oferta_id_oferta_id_fk` (`oferta_id`),
  KEY `oferta_precio_historial_cambiado_por_usuario_id_fk` (`cambiado_por`),
  KEY `oferta_precio_historial_cambiado_en_idx` (`cambiado_en`),
  CONSTRAINT `oferta_precio_historial_cambiado_por_usuario_id_fk` FOREIGN KEY (`cambiado_por`) REFERENCES `usuario` (`id`),
  CONSTRAINT `oferta_precio_historial_oferta_id_oferta_id_fk` FOREIGN KEY (`oferta_id`) REFERENCES `oferta` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orden` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `codigo` varchar(16) NOT NULL,
  `usuario_id` bigint NOT NULL,
  `organizacion_id` bigint NOT NULL,
  `direccion_entrega_id` bigint DEFAULT NULL,
  `subtotal` int unsigned NOT NULL,
  `costo_despacho_total` int unsigned NOT NULL,
  `comision_total` int unsigned NOT NULL,
  `total` int unsigned NOT NULL,
  `requiere_factura` tinyint NOT NULL DEFAULT '0',
  `estado` enum('pendiente_pago','pagada','en_preparacion','despachada','entregada','reembolsada') NOT NULL DEFAULT 'pendiente_pago',
  `medio_pago` enum('tarjeta','transferencia','linea_credito') DEFAULT NULL,
  `estado_pago` enum('autorizado','pagado','fallido','reembolsado') NOT NULL DEFAULT 'autorizado',
  `referencia_pasarela` varchar(80) DEFAULT NULL,
  `creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `pagado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `orden_codigo_unique` (`codigo`),
  KEY `orden_usuario_id_usuario_id_fk` (`usuario_id`),
  KEY `orden_organizacion_id_organizacion_id_fk` (`organizacion_id`),
  KEY `orden_direccion_entrega_id_direccion_id_fk` (`direccion_entrega_id`),
  KEY `orden_estado_idx` (`estado`),
  KEY `ix_orden_estado_pago` (`estado_pago`,`creada_en`),
  CONSTRAINT `orden_direccion_entrega_id_direccion_id_fk` FOREIGN KEY (`direccion_entrega_id`) REFERENCES `direccion` (`id`),
  CONSTRAINT `orden_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `orden_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orden_envio` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `orden_id` bigint NOT NULL,
  `proveedor_id` bigint NOT NULL,
  `modalidad` enum('despacho','retiro') NOT NULL,
  `punto_retiro_id` bigint DEFAULT NULL,
  `direccion_entrega_id` bigint DEFAULT NULL,
  `plazo_horas` smallint DEFAULT NULL,
  `costo_despacho` int unsigned DEFAULT NULL,
  `subtotal` int unsigned NOT NULL,
  `comision_pct` decimal(5,2) NOT NULL,
  `comision_monto` int unsigned NOT NULL,
  `estado` enum('por_despachar','en_preparacion','listo_retiro','despachado','entregado','cancelado') NOT NULL DEFAULT 'por_despachar',
  `liquidacion_id` bigint DEFAULT NULL,
  `monto_bruto_liquidado` int unsigned DEFAULT NULL,
  `comision_liquidada` int unsigned DEFAULT NULL,
  `monto_neto_liquidado` int unsigned DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `solicitud_anticipo_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `orden_envio_orden_id_orden_id_fk` (`orden_id`),
  KEY `orden_envio_punto_retiro_id_punto_retiro_id_fk` (`punto_retiro_id`),
  KEY `orden_envio_direccion_entrega_id_direccion_id_fk` (`direccion_entrega_id`),
  KEY `orden_envio_liquidacion_id_liquidacion_id_fk` (`liquidacion_id`),
  KEY `orden_envio_proveedor_estado_idx` (`proveedor_id`,`estado`),
  KEY `orden_envio_solicitud_anticipo_idx` (`solicitud_anticipo_id`),
  CONSTRAINT `orden_envio_direccion_entrega_id_direccion_id_fk` FOREIGN KEY (`direccion_entrega_id`) REFERENCES `direccion` (`id`),
  CONSTRAINT `orden_envio_liquidacion_id_liquidacion_id_fk` FOREIGN KEY (`liquidacion_id`) REFERENCES `liquidacion` (`id`),
  CONSTRAINT `orden_envio_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden` (`id`),
  CONSTRAINT `orden_envio_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `orden_envio_punto_retiro_id_punto_retiro_id_fk` FOREIGN KEY (`punto_retiro_id`) REFERENCES `punto_retiro` (`id`),
  CONSTRAINT `orden_envio_solicitud_anticipo_id_liquidacion_solicitud_id_fk` FOREIGN KEY (`solicitud_anticipo_id`) REFERENCES `liquidacion_solicitud` (`id`),
  CONSTRAINT `ck_orden_envio_destino` CHECK ((((`modalidad` = _utf8mb4'retiro') and (`punto_retiro_id` is not null) and (`direccion_entrega_id` is null)) or ((`modalidad` = _utf8mb4'despacho') and (`direccion_entrega_id` is not null) and (`punto_retiro_id` is null))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orden_linea` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `orden_envio_id` bigint NOT NULL,
  `oferta_id` bigint NOT NULL,
  `producto_id` bigint NOT NULL,
  `nombre_producto` varchar(180) NOT NULL,
  `formato` varchar(80) DEFAULT NULL,
  `precio_unitario` int unsigned NOT NULL,
  `cantidad` int unsigned NOT NULL,
  `total_linea` int unsigned NOT NULL,
  `anulada_en` datetime DEFAULT NULL,
  `motivo_anulacion` enum('sin_stock','producto_danado','error_precio','otro') DEFAULT NULL,
  `detalle_anulacion` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `orden_linea_orden_envio_id_orden_envio_id_fk` (`orden_envio_id`),
  KEY `orden_linea_oferta_id_oferta_id_fk` (`oferta_id`),
  KEY `orden_linea_producto_id_producto_id_fk` (`producto_id`),
  CONSTRAINT `orden_linea_oferta_id_oferta_id_fk` FOREIGN KEY (`oferta_id`) REFERENCES `oferta` (`id`),
  CONSTRAINT `orden_linea_orden_envio_id_orden_envio_id_fk` FOREIGN KEY (`orden_envio_id`) REFERENCES `orden_envio` (`id`) ON DELETE CASCADE,
  CONSTRAINT `orden_linea_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `organizacion` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tipo` enum('cliente','proveedor','interna') NOT NULL,
  `razon_social` varchar(180) NOT NULL,
  `rut` varchar(12) NOT NULL,
  `nombre_fantasia` varchar(180) DEFAULT NULL,
  `giro` varchar(180) DEFAULT NULL,
  `email_contacto` varchar(160) DEFAULT NULL,
  `telefono` varchar(24) DEFAULT NULL,
  `direccion_id` bigint DEFAULT NULL,
  `estado` enum('activa','en_revision','suspendida') NOT NULL DEFAULT 'en_revision',
  `comision_pct` decimal(5,2) DEFAULT NULL,
  `plazo_estandar_horas` smallint DEFAULT NULL,
  `plazo_fuera_region_horas` smallint DEFAULT NULL,
  `hora_corte` time DEFAULT NULL,
  `despacho_gratis_desde` int unsigned DEFAULT NULL,
  `ofrece_despacho` tinyint DEFAULT NULL,
  `ofrece_retiro` tinyint DEFAULT NULL,
  `entregas_a_tiempo_pct` decimal(5,2) DEFAULT NULL,
  `banco` varchar(60) DEFAULT NULL,
  `cuenta_bancaria` varchar(40) DEFAULT NULL,
  `creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `tipo_cuenta_bancaria` enum('corriente','vista','ahorro','rut') DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `organizacion_rut_unique` (`rut`),
  KEY `organizacion_direccion_id_direccion_id_fk` (`direccion_id`),
  KEY `organizacion_tipo_idx` (`tipo`),
  KEY `organizacion_razon_social_idx` (`razon_social`),
  FULLTEXT KEY `organizacion_busqueda_ft` (`razon_social`,`nombre_fantasia`),
  CONSTRAINT `organizacion_direccion_id_direccion_id_fk` FOREIGN KEY (`direccion_id`) REFERENCES `direccion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `plantilla_correo` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clave` varchar(60) NOT NULL,
  `nombre` varchar(120) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `asunto` varchar(200) NOT NULL,
  `cuerpo_html` text NOT NULL,
  `cuerpo_texto` text,
  `activa` tinyint NOT NULL DEFAULT '1',
  `variables` json NOT NULL,
  `actualizado_por` bigint DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_plantilla_correo_clave` (`clave`),
  KEY `plantilla_correo_actualizado_por_usuario_id_fk` (`actualizado_por`),
  CONSTRAINT `plantilla_correo_actualizado_por_usuario_id_fk` FOREIGN KEY (`actualizado_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `producto` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `categoria_id` smallint NOT NULL,
  `sku` varchar(24) NOT NULL,
  `ean` varchar(14) DEFAULT NULL,
  `nombre` varchar(180) NOT NULL,
  `marca` varchar(80) DEFAULT NULL,
  `formato` varchar(80) DEFAULT NULL,
  `contenido` decimal(10,3) DEFAULT NULL,
  `unidad` enum('kg','L','unidad') NOT NULL,
  `descripcion` text,
  `precio_referencia` int unsigned DEFAULT NULL,
  `tope_sobre_referencia_pct` smallint DEFAULT NULL,
  `imagenes` json DEFAULT NULL,
  `estado` enum('borrador','publicado','archivado') NOT NULL DEFAULT 'borrador',
  `creado_por` bigint DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `producto_sku_unique` (`sku`),
  UNIQUE KEY `producto_ean_unique` (`ean`),
  KEY `producto_categoria_id_categoria_id_fk` (`categoria_id`),
  KEY `producto_creado_por_usuario_id_fk` (`creado_por`),
  KEY `producto_estado_idx` (`estado`),
  FULLTEXT KEY `ix_producto_nombre_fulltext` (`nombre`),
  CONSTRAINT `producto_categoria_id_categoria_id_fk` FOREIGN KEY (`categoria_id`) REFERENCES `categoria` (`id`),
  CONSTRAINT `producto_creado_por_usuario_id_fk` FOREIGN KEY (`creado_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `proveedor_api_token` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `organizacion_id` bigint NOT NULL,
  `nombre` varchar(80) NOT NULL,
  `prefijo` varchar(16) NOT NULL,
  `token_hash` char(64) NOT NULL,
  `creado_por` bigint NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ultimo_uso_en` datetime DEFAULT NULL,
  `revocado_en` datetime DEFAULT NULL,
  `revocado_por` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_proveedor_api_token_hash` (`token_hash`),
  KEY `proveedor_api_token_creado_por_usuario_id_fk` (`creado_por`),
  KEY `proveedor_api_token_revocado_por_usuario_id_fk` (`revocado_por`),
  KEY `ix_proveedor_api_token_organizacion` (`organizacion_id`,`revocado_en`),
  CONSTRAINT `proveedor_api_token_creado_por_usuario_id_fk` FOREIGN KEY (`creado_por`) REFERENCES `usuario` (`id`),
  CONSTRAINT `proveedor_api_token_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `proveedor_api_token_revocado_por_usuario_id_fk` FOREIGN KEY (`revocado_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `proveedor_cobertura` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `comuna_id` smallint DEFAULT NULL,
  `region_codigo` varchar(8) NOT NULL,
  `costo_despacho` int unsigned NOT NULL,
  `plazo_horas` smallint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `proveedor_cobertura_prov_region_comuna_uq` (`proveedor_id`,`region_codigo`,`comuna_id`),
  KEY `proveedor_cobertura_comuna_id_comuna_id_fk` (`comuna_id`),
  CONSTRAINT `proveedor_cobertura_comuna_id_comuna_id_fk` FOREIGN KEY (`comuna_id`) REFERENCES `comuna` (`id`),
  CONSTRAINT `proveedor_cobertura_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `proveedor_documento` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `tipo` enum('inicio_actividades','resolucion_sanitaria','vigencia') NOT NULL,
  `url` varchar(300) NOT NULL,
  `vence_en` date DEFAULT NULL,
  `estado` enum('al_dia','por_vencer','vencido') NOT NULL DEFAULT 'al_dia',
  `revision_estado` enum('pendiente','aprobado','rechazado') NOT NULL DEFAULT 'pendiente',
  `revisado_por` bigint DEFAULT NULL,
  `revisado_en` datetime DEFAULT NULL,
  `motivo_rechazo` varchar(240) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `proveedor_documento_proveedor_id_organizacion_id_fk` (`proveedor_id`),
  KEY `proveedor_documento_revisado_por_usuario_id_fk` (`revisado_por`),
  KEY `proveedor_documento_vence_en_idx` (`vence_en`),
  CONSTRAINT `proveedor_documento_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `proveedor_documento_revisado_por_usuario_id_fk` FOREIGN KEY (`revisado_por`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `proveedor_webhook` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `organizacion_id` bigint NOT NULL,
  `url` varchar(500) NOT NULL,
  `secreto` varchar(80) NOT NULL,
  `activo` tinyint NOT NULL DEFAULT '1',
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_por` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_proveedor_webhook_organizacion` (`organizacion_id`),
  KEY `proveedor_webhook_actualizado_por_usuario_id_fk` (`actualizado_por`),
  CONSTRAINT `proveedor_webhook_actualizado_por_usuario_id_fk` FOREIGN KEY (`actualizado_por`) REFERENCES `usuario` (`id`),
  CONSTRAINT `proveedor_webhook_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `proveedor_webhook_entrega` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `organizacion_id` bigint NOT NULL,
  `evento` varchar(40) NOT NULL,
  `orden_id` bigint DEFAULT NULL,
  `payload` mediumtext NOT NULL,
  `estado` enum('pendiente','enviando','entregada','fallida') NOT NULL DEFAULT 'pendiente',
  `intentos` smallint unsigned NOT NULL DEFAULT '0',
  `proximo_intento_en` datetime DEFAULT NULL,
  `ultimo_intento_en` datetime DEFAULT NULL,
  `ultimo_codigo_http` smallint unsigned DEFAULT NULL,
  `ultimo_error` varchar(300) DEFAULT NULL,
  `entregada_en` datetime DEFAULT NULL,
  `creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_proveedor_webhook_entrega_evento` (`organizacion_id`,`evento`,`orden_id`),
  KEY `proveedor_webhook_entrega_orden_id_orden_id_fk` (`orden_id`),
  KEY `ix_proveedor_webhook_entrega_cola` (`estado`,`proximo_intento_en`),
  KEY `ix_proveedor_webhook_entrega_organizacion` (`organizacion_id`,`creada_en`),
  CONSTRAINT `proveedor_webhook_entrega_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden` (`id`),
  CONSTRAINT `proveedor_webhook_entrega_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `punto_retiro` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `proveedor_id` bigint NOT NULL,
  `direccion_id` bigint NOT NULL,
  `nombre` varchar(120) NOT NULL,
  `horario` varchar(180) DEFAULT NULL,
  `activo` tinyint NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `punto_retiro_proveedor_id_organizacion_id_fk` (`proveedor_id`),
  KEY `punto_retiro_direccion_id_direccion_id_fk` (`direccion_id`),
  CONSTRAINT `punto_retiro_direccion_id_direccion_id_fk` FOREIGN KEY (`direccion_id`) REFERENCES `direccion` (`id`),
  CONSTRAINT `punto_retiro_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rol` (
  `id` smallint NOT NULL AUTO_INCREMENT,
  `codigo` varchar(40) NOT NULL,
  `nombre` varchar(80) NOT NULL,
  `descripcion` varchar(240) DEFAULT NULL,
  `es_sistema` tinyint NOT NULL DEFAULT '0',
  `permisos` json NOT NULL,
  `permisos_actualizado_por` bigint DEFAULT NULL,
  `permisos_actualizado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rol_codigo_unique` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tarea_ejecucion` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tarea_id` smallint NOT NULL,
  `inicio` datetime(3) NOT NULL,
  `fin` datetime(3) DEFAULT NULL,
  `estado` enum('en_curso','ok','error') NOT NULL DEFAULT 'en_curso',
  `origen` enum('planificador','manual','cron') NOT NULL,
  `usuario_id` bigint DEFAULT NULL,
  `duracion_ms` int unsigned DEFAULT NULL,
  `resumen` varchar(500) DEFAULT NULL,
  `error` varchar(1000) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `tarea_ejecucion_usuario_id_usuario_id_fk` (`usuario_id`),
  KEY `ix_tarea_ejecucion_tarea` (`tarea_id`,`id`),
  KEY `ix_tarea_ejecucion_inicio` (`inicio`),
  CONSTRAINT `tarea_ejecucion_tarea_id_tarea_programada_id_fk` FOREIGN KEY (`tarea_id`) REFERENCES `tarea_programada` (`id`),
  CONSTRAINT `tarea_ejecucion_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tarea_programada` (
  `id` smallint NOT NULL AUTO_INCREMENT,
  `clave` varchar(40) NOT NULL,
  `nombre` varchar(80) NOT NULL,
  `descripcion` varchar(240) NOT NULL,
  `expresion_cron` varchar(120) NOT NULL,
  `zona_horaria` varchar(60) NOT NULL DEFAULT 'America/Santiago',
  `activa` tinyint NOT NULL DEFAULT '1',
  `en_ejecucion` tinyint NOT NULL DEFAULT '0',
  `bloqueada_desde` datetime(3) DEFAULT NULL,
  `ultima_ejecucion` datetime DEFAULT NULL,
  `ultimo_resultado` enum('ok','error') DEFAULT NULL,
  `ultima_duracion_ms` int unsigned DEFAULT NULL,
  `ultimo_resumen` varchar(500) DEFAULT NULL,
  `proxima_ejecucion` datetime DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tarea_programada_clave_unique` (`clave`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `usuario` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `organizacion_id` bigint NOT NULL,
  `rol_id` smallint NOT NULL,
  `nombre` varchar(120) NOT NULL,
  `email` varchar(160) NOT NULL,
  `rut` varchar(12) DEFAULT NULL,
  `telefono` varchar(24) DEFAULT NULL,
  `hash_clave` char(60) NOT NULL,
  `mfa_estado` enum('activo','pendiente','opcional','inactivo') NOT NULL DEFAULT 'inactivo',
  `ultimo_acceso` datetime DEFAULT NULL,
  `estado` enum('activo','invitado','suspendido') NOT NULL DEFAULT 'invitado',
  `mfa_secreto` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `usuario_email_unique` (`email`),
  KEY `usuario_organizacion_id_organizacion_id_fk` (`organizacion_id`),
  KEY `usuario_rol_id_rol_id_fk` (`rol_id`),
  KEY `usuario_estado_idx` (`estado`),
  KEY `usuario_nombre_idx` (`nombre`),
  FULLTEXT KEY `usuario_busqueda_ft` (`nombre`,`email`),
  CONSTRAINT `usuario_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion` (`id`),
  CONSTRAINT `usuario_rol_id_rol_id_fk` FOREIGN KEY (`rol_id`) REFERENCES `rol` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;


-- Historial de migraciones (hash = sha256 del .sql, created_at = "when" del journal).
INSERT INTO `__drizzle_migrations` VALUES (1,'741c85e785cb1de8f8a2ab1d13d42614b781399c1b6d004a9902c908ae51a81b',1792849833888),(2,'44fb077543cf17c6b413d5ec7d3d1a05a1eba86b828288bd458c8cc6284a61f8',1795050941215),(3,'2ecd379d1022812668f469fc9dc0e09833ab8e442c86ec2eb28725affc556bf0',1795207945231),(4,'609047699f032810a670909201e768d06fc28a3461bdd9d2eb6d8a749bd94b81',1795234906889),(5,'3abd806b3b3dc260eee02eb52e6159c83bbb2f6cadbb247af9a2e201a970428d',1796781995180),(6,'4b51db45f859d9b40fc201dd406e1cc80eb5f4cc264597ef195917ab2d7773cd',1796904237416),(7,'1ed14fe0afa3f67d003c82bd7447467bcede681f37af517a9630924a2078c324',1796905793647),(8,'24160d935ba1c53c78f61e9a7f55d217934cf31a4daab8fb8b2b1ea1818c7498',1796955722444),(9,'933effc4ba71587702d52d93c7fb9582be0e728091d3f6c4e2483de6e7ea1863',1796957664862),(10,'bed2bfdfa3d9041bfd08e016fe08bc81064ec1fb47b258d2dba0e3e0bf30910e',1797050608577),(11,'5dd0f9454ef5c3603949b3d53883be1190379d179a9274c99513747cd474a727',1797053621449),(12,'5c991255e02e0da5fc40597cd631ed4ee7c375078008573d3cd4468a76077a69',1797055992699);
