ALTER TABLE `orden_linea` ADD `anulada_en` datetime;--> statement-breakpoint
ALTER TABLE `orden_linea` ADD `motivo_anulacion` enum('sin_stock','producto_danado','error_precio','otro');--> statement-breakpoint
ALTER TABLE `orden_linea` ADD `detalle_anulacion` varchar(200);