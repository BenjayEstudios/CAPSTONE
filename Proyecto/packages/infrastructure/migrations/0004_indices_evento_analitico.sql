-- Indices compuestos de la analitica (KAN-88). Generada con drizzle-kit y
-- reordenada a mano: primero se crean los compuestos y despues se borran los
-- simples que quedan cubiertos (son prefijo de los nuevos), para que las
-- consultas nunca se queden sin indice durante el deploy. Ninguno de los
-- borrados respalda una FK: evento_analitico no tiene FKs (particionada,
-- 0001) y orden.estado_pago no es FK. Sobre la tabla particionada por mes un
-- indice secundario no unico es valido: InnoDB lo crea por particion y no
-- exige la columna de particion. Planes en docs/CONSULTAS_ANALITICA.md.
CREATE INDEX `ix_evento_analitico_tipo_evento` ON `evento_analitico` (`tipo_evento`,`creado_en`);--> statement-breakpoint
CREATE INDEX `ix_evento_analitico_producto_id` ON `evento_analitico` (`producto_id`,`tipo_evento`,`creado_en`);--> statement-breakpoint
CREATE INDEX `ix_evento_analitico_oferta_id` ON `evento_analitico` (`oferta_id`,`creado_en`,`convirtio`);--> statement-breakpoint
CREATE INDEX `ix_orden_estado_pago` ON `orden` (`estado_pago`,`creada_en`);--> statement-breakpoint
DROP INDEX `evento_analitico_tipo_evento_idx` ON `evento_analitico`;--> statement-breakpoint
DROP INDEX `evento_analitico_producto_id_idx` ON `evento_analitico`;--> statement-breakpoint
DROP INDEX `evento_analitico_oferta_id_idx` ON `evento_analitico`;--> statement-breakpoint
DROP INDEX `orden_estado_pago_idx` ON `orden`;
