import { HttpErrorResponse } from "@angular/common/http";
import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { environment } from "../../../environments/environment";
import { EntregaWebhook, IntegracionesService, TokenApi, TokenApiCreado, WebhookProveedor } from "../../core/proveedor/integraciones.service";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

const FECHA_HORA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" });

const ERRORES: Record<string, string> = {
  LIMITE_TOKENS: "Llegaste al máximo de 10 tokens activos: revoca uno que no uses.",
  WEBHOOK_SOLO_HTTPS: "La URL del webhook debe empezar con https://.",
  WEBHOOK_NO_CONFIGURADO: "Primero guarda la URL del webhook.",
  WEBHOOK_INACTIVO: "El webhook está desactivado: actívalo para enviar la prueba.",
  TOKEN_NO_ENCONTRADO: "Ese token ya no existe o ya estaba revocado."
};

/** Mensaje para el usuario a partir del error del backend. */
export function mensajeError(err: unknown, porDefecto: string): string {
  if (err instanceof HttpErrorResponse) {
    const e = (err.error as { error?: { code?: string; message?: string } } | null)?.error;
    if (e?.code && ERRORES[e.code]) return ERRORES[e.code]!;
    if (e?.code === "VALIDACION") return "Revisa los datos: " + (e.message ?? "");
  }
  return porDefecto;
}

/** Estado de una entrega del webhook en palabras, con su tono. */
export function textoEntrega(e: Pick<EntregaWebhook, "estado" | "intentos">): { texto: string; tono: "ok" | "aviso" | "alerta" } {
  switch (e.estado) {
    case "entregada":
      return { texto: "Entregada", tono: "ok" };
    case "fallida":
      return { texto: "Falló", tono: "alerta" };
    case "enviando":
      return { texto: "Enviando", tono: "aviso" };
    default:
      return { texto: e.intentos ? "Reintentando" : "En cola", tono: "aviso" };
  }
}

// /proveedor/integraciones (KAN-228): la API para proveedores. Tokens de API
// (el token completo se muestra una sola vez, con copiar), el webhook que
// avisa cada venta (URL, secreto para verificar la firma, evento de prueba) y
// las ultimas entregas. Cotizapp emite el token: nunca pedimos claves del
// sistema del proveedor.
@Component({
  selector: "app-integraciones-proveedor",
  standalone: true,
  imports: [CargandoComponent, FormsModule],
  templateUrl: "./integraciones.component.html",
  styleUrl: "./integraciones.component.css"
})
export class IntegracionesProveedorComponent {
  private readonly servicio = inject(IntegracionesService);

  /** URL base de la API de integracion, absoluta para copiarla a otro sistema. */
  readonly urlApi = new URL(`${environment.apiUrl.replace(/\/$/, "")}/integracion/v1`, globalThis.location?.origin ?? "http://localhost").toString();

  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly tokens = signal<TokenApi[]>([]);
  readonly webhook = signal<WebhookProveedor | null>(null);
  readonly entregas = signal<EntregaWebhook[]>([]);

  // Tokens
  nombreToken = "";
  readonly creando = signal(false);
  readonly tokenNuevo = signal<TokenApiCreado | null>(null);
  readonly porRevocar = signal<number | null>(null);
  readonly errorTokens = signal<string | null>(null);
  readonly avisoTokens = signal<string | null>(null);

  // Webhook
  urlWebhook = "";
  activoWebhook = true;
  readonly guardando = signal(false);
  readonly verSecreto = signal(false);
  readonly confirmarRegenerar = signal(false);
  readonly probando = signal(false);
  readonly errorWebhook = signal<string | null>(null);
  readonly avisoWebhook = signal<string | null>(null);
  readonly copiado = signal<"token" | "secreto" | "url" | null>(null);

  readonly entrega = textoEntrega;
  readonly fecha = (iso: string | null) => (iso ? FECHA_HORA.format(new Date(iso)) : "—");

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      const [t, w, e] = await Promise.all([this.servicio.tokens(), this.servicio.webhook(), this.servicio.entregas()]);
      this.tokens.set(t.items);
      this.ponerWebhook(w.webhook);
      this.entregas.set(e.items);
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  private ponerWebhook(w: WebhookProveedor | null): void {
    this.webhook.set(w);
    this.urlWebhook = w?.url ?? "";
    this.activoWebhook = w?.activo ?? true;
  }

  async crearToken(): Promise<void> {
    const nombre = this.nombreToken.trim();
    if (!nombre) return this.errorTokens.set("Ponle un nombre que diga dónde lo vas a usar (por ejemplo, \"ERP bodega\").");
    if (this.creando()) return;
    this.creando.set(true);
    this.errorTokens.set(null);
    this.avisoTokens.set(null);
    try {
      const t = await this.servicio.crearToken(nombre);
      this.tokenNuevo.set(t);
      this.nombreToken = "";
      this.tokens.set((await this.servicio.tokens()).items);
    } catch (err) {
      this.errorTokens.set(mensajeError(err, "No pudimos crear el token. Inténtalo de nuevo."));
    } finally {
      this.creando.set(false);
    }
  }

  /** El token completo se descarta de la pantalla: no se puede volver a ver. */
  cerrarTokenNuevo(): void {
    this.tokenNuevo.set(null);
    this.copiado.set(null);
  }

  async revocar(t: TokenApi): Promise<void> {
    if (this.porRevocar() !== t.id) return this.porRevocar.set(t.id);
    this.errorTokens.set(null);
    try {
      await this.servicio.revocarToken(t.id);
      this.avisoTokens.set(`Revocamos "${t.nombre}". Las llamadas con ese token ya no funcionan.`);
      this.tokens.set((await this.servicio.tokens()).items);
    } catch (err) {
      this.errorTokens.set(mensajeError(err, "No pudimos revocar el token. Inténtalo de nuevo."));
    } finally {
      this.porRevocar.set(null);
    }
  }

  async guardarWebhook(): Promise<void> {
    const url = this.urlWebhook.trim();
    // Que sea https lo decide el backend (en desarrollo puede aceptar un receptor http local).
    if (!/^https?:\/\/\S+$/i.test(url)) return this.errorWebhook.set("Escribe la URL https:// donde tu sistema recibe los avisos.");
    if (this.guardando()) return;
    this.guardando.set(true);
    this.errorWebhook.set(null);
    this.avisoWebhook.set(null);
    try {
      const nuevo = !this.webhook();
      this.ponerWebhook((await this.servicio.guardarWebhook(url, this.activoWebhook)).webhook);
      this.avisoWebhook.set(nuevo ? "Guardamos el webhook. Copia el secreto para verificar la firma de cada aviso." : "Guardamos los cambios del webhook.");
    } catch (err) {
      this.errorWebhook.set(mensajeError(err, "No pudimos guardar el webhook. Inténtalo de nuevo."));
    } finally {
      this.guardando.set(false);
    }
  }

  async regenerar(): Promise<void> {
    if (!this.confirmarRegenerar()) return this.confirmarRegenerar.set(true);
    this.errorWebhook.set(null);
    try {
      this.ponerWebhook((await this.servicio.regenerarSecreto()).webhook);
      this.verSecreto.set(true);
      this.avisoWebhook.set("Generamos un secreto nuevo: el anterior ya no firma los avisos. Actualízalo en tu sistema.");
    } catch (err) {
      this.errorWebhook.set(mensajeError(err, "No pudimos regenerar el secreto."));
    } finally {
      this.confirmarRegenerar.set(false);
    }
  }

  async enviarPrueba(): Promise<void> {
    if (this.probando()) return;
    this.probando.set(true);
    this.errorWebhook.set(null);
    this.avisoWebhook.set(null);
    try {
      const { entrega } = await this.servicio.enviarPrueba();
      if (entrega?.estado === "entregada") this.avisoWebhook.set(`Tu sistema recibió el evento de prueba (HTTP ${entrega.ultimoCodigoHttp}).`);
      else this.errorWebhook.set(`El evento de prueba no llegó: ${entrega?.ultimoError ?? "sin respuesta"}.`);
      this.entregas.set((await this.servicio.entregas()).items);
    } catch (err) {
      this.errorWebhook.set(mensajeError(err, "No pudimos enviar el evento de prueba."));
    } finally {
      this.probando.set(false);
    }
  }

  async actualizarEntregas(): Promise<void> {
    try {
      this.entregas.set((await this.servicio.entregas()).items);
    } catch {
      this.errorWebhook.set("No pudimos cargar las entregas.");
    }
  }

  async copiar(texto: string, que: "token" | "secreto" | "url"): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(que);
    } catch {
      this.copiado.set(null);
      const msg = "No pudimos copiar automáticamente: selecciona el texto y cópialo.";
      if (que === "token") this.errorTokens.set(msg);
      else this.errorWebhook.set(msg);
    }
  }
}
