CREATE TABLE `inventario_stock` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`proveedor_id` bigint NOT NULL,
	`producto_id` bigint NOT NULL,
	`cajas` int unsigned NOT NULL DEFAULT 0,
	`actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `inventario_stock_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventario_stock_proveedor_producto_uq` UNIQUE(`proveedor_id`,`producto_id`)
);
--> statement-breakpoint
CREATE TABLE `inventario_movimiento` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`proveedor_id` bigint NOT NULL,
	`producto_id` bigint NOT NULL,
	`tipo` enum('entrada','venta_local','venta_cotizapp','ajuste') NOT NULL,
	`cantidad` int NOT NULL,
	`cajas_resultantes` int unsigned NOT NULL,
	`nota` varchar(160),
	`orden_id` bigint,
	`usuario_id` bigint,
	`creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `inventario_movimiento_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventario_movimiento_orden_uq` UNIQUE(`orden_id`,`tipo`,`proveedor_id`,`producto_id`)
);
--> statement-breakpoint
ALTER TABLE `inventario_stock` ADD CONSTRAINT `inventario_stock_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventario_stock` ADD CONSTRAINT `inventario_stock_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventario_movimiento` ADD CONSTRAINT `inventario_movimiento_proveedor_id_organizacion_id_fk` FOREIGN KEY (`proveedor_id`) REFERENCES `organizacion`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventario_movimiento` ADD CONSTRAINT `inventario_movimiento_producto_id_producto_id_fk` FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventario_movimiento` ADD CONSTRAINT `inventario_movimiento_orden_id_orden_id_fk` FOREIGN KEY (`orden_id`) REFERENCES `orden`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventario_movimiento` ADD CONSTRAINT `inventario_movimiento_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_inventario_movimiento_proveedor` ON `inventario_movimiento` (`proveedor_id`,`creado_en`);