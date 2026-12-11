CREATE TABLE `plantilla_correo` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clave` varchar(60) NOT NULL,
	`nombre` varchar(120) NOT NULL,
	`descripcion` varchar(255),
	`asunto` varchar(200) NOT NULL,
	`cuerpo_html` text NOT NULL,
	`cuerpo_texto` text,
	`activa` tinyint NOT NULL DEFAULT 1,
	`variables` json NOT NULL,
	`actualizado_por` bigint,
	`actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `plantilla_correo_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_plantilla_correo_clave` UNIQUE(`clave`)
);
--> statement-breakpoint
ALTER TABLE `plantilla_correo` ADD CONSTRAINT `plantilla_correo_actualizado_por_usuario_id_fk` FOREIGN KEY (`actualizado_por`) REFERENCES `usuario`(`id`) ON DELETE no action ON UPDATE no action;