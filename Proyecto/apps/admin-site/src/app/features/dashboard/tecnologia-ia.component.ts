import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { UsoListaPreciosIA } from "../../core/models/dashboard.models";
import { formatoTasa } from "./dashboard.util";

/**
 * Tecnologia emergente del proyecto, visible en el BI (2026-12-12): uso de la
 * lectura de listas de precios con IA (KAN-236) en el periodo. Los datos salen
 * de auditoria_log (entidad 'lista_precios_ia'), que registra cada lectura y
 * cada aplicacion. El ahorro de tiempo es una estimacion con un supuesto
 * explicito (segundosPorFila, del backend).
 */
@Component({
  selector: "app-tecnologia-ia",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ia" aria-labelledby="t-ia">
      <div class="encabezado">
        <span class="sello">Tecnología emergente</span>
        <h4 id="t-ia">Lectura de listas de precios con IA</h4>
        <p class="bajada">
          El proveedor sube su lista tal como la tiene (foto, PDF o texto). Un modelo de IA (Claude, de Anthropic) la lee,
          reconoce cada producto del catálogo maestro y propone las ofertas; el proveedor revisa y confirma.
        </p>
      </div>

      <div class="cifras" role="list">
        <div class="cifra" role="listitem">
          <span class="rotulo">Listas leídas</span>
          <span class="valor">{{ uso().lecturas.toLocaleString("es-CL") }}</span>
          <span class="extra">antes: {{ uso().lecturasAnterior.toLocaleString("es-CL") }}</span>
        </div>
        <div class="cifra" role="listitem">
          <span class="rotulo">Filas reconocidas</span>
          <span class="valor">{{ uso().filasReconocidas.toLocaleString("es-CL") }}</span>
          <span class="extra">de {{ uso().filasLeidas.toLocaleString("es-CL") }} leídas</span>
        </div>
        <div class="cifra" role="listitem">
          <span class="rotulo">Coincidencia con el catálogo</span>
          <span class="valor">{{ coincidencia() }}</span>
          <span
            class="medidor"
            role="meter"
            aria-label="Coincidencia con el catálogo"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="porcentaje()"
            [attr.aria-valuetext]="coincidencia()"
          ><span class="lleno" [style.width.%]="porcentaje()"></span></span>
        </div>
        <div class="cifra" role="listitem">
          <span class="rotulo">Ofertas creadas · actualizadas</span>
          <span class="valor">{{ uso().ofertasCreadas.toLocaleString("es-CL") }} · {{ uso().ofertasActualizadas.toLocaleString("es-CL") }}</span>
          <span class="extra">{{ uso().proveedores }} {{ uso().proveedores === 1 ? "proveedor" : "proveedores" }}</span>
        </div>
        <div class="cifra destacada" role="listitem">
          <span class="rotulo">Tiempo de digitación ahorrado</span>
          <span class="valor">≈ {{ uso().minutosAhorrados.toLocaleString("es-CL") }} min</span>
          <span class="extra">estimado</span>
        </div>
      </div>

      <p class="frase">{{ uso().frase }}</p>

      <ol class="pasos" aria-label="Cómo funciona">
        <li><strong>Sube la lista.</strong> Foto, PDF o texto, en Mis productos → Cargar lista con IA.</li>
        <li><strong>La IA la lee.</strong> Cada fila se asocia al catálogo por EAN, SKU o nombre y marca, con su nivel de confianza.</li>
        <li><strong>El proveedor confirma.</strong> Las ofertas pasan por las mismas reglas que la carga por Excel.</li>
      </ol>
      <p class="supuesto">
        Supuesto del ahorro: {{ uso().segundosPorFila }} s por oferta tipeada a mano (buscar el producto y escribir precio,
        unidades por caja y cupo). Cuenta las ofertas creadas o actualizadas al confirmar. Registro desde el 12-12-2026.
      </p>
    </section>
  `,
  styles: [
    `
      :host { display: block; margin-bottom: 16px; }
      .ia {
        position: relative; overflow: hidden; border-radius: var(--radius-lg); padding: 22px 24px; color: #fff;
        background: linear-gradient(135deg, var(--tinta) 0%, var(--tinta-clara) 60%, #0f736b 100%); box-shadow: var(--shadow-card);
      }
      .ia::after { content: ""; position: absolute; right: -60px; top: -60px; width: 200px; height: 200px; border-radius: 50%; background: rgba(153, 230, 218, 0.12); }
      .ia > * { position: relative; z-index: 1; }
      .sello { display: inline-block; font-size: 12px; font-weight: 700; padding: 3px 12px; border-radius: var(--radius-pill); background: var(--color-crema); color: var(--tinta); }
      h4 { margin: 8px 0 6px; font-size: 20px; color: #fff; }
      .bajada { margin: 0 0 16px; max-width: 72ch; font-size: 14px; line-height: 1.5; color: #e6f7f4; }
      .cifras { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 14px; }
      .cifra { display: grid; gap: 2px; align-content: start; padding: 12px 14px; border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.16); }
      .cifra.destacada { background: rgba(153, 230, 218, 0.18); border-color: rgba(153, 230, 218, 0.5); }
      .rotulo { font-size: 12px; font-weight: 700; color: var(--color-menta); }
      .valor { font-size: 24px; font-weight: 800; letter-spacing: -0.01em; }
      .extra { font-size: 12px; color: #d3ece8; }
      .medidor { display: block; height: 8px; margin-top: 6px; border-radius: 4px; background: rgba(153, 230, 218, 0.25); overflow: hidden; }
      .lleno { display: block; height: 100%; border-radius: 4px; background: var(--color-menta); }
      .frase { margin: 0 0 14px; font-size: 15px; line-height: 1.5; }
      .pasos { margin: 0 0 10px; padding-left: 20px; display: grid; gap: 4px; font-size: 14px; color: #e6f7f4; }
      .supuesto { margin: 0; font-size: 12px; color: #c4e3de; }
      @media (forced-colors: active) { .lleno { forced-color-adjust: none; background: Highlight; } }
    `
  ]
})
export class TecnologiaIaComponent {
  readonly uso = input.required<UsoListaPreciosIA>();

  readonly porcentaje = computed(() => {
    const c = this.uso().coincidencia;
    return c === null ? 0 : Math.round(c * 100);
  });
  readonly coincidencia = computed(() => formatoTasa(this.uso().coincidencia));
}
