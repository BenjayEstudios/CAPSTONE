import { describe, expect, it } from "vitest";
import { enlaceAppPago, escaparHtml } from "./paginas-pago.js";

describe("paginas de pago para la app (KAN-148)", () => {
  it("escaparHtml escapa todo lo que puede romper el HTML o un atributo", () => {
    expect(escaparHtml(`<a href="x" onclick='y'>&</a>`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  });
  it("enlaceAppPago solo acepta un id entero positivo; si no, la lista de pedidos", () => {
    expect(enlaceAppPago(12)).toBe("cotizapp://app/comprador/pedidos/12/pago");
    expect(enlaceAppPago(null)).toBe("cotizapp://app/comprador/pedidos");
    expect(enlaceAppPago(0)).toBe("cotizapp://app/comprador/pedidos");
    expect(enlaceAppPago(1.5)).toBe("cotizapp://app/comprador/pedidos");
  });
});
