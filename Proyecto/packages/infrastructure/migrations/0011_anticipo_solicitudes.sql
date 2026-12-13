CREATE TABLE `liquidacion_solicitud` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`proveedor_id` bigint NOT NULL,
	`estado` enum('pendiente','aprobada','rechazada','cancelada') NOT NULL DEFAULT 'pendiente',
	`cantidad_envios` int unsigned NOT NULL,
	`monto_bruto` int unsigned NOT NULL,
	`comision` int unsigned NOT NULL,
	`comision_anticipo` int unsigned NOT NULL,
	`monto_neto` int unsigned NOT NULL,
	`envios` json NOT NULL,
	`solicitada_por` bigint,
	`solicitada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`resuelta_por` bigint,
	`resuelta_en` datetime,
	`motivo_rechazo` varchar(300),
	`liquidacion_id` bigint,
	CONSTRAINT `liquidacion_solicitud_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `orden_envio` ADD `solicitud_anticipo_id` bigint;--> statement-breakpoint
ALTER TABLE `liquidacion_solicitud` ADD CONSTRAINT `liquidacion_solicitud_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `liquidacion_solicitud` ADD CONSTRAINT `liquidacion_solicitud_solicitada_por_usuario_id_fk` FOREIGN KEY (`solicitada_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `liquidacion_solicitud` ADD CONSTRAINT `liquidacion_solicitud_resuelta_por_usuario_id_fk` FOREIGN KEY (`resuelta_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `liquidacion_solicitud` ADD CONSTRAINT `liquidacion_solicitud_liquidacion_id_liquidacion_id_fk` FOREIGN KEY (`liquidacion_id`) REFERENCES `liquidacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `liquidacion_solicitud_proveedor_estado_idx` ON `liquidacion_solicitud` (`proveedor_id`,`estado`);--> statement-breakpoint
CREATE INDEX `liquidacion_solicitud_estado_fecha_idx` ON `liquidacion_solicitud` (`estado`,`solicitada_en`);--> statement-breakpoint
ALTER TABLE `orden_envio` ADD CONSTRAINT `orden_envio_solicitud_anticipo_id_liquidacion_solicitud_id_fk` FOREIGN KEY (`solicitud_anticipo_id`) REFERENCES `liquidacion_solicitud`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `orden_envio_solicitud_anticipo_idx` ON `orden_envio` (`solicitud_anticipo_id`);