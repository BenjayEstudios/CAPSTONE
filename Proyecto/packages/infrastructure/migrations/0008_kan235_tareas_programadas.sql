CREATE TABLE `tarea_programada` (
	`id` smallint AUTO_INCREMENT NOT NULL,
	`clave` varchar(40) NOT NULL,
	`nombre` varchar(80) NOT NULL,
	`descripcion` varchar(240) NOT NULL,
	`expresion_cron` varchar(120) NOT NULL,
	`zona_horaria` varchar(60) NOT NULL DEFAULT 'America/Santiago',
	`activa` tinyint NOT NULL DEFAULT 1,
	`en_ejecucion` tinyint NOT NULL DEFAULT 0,
	`bloqueada_desde` datetime(3),
	`ultima_ejecucion` datetime,
	`ultimo_resultado` enum('ok','error'),
	`ultima_duracion_ms` int unsigned,
	`ultimo_resumen` varchar(500),
	`proxima_ejecucion` datetime,
	`actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `tarea_programada_id` PRIMARY KEY(`id`),
	CONSTRAINT `tarea_programada_clave_unique` UNIQUE(`clave`)
);
--> statement-breakpoint
CREATE TABLE `tarea_ejecucion` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tarea_id` smallint NOT NULL,
	`inicio` datetime(3) NOT NULL,
	`fin` datetime(3),
	`estado` enum('en_curso','ok','error') NOT NULL DEFAULT 'en_curso',
	`origen` enum('planificador','manual','cron') NOT NULL,
	`usuario_id` bigint,
	`duracion_ms` int unsigned,
	`resumen` varchar(500),
	`error` varchar(1000),
	CONSTRAINT `tarea_ejecucion_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `tarea_ejecucion` ADD CONSTRAINT `tarea_ejecucion_tarea_id_tarea_programada_id_fk` FOREIGN KEY (`tarea_id`) REFERENCES `tarea_programada`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tarea_ejecucion` ADD CONSTRAINT `tarea_ejecucion_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_tarea_ejecucion_tarea` ON `tarea_ejecucion` (`tarea_id`,`id`);--> statement-breakpoint
CREATE INDEX `ix_tarea_ejecucion_inicio` ON `tarea_ejecucion` (`inicio`);--> statement-breakpoint
-- A mano (KAN-235): las 4 tareas programadas, con los horarios del cron del
-- droplet (hora de Chile), para que toda base migrada (QA incluida) las tenga
-- sin recargar el seed. Mismos valores que TAREAS_PREDETERMINADAS en
-- @cotizapp/domain. INSERT IGNORE: si ya existen (clave unica), no se tocan.
INSERT IGNORE INTO `tarea_programada` (`clave`, `nombre`, `descripcion`, `expresion_cron`, `zona_horaria`, `activa`) VALUES
	('webhooks', 'Webhooks de aviso de venta', 'Envía a los proveedores los avisos de venta pendientes, con reintentos (KAN-228).', '* * * * *', 'America/Santiago', 1),
	('liquidaciones', 'Liquidaciones semanales', 'Genera las liquidaciones de la semana anterior, de lunes a domingo (KAN-152). No duplica.', '0 6 * * 2', 'America/Santiago', 1),
	('vigencia-documentos', 'Vigencia de documentos', 'Recalcula si los documentos de los proveedores están al día, por vencer o vencidos (KAN-150).', '0 5 * * *', 'America/Santiago', 1),
	('particiones', 'Particiones de eventos', 'Crea las particiones mensuales de evento_analitico que falten (KAN-140). No borra datos.', '0 1 1 * *', 'America/Santiago', 1);
--> statement-breakpoint
-- A mano (KAN-235): permiso nuevo gestionar_tareas en la matriz rol.permisos:
-- total para el administrador general, ninguno para el resto. Solo donde aun
-- no esta, para no pisar un nivel ya editado desde el admin.
UPDATE `rol`
SET `permisos` = JSON_SET(`permisos`, '$.gestionar_tareas', IF(`codigo` = 'admin_general', 'total', 'ninguno'))
WHERE NOT JSON_CONTAINS_PATH(`permisos`, 'one', '$.gestionar_tareas');
