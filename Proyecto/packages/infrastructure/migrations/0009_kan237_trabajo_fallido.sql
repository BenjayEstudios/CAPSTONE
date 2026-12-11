CREATE TABLE `trabajo_fallido` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`cola` varchar(40) NOT NULL,
	`nombre` varchar(80) NOT NULL,
	`datos` json NOT NULL,
	`error` varchar(1000) NOT NULL,
	`intentos` smallint unsigned NOT NULL,
	`reintentos_manuales` smallint unsigned NOT NULL DEFAULT 0,
	`estado` enum('pendiente','reencolado','resuelto','descartado') NOT NULL DEFAULT 'pendiente',
	`usuario_id` bigint,
	`creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`ultimo_fallo_en` datetime NOT NULL,
	`actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `trabajo_fallido_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `trabajo_fallido` ADD CONSTRAINT `trabajo_fallido_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_trabajo_fallido_estado` ON `trabajo_fallido` (`estado`,`id`);--> statement-breakpoint
CREATE INDEX `ix_trabajo_fallido_cola` ON `trabajo_fallido` (`cola`,`estado`);