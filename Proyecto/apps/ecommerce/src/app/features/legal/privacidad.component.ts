import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

// /privacidad (KAN-247): politica de privacidad, texto estatico marcado como
// borrador para la demo. Contenido: docs/negocio/INCORPORACION-DE-PROVEEDORES.md,
// seccion "Seguridad de sus datos: contrato y privacidad". No es un texto
// revisado por un abogado.
@Component({
  selector: "app-privacidad",
  standalone: true,
  imports: [RouterLink],
  styleUrl: "./legal.css",
  template: `
    <article class="contenedor legal" aria-labelledby="titulo-privacidad">
      <h1 id="titulo-privacidad">Política de privacidad</h1>
      <p class="borrador" role="note"><strong>Borrador para la demo.</strong> Este texto resume los compromisos de Cotizapp y todavía no está revisado legalmente.</p>

      <p>Cotizapp es un marketplace donde negocios de alimentos comparan y compran a distintos distribuidores en un solo carro. Para eso tratamos algunos datos tuyos, y queremos que sepas cuáles, para qué y qué puedes hacer con ellos.</p>

      <h2>Qué datos usamos</h2>
      <ul>
        <li><strong>De tu cuenta:</strong> nombre, correo, teléfono y, si compras como empresa, la razón social y el RUT.</li>
        <li><strong>De tus compras:</strong> lo que pides, a quién, la dirección de despacho y el estado de cada envío.</li>
        <li><strong>Del pago:</strong> solo el resultado y la referencia de la pasarela (Webpay o PayPal). Los datos de tu tarjeta los ingresas en la pasarela y nunca pasan por Cotizapp.</li>
        <li><strong>De uso:</strong> qué productos ves y en cuáles haces clic, para mostrar la demanda a los distribuidores de forma agregada.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Operar el marketplace: crear tu orden, cobrarla, avisarte por correo y que cada distribuidor despache lo suyo.</li>
        <li>Darle a cada distribuidor solo lo que necesita para atender tu pedido: tus datos de contacto se le muestran desde tu primera orden pagada con él.</li>
        <li>Medir cómo funciona Cotizapp. En los reportes y la analítica solo aparecen datos <strong>agregados y anónimos</strong>.</li>
      </ul>
      <p>No vendemos tus datos ni los usamos para publicidad de terceros.</p>

      <h2>Datos de los distribuidores</h2>
      <p>El inventario y las ventas de cada distribuidor son suyos: Cotizapp los usa solo para operar el marketplace y nunca los muestra a otros distribuidores. Sus precios se publican en el comparador, pero a un distribuidor no se le dice quién es el más barato. Las condiciones completas están en los <a routerLink="/terminos">Términos y condiciones</a>.</p>

      <h2>Tus derechos</h2>
      <p>Puedes pedir acceso a tus datos, corregirlos, llevártelos o que los borremos, salvo lo que la ley obliga a conservar (por ejemplo, las boletas y facturas). El tratamiento se ajusta a la Ley 21.719 de protección de datos personales, que reemplaza a la Ley 19.628.</p>

      <h2>Contacto</h2>
      <p>Durante el piloto, las solicitudes sobre tus datos se atienden a través del equipo de Cotizapp. El canal de contacto definitivo se publicará antes de la salida a producción.</p>

      <p class="suave">Última actualización: 11 de diciembre de 2026.</p>
    </article>
  `
})
export class PrivacidadComponent {}
