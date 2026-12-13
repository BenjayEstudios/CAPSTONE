import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

// /terminos (KAN-247): terminos y condiciones, texto estatico marcado como
// borrador para la demo. Contenido: docs/negocio/INCORPORACION-DE-PROVEEDORES.md,
// seccion "Seguridad de sus datos: contrato y privacidad". No fija cifras que
// el equipo no haya decidido (la comision va en el contrato de cada uno).
@Component({
  selector: "app-terminos",
  standalone: true,
  imports: [RouterLink],
  styleUrl: "./legal.css",
  template: `
    <article class="contenedor legal" aria-labelledby="titulo-terminos">
      <h1 id="titulo-terminos">Términos y condiciones</h1>
      <p class="borrador" role="note"><strong>Borrador para la demo.</strong> Este texto resume las reglas de Cotizapp y todavía no está revisado legalmente.</p>

      <h2>Qué es Cotizapp</h2>
      <p>Cotizapp es un marketplace: los distribuidores publican sus precios y los compradores los comparan y compran a varios en un solo carro y un solo pago. Cada distribuidor vende, despacha y factura lo suyo; Cotizapp opera la plataforma y el cobro.</p>

      <h2>Para compradores</h2>
      <ul>
        <li>Necesitas una cuenta para comprar; para ver el catálogo, no.</li>
        <li>Los precios son por caja y los fija cada distribuidor. El precio que pagas es el que está al confirmar el pago; si cambió desde que lo agregaste al carro, te avisamos antes.</li>
        <li>Pagas una vez con Webpay o PayPal. Si corresponde un reembolso, se devuelve por la misma pasarela con que pagaste.</li>
        <li>Cada envío llega en el plazo que indicó su distribuidor y lo puedes seguir en Mis pedidos.</li>
        <li>Una vez entregado, puedes calificar al distribuidor una vez. Tu puntaje se suma al promedio que ven los demás compradores.</li>
      </ul>

      <h2>Para distribuidores</h2>
      <ul>
        <li>Para vender, tu empresa envía una solicitud y Cotizapp la revisa junto con sus documentos (carpeta tributaria, resolución sanitaria y certificado de vigencia).</li>
        <li><strong>Tus datos son tuyos.</strong> Tu inventario y tus ventas se usan solo para operar el marketplace y nunca se muestran a otros distribuidores; en la analítica aparecen solo agregados y anónimos. Tus precios se publican en el comparador para los compradores, y lo que ves de tu competencia es tu posición, nunca quién es el más barato.</li>
        <li>Si te vas, puedes exportar tus datos y pedir que se borren.</li>
        <li>Pagas una comisión solo por lo que vendes, con los primeros 6 meses de gracia. La comisión, el cupo comprometido y el plazo para confirmar pedidos los fija tu contrato.</li>
        <li>Cotizapp te liquida cada semana lo entregado, descontada la comisión.</li>
      </ul>

      <h2>Datos personales</h2>
      <p>Cómo tratamos tus datos está en la <a routerLink="/privacidad">Política de privacidad</a>.</p>

      <p class="suave">Última actualización: 11 de diciembre de 2026.</p>
    </article>
  `
})
export class TerminosComponent {}
