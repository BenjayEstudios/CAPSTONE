CREATE TABLE `proveedor_api_token` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`organizacion_id` bigint NOT NULL,
	`nombre` varchar(80) NOT NULL,
	`prefijo` varchar(16) NOT NULL,
	`token_hash` char(64) NOT NULL,
	`creado_por` bigint NOT NULL,
	`creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`ultimo_uso_en` datetime,
	`revocado_en` datetime,
	`revocado_por` bigint,
	CONSTRAINT `proveedor_api_token_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_proveedor_api_token_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `proveedor_webhook` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`organizacion_id` bigint NOT NULL,
	`url` varchar(500) NOT NULL,
	`secreto` varchar(80) NOT NULL,
	`activo` tinyint NOT NULL DEFAULT 1,
	`creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`actualizado_por` bigint,
	CONSTRAINT `proveedor_webhook_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_proveedor_webhook_organizacion` UNIQUE(`organizacion_id`)
);
--> statement-breakpoint
CREATE TABLE `proveedor_webhook_entrega` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`organizacion_id` bigint NOT NULL,
	`evento` varchar(40) NOT NULL,
	`orden_id` bigint,
	`payload` mediumtext NOT NULL,
	`estado` enum('pendiente','enviando','entregada','fallida') NOT NULL DEFAULT 'pendiente',
	`intentos` smallint unsigned NOT NULL DEFAULT 0,
	`proximo_intento_en` datetime,
	`ultimo_intento_en` datetime,
	`ultimo_codigo_http` smallint unsigned,
	`ultimo_error` varchar(300),
	`entregada_en` datetime,
	`creada_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `proveedor_webhook_entrega_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_proveedor_webhook_entrega_evento` UNIQUE(`organizacion_id`,`evento`,`orden_id`)
);
--> statement-breakpoint
ALTER TABLE `proveedor_api_token` ADD CONSTRAINT `proveedor_api_token_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_api_token` ADD CONSTRAINT `proveedor_api_token_creado_por_usuario_id_fk` FOREIGN KEY (`creado_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_api_token` ADD CONSTRAINT `proveedor_api_token_revocado_por_usuario_id_fk` FOREIGN KEY (`revocado_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_webhook` ADD CONSTRAINT `proveedor_webhook_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_webhook` ADD CONSTRAINT `proveedor_webhook_actualizado_por_usuario_id_fk` FOREIGN KEY (`actualizado_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_webhook_entrega` ADD CONSTRAINT `proveedor_webhook_entrega_organizacion_id_organizacion_id_fk` FOREIGN KEY (`organizacion_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proveedor_webhook_entrega` ADD CONSTRAINT `proveedor_webhook_entrega_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_proveedor_api_token_organizacion` ON `proveedor_api_token` (`organizacion_id`,`revocado_en`);--> statement-breakpoint
CREATE INDEX `ix_proveedor_webhook_entrega_cola` ON `proveedor_webhook_entrega` (`estado`,`proximo_intento_en`);--> statement-breakpoint
CREATE INDEX `ix_proveedor_webhook_entrega_organizacion` ON `proveedor_webhook_entrega` (`organizacion_id`,`creada_en`);