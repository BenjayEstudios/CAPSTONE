// Cliente de la API de Cotizapp para el script de fotos (KAN-222). Usa los
// mismos endpoints que el admin-site, con un usuario interno que tenga
// cargar_imagenes en "total" (administrador o editor de catálogo):
//   POST /auth/admin/login (+ POST /auth/admin/mfa si el usuario tiene 2FA)
//   GET  /productos, GET /productos/:id
//   POST /productos/:id/imagenes/archivo  (sube el archivo y valida JPG/PNG y ancho)
//   PUT  /productos/:id/imagenes          (registra la imagen en el producto)

import type { AtribucionImagen } from "@cotizapp/domain";

type Fetch = typeof fetch;

export interface Credenciales {
  token?: string;
  email?: string;
  clave?: string;
  codigoMfa?: string;
}

export interface ProductoSinFoto {
  id: number;
  sku: string;
  ean: string | null;
  nombre: string;
  marca: string | null;
}

interface ImagenRegistrada {
  url: string;
  textoAlt?: string | null;
  esPrincipal: boolean;
  orden?: number;
  ancho?: number;
  alto?: number;
  // KAN-222: origen y licencia, se muestran bajo la foto en el ecommerce y la app.
  atribucion?: AtribucionImagen | null;
}

export class ApiCotizapp {
  private token = "";

  constructor(
    private readonly base: string,
    private readonly fetch: Fetch
  ) {
    this.base = base.replace(/\/$/, "");
  }

  private async pedir<T>(metodo: string, ruta: string, cuerpo?: unknown | FormData): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    let body: string | FormData | undefined;
    if (cuerpo instanceof FormData) {
      body = cuerpo;
    } else if (cuerpo !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(cuerpo);
    }
    const r = await this.fetch(`${this.base}${ruta}`, { method: metodo, headers, body });
    const texto = await r.text();
    const json = texto ? (JSON.parse(texto) as unknown) : undefined;
    if (!r.ok) {
      const error = (json as { error?: { code?: string; message?: string } } | undefined)?.error;
      throw new Error(`${metodo} ${ruta}: HTTP ${r.status} ${error?.code ?? ""} ${error?.message ?? ""}`.trim());
    }
    return json as T;
  }

  async ingresar(c: Credenciales): Promise<void> {
    if (c.token) {
      this.token = c.token;
      return;
    }
    if (!c.email || !c.clave) {
      throw new Error("Faltan credenciales: COTIZAPP_TOKEN, o COTIZAPP_EMAIL y COTIZAPP_CLAVE (y COTIZAPP_CODIGO_MFA si el usuario tiene 2FA).");
    }
    const r = await this.pedir<{ token?: string; mfaRequerido?: boolean; enrolar?: boolean; desafio?: string }>("POST", "/auth/admin/login", {
      email: c.email,
      clave: c.clave
    });
    if (r.token) {
      this.token = r.token;
      return;
    }
    if (r.enrolar) throw new Error("El usuario tiene que enrolar el 2FA en el admin-site antes de usar este script.");
    if (!c.codigoMfa) throw new Error("El usuario tiene 2FA: define COTIZAPP_CODIGO_MFA con el código actual de la app autenticadora.");
    const m = await this.pedir<{ token: string }>("POST", "/auth/admin/mfa", { desafio: r.desafio, codigo: c.codigoMfa });
    this.token = m.token;
  }

  // Productos no archivados sin ninguna imagen.
  async productosSinFoto(limite = Infinity): Promise<ProductoSinFoto[]> {
    const ids: number[] = [];
    for (let pagina = 1; ids.length < limite; pagina++) {
      const r = await this.pedir<{ items: Array<{ id: number; nImagenes: number; estado: string }>; totalPaginas: number }>(
        "GET",
        `/productos?pagina=${pagina}&tamano=100`
      );
      ids.push(...r.items.filter((p) => p.nImagenes === 0 && p.estado !== "archivado").map((p) => p.id));
      if (pagina >= r.totalPaginas) break;
    }
    const salida: ProductoSinFoto[] = [];
    for (const id of ids.slice(0, limite)) {
      const p = await this.producto(id);
      salida.push({ id: p.id, sku: p.sku, ean: p.ean, nombre: p.nombre, marca: p.marca });
    }
    return salida;
  }

  producto(id: number) {
    return this.pedir<ProductoSinFoto & { imagenes: ImagenRegistrada[] }>("GET", `/productos/${id}`);
  }

  async subirArchivo(id: number, nombreArchivo: string, contenido: Buffer): Promise<{ url: string; ancho: number; alto: number }> {
    const form = new FormData();
    const tipo = nombreArchivo.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    form.append("archivo", new Blob([new Uint8Array(contenido)], { type: tipo }), nombreArchivo);
    return this.pedir("POST", `/productos/${id}/imagenes/archivo`, form);
  }

  registrarImagenes(id: number, imagenes: ImagenRegistrada[]) {
    return this.pedir("PUT", `/productos/${id}/imagenes`, { imagenes });
  }
}
