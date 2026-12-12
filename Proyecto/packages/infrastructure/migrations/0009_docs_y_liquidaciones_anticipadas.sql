CREATE TABLE `liquidacion_corrida` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tipo` enum('semanal','anticipada') NOT NULL,
	`origen` enum('tarea','manual','proveedor') NOT NULL,
	`periodo_desde` date NOT NULL,
	`periodo_hasta` date NOT NULL,
	`cantidad` int unsigned NOT NULL DEFAULT 0,
	`monto_neto` int unsigned NOT NULL DEFAULT 0,
	`creada_por` bigint,
	`creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`correo_enviado_a` varchar(400),
	`correo_enviado_en` datetime,
	`correo_error` varchar(300),
	CONSTRAINT `liquidacion_corrida_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
-- A mano (2026-12-12): "inicio_actividades" reemplaza a "carpeta_tributaria". Un MODIFY directo
-- fallaria (o truncaria) con filas carpeta_tributaria: se amplia el enum, se pasan las filas
-- conservando su revision y se quita el valor viejo. Ver docs/decisiones/DECISIONES-CERRADAS.md.
ALTER TABLE `proveedor_documento` MODIFY COLUMN `tipo` enum('carpeta_tributaria','inicio_actividades','resolucion_sanitaria','vigencia') NOT NULL;--> statement-breakpoint
UPDATE `proveedor_documento` SET `tipo` = 'inicio_actividades' WHERE `tipo` = 'carpeta_tributaria';--> statement-breakpoint
ALTER TABLE `proveedor_documento` MODIFY COLUMN `tipo` enum('inicio_actividades','resolucion_sanitaria','vigencia') NOT NULL;--> statement-breakpoint
ALTER TABLE `organizacion` ADD `tipo_cuenta_bancaria` enum('corriente','vista','ahorro','rut');--> statement-breakpoint
ALTER TABLE `liquidacion` ADD `tipo` enum('semanal','anticipada') DEFAULT 'semanal' NOT NULL;--> statement-breakpoint
ALTER TABLE `liquidacion` ADD `comision_anticipo` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `liquidacion` ADD `corrida_id` bigint;--> statement-breakpoint
ALTER TABLE `liquidacion_corrida` ADD CONSTRAINT `liquidacion_corrida_creada_por_usuario_id_fk` FOREIGN KEY (`creada_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `liquidacion_corrida_creada_en_idx` ON `liquidacion_corrida` (`creada_en`);--> statement-breakpoint
ALTER TABLE `liquidacion` ADD CONSTRAINT `liquidacion_corrida_id_liquidacion_corrida_id_fk` FOREIGN KEY (`corrida_id`) REFERENCES `liquidacion_corrida`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `liquidacion_proveedor_tipo_estado_idx` ON `liquidacion` (`proveedor_id`,`tipo`,`estado`);--> statement-breakpoint
-- A mano (2026-12-12): la tarea semanal ahora tambien arma el Excel de nomina y lo envia.
UPDATE `tarea_programada` SET `descripcion` = 'Genera las liquidaciones de la semana anterior (lunes a domingo), arma el Excel de nómina de pago para el banco y lo envía a LIQUIDACIONES_CORREO_BANCO. No duplica.' WHERE `clave` = 'liquidaciones';
