import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import {
  BorradorPlantilla, PlantillasRespuesta, ResultadoGuardadoPlantilla, ResultadoPruebaCorreo, VistaPreviaCorreo
} from "../../core/models/plantillas-correo.models";

@Injectable({ providedIn: "root" })
export class PlantillasCorreoService {
  private readonly api = inject(ApiClient);

  listar() {
    return this.api.get<PlantillasRespuesta>("/plantillas-correo");
  }

  guardar(clave: string, b: BorradorPlantilla) {
    return this.api.put<ResultadoGuardadoPlantilla>(`/plantillas-correo/${clave}`, b);
  }

  restaurar(clave: string) {
    return this.api.post<ResultadoGuardadoPlantilla>(`/plantillas-correo/${clave}/restaurar`, {});
  }

  vistaPrevia(clave: string, b: Omit<BorradorPlantilla, "activa">) {
    return this.api.post<VistaPreviaCorreo>(`/plantillas-correo/${clave}/vista-previa`, b);
  }

  /** `para`: uno o varios destinatarios (hasta 5); el backend tambien acepta un string separado por coma. */
  enviarPrueba(clave: string, para: string[], b: Omit<BorradorPlantilla, "activa">) {
    return this.api.post<ResultadoPruebaCorreo>(`/plantillas-correo/${clave}/prueba`, { ...b, para });
  }
}
