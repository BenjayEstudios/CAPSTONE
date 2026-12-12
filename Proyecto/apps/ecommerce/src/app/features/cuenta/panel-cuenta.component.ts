import { Component, input } from "@angular/core";

/** Que panel mostrar: el de quien compra (ingresar, registro, claves) o el de quien vende (/vender). */
export type VariantePanelCuenta = "comprador" | "distribuidor";

// Panel de marca de las pantallas de cuenta. Rediseñado el 2026-12-12: el sol
// crema ya no va encima del titulo (cortaba "Cotizapp") ni quedan circulos
// cortados al pie; va entero en la cabecera del panel, junto a la etiqueta.
// Los puntos son tarjetas con icono (comprador) o pasos numerados unidos por
// una linea (distribuidor), con tipografia mas grande y mejor contraste.
// Solo es decorativo/informativo: los formularios van en cada pantalla.
@Component({
  selector: "app-panel-cuenta",
  standalone: true,
  styleUrl: "./panel-cuenta.component.css",
  template: `
    <aside class="panel" [class.distribuidor]="variante() === 'distribuidor'">
      <div class="cabeza">
        <p class="etiqueta">
          @if (variante() === "distribuidor") { Para distribuidores de alimentos }
          @else { Para restaurantes, pastelerías y pymes de alimentos }
        </p>
        <span class="sol" aria-hidden="true"></span>
      </div>
      <h1>{{ titulo() ?? (variante() === "distribuidor" ? "Vende en Cotizapp" : "Compra a tus distribuidores comparando precios") }}</h1>

      @if (variante() === "distribuidor") {
        <p class="bajada">Publica tus precios donde los restaurantes y pymes comparan antes de comprar. Ellos pagan una vez; tú recibes tu parte en la liquidación semanal.</p>
        <ol class="pasos">
          <li>
            <span class="numero" aria-hidden="true">1</span>
            <div><strong>Envías la solicitud</strong><span>Datos legales de la empresa, de quien la representa y de contacto.</span></div>
          </li>
          <li>
            <span class="numero" aria-hidden="true">2</span>
            <div><strong>Subes tus documentos</strong><span>Ingresas con tu correo y clave y subes el inicio de actividades, la resolución sanitaria y el certificado de vigencia. El equipo de Cotizapp los revisa.</span></div>
          </li>
          <li>
            <span class="numero" aria-hidden="true">3</span>
            <div><strong>Publicas tus ofertas</strong><span>Cuando aprobamos tu empresa se abre el panel completo: eliges productos del catálogo y fijas precio, stock y entrega.</span></div>
          </li>
        </ol>
      } @else {
        <p class="bajada">Cotizapp reúne a los distribuidores en un solo lugar para que compares antes de comprar.</p>
        <ul class="razones">
          <li>
            <span class="marca" aria-hidden="true"></span>
            <div><strong>Precio por kilo o litro</strong><span>Compara formatos distintos sin sacar cuentas.</span></div>
          </li>
          <li>
            <span class="marca" aria-hidden="true"></span>
            <div><strong>Plazo y calificación de cada distribuidor</strong><span>Lo que dicen otros compradores después de recibir.</span></div>
          </li>
          <li>
            <span class="marca" aria-hidden="true"></span>
            <div><strong>Un carro, varios distribuidores, un pago</strong><span>Armas el pedido completo y pagas una sola vez.</span></div>
          </li>
        </ul>
      }
    </aside>
  `
})
export class PanelCuentaComponent {
  /** Sin titulo, el de la variante. */
  readonly titulo = input<string | undefined>(undefined);
  readonly variante = input<VariantePanelCuenta>("comprador");
}
