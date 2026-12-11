import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { createDbClient } from "../db/client.js";
import { organizacion } from "../db/schema/organizacion.schema.js";
import { rol } from "../db/schema/rol.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

// `pnpm db:seed:admin`: crea SOLO la organizacion interna, el rol
// admin_general y un usuario administrador, sin borrar nada. Es para una base
// sin datos de demo (produccion). Para desarrollo y QA el seed principal es
// `pnpm db:seed` (src/db/seed/), que vacia las tablas y carga la demo.

// Catalogo de codigos de permiso (nota de la tabla rol en DataBase/dbDiagram.sql).
const CODIGOS_PERMISO = [
  "crear_producto",
  "cargar_imagenes",
  "aprobar_proveedor",
  "ver_todas_ordenes",
  "ver_ordenes_propias",
  "publicar_precio_stock",
  "emitir_reembolso",
  "liquidar_proveedor",
  "crear_usuario",
  "cambiar_permisos",
  "ver_auditoria",
  "gestionar_tareas"
] as const;

const RUT_INTERNA = "00000000-0";
const ROL_ADMIN = "admin_general";
const ROL_ADMIN_ANTIGUO = "administrador";

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const clave = process.env.SEED_ADMIN_PASSWORD;
  const nombre = process.env.SEED_ADMIN_NOMBRE?.trim() || "Administrador";
  const databaseUrl = process.env.DATABASE_URL;

  if (!email || !clave) {
    console.error("Faltan SEED_ADMIN_EMAIL y/o SEED_ADMIN_PASSWORD. No se creo nada.");
    process.exit(1);
  }
  if (!databaseUrl) {
    console.error("Falta DATABASE_URL. No se creo nada.");
    process.exit(1);
  }

  const { db, pool } = createDbClient(databaseUrl);
  try {
    let [org] = await db.select().from(organizacion).where(eq(organizacion.tipo, "interna")).limit(1);
    if (!org) {
      const [{ id }] = await db
        .insert(organizacion)
        .values({ tipo: "interna", razonSocial: "Cotizapp", rut: RUT_INTERNA, nombreFantasia: "Cotizapp", estado: "activa" })
        .$returningId();
      [org] = await db.select().from(organizacion).where(eq(organizacion.id, id));
      console.log("Organizacion interna creada");
    } else {
      console.log("Organizacion interna ya existia");
    }

    // El rol administrador se llama admin_general, igual que en el seed de
    // demo (src/db/seed) y en DataBase/init/02-seed.sql (KAN-223). Una base
    // creada con una version anterior de este script tiene el rol con codigo
    // "administrador": se renombra en vez de crear un segundo rol.
    let [rolAdmin] = await db.select().from(rol).where(eq(rol.codigo, ROL_ADMIN)).limit(1);
    const [rolAntiguo] = rolAdmin ? [] : await db.select().from(rol).where(eq(rol.codigo, ROL_ADMIN_ANTIGUO)).limit(1);
    if (rolAdmin) {
      console.log(`Rol ${ROL_ADMIN} ya existia`);
    } else if (rolAntiguo) {
      await db.update(rol).set({ codigo: ROL_ADMIN }).where(eq(rol.id, rolAntiguo.id));
      [rolAdmin] = await db.select().from(rol).where(eq(rol.id, rolAntiguo.id));
      console.log(`Rol ${ROL_ADMIN_ANTIGUO} renombrado a ${ROL_ADMIN}`);
    } else {
      const permisos = Object.fromEntries(CODIGOS_PERMISO.map((c) => [c, "total"]));
      const [{ id }] = await db
        .insert(rol)
        .values({
          codigo: ROL_ADMIN,
          nombre: "Administrador general",
          descripcion: "Acceso total al sitio administrativo",
          esSistema: 1,
          permisos
        })
        .$returningId();
      [rolAdmin] = await db.select().from(rol).where(eq(rol.id, id));
      console.log(`Rol ${ROL_ADMIN} creado`);
    }

    const [existente] = await db.select({ id: usuario.id }).from(usuario).where(eq(usuario.email, email)).limit(1);
    if (existente) {
      console.log("Usuario administrador ya existia (no se modifica)");
    } else {
      const hashClave = await bcrypt.hash(clave, 10);
      await db.insert(usuario).values({
        organizacionId: org.id,
        rolId: rolAdmin.id,
        nombre,
        email,
        hashClave,
        mfaEstado: "inactivo",
        estado: "activo"
      });
      console.log("Usuario administrador creado");
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed fallido:", err instanceof Error ? err.message : "error desconocido");
  process.exit(1);
});
