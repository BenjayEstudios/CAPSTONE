import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { ReembolsoFila, ReembolsosRespuesta, ResumenReembolsos } from "../../core/models/reembolsos.models";
import { ReembolsosComponent } from "./reembolsos.component";

// Rediseno 2026-12-12: listado de reembolsos con filtros en la URL y la orden
// abierta por ?folio= con el mismo flujo de emision.
const base = environment.apiUrl;
/** Query de la peticion (el servicio arma la URL con HttpParams.toString()). */
const qp = (req: { request: { urlWithParams: string } }) => new URL(req.request.urlWithParams, "http://x").searchParams;
const esLista = (r: { url: string }) => r.url.startsWith(`${base}/reembolsos?`) || r.url === `${base}/reembolsos`;

const fila = (p: Partial<ReembolsoFila> = {}): ReembolsoFila => ({
  notaCreditoId: 55, folio: 3, monto: 5000, emitidoEn: "2026-12-11T15:00:00Z", motivo: "Llegó dañado", emitidoPor: "Admin",
  tipo: "parcial", devolucion: "fallido", devolucionPasarela: "webpay", devolucionReferencia: null, devolucionError: "422",
  pdfUrl: "/documentos-tributarios/55/pdf",
  orden: { id: 10, codigo: "CM-10", estado: "pagada", estadoPago: "pagado", total: 20000, cliente: "Luis", organizacion: "Fogón SpA", rut: "76111222-8" },
  ...p
});
const lista = (items: ReembolsoFila[]): ReembolsosRespuesta => ({
  items, pagina: 1, tamano: 20, total: items.length, totalPaginas: 1,
  resumen: { cantidad: items.length, monto: items.reduce((t, i) => t + i.monto, 0), porDevolverAMano: items.filter((i) => i.devolucion !== "devuelto").length }
});
const resumen: ResumenReembolsos = {
  orden: { id: 10, codigo: "CM-10", estado: "pagada", estadoPago: "pagado", total: 20000, pagadoEn: null, cliente: "Luis", organizacion: "Fogón SpA" },
  reembolsado: 5000, saldo: 15000, reembolsable: true,
  items: [{ id: 55, folio: 3, monto: 5000, motivo: "Llegó dañado", usuarioId: 1, creadoEn: "2026-12-11T15:00:00Z", pdfUrl: "/documentos-tributarios/55/pdf" }]
};

describe("ReembolsosComponent", () => {
  let http: HttpTestingController;
  let h: RouterTestingHarness;

  async function abrir(url: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: "reembolsos", component: ReembolsosComponent }, { path: "ordenes", children: [] }])]
    });
    http = TestBed.inject(HttpTestingController);
    h = await RouterTestingHarness.create();
    await h.navigateByUrl(url);
  }
  const texto = () => (h.routeNativeElement as HTMLElement).textContent ?? "";

  afterEach(() => http.verify());

  it("lista los reembolsos con su resumen y abre la orden al hacer clic en el folio", async () => {
    await abrir("/reembolsos?devolucion=fallido");
    const req = http.expectOne(esLista);
    expect(qp(req).get("devolucion")).toBe("fallido");
    req.flush(lista([fila()]));
    h.detectChanges();
    expect(texto()).toContain("CM-10");
    expect(texto()).toContain("Falló: devolver a mano");
    expect(texto()).toContain("por devolver a mano");

    (h.routeNativeElement!.querySelector("button.folio") as HTMLButtonElement).click();
    await h.fixture.whenStable();
    expect(TestBed.inject(Router).url).toContain("folio=CM-10");
    http.expectOne(esLista).flush(lista([fila()]));
    http.expectOne(`${base}/reembolsos/buscar?codigo=CM-10`).flush(resumen);
    h.detectChanges();
    expect(texto()).toContain("Saldo reembolsable");
    expect(texto()).toContain("Revisar reembolso");
  });

  it("sin reembolsos explica cómo reembolsar", async () => {
    await abrir("/reembolsos");
    http.expectOne(esLista).flush(lista([]));
    h.detectChanges();
    expect(texto()).toContain("Aún no se ha emitido ningún reembolso");
  });

  it("el flujo de emitir se mantiene: revisar, confirmar y recargar el listado", async () => {
    await abrir("/reembolsos?folio=cm-10");
    http.expectOne(esLista).flush(lista([]));
    http.expectOne(`${base}/reembolsos/buscar?codigo=CM-10`).flush(resumen);
    h.detectChanges();
    const c = h.routeDebugElement!.componentInstance as ReembolsosComponent;
    c.motivo.set("Producto vencido");
    c.revisar();
    h.detectChanges();
    expect(texto()).toContain("Confirmar reembolso");
    c.confirmar();
    const post = http.expectOne(`${base}/ordenes/10/reembolsos`);
    expect(post.request.body).toEqual({ motivo: "Producto vencido" });
    post.flush({ ...resumen, reembolsado: 20000, saldo: 0, reembolsable: false, notaCredito: { id: 56, folio: 4, total: 15000, pdfUrl: "/x" }, devolucionPasarela: "no_integrada" });
    http.expectOne(esLista).flush(lista([fila({ notaCreditoId: 56, folio: 4, monto: 15000, tipo: "total", devolucion: "manual" })]));
    h.detectChanges();
    expect(texto()).toContain("Reembolso registrado: nota de crédito N° 4");
  });
});
