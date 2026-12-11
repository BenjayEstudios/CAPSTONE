import { Ejecucion } from "../../core/models/tareas-programadas.models";
import {
  ETIQUETA_ESTADO_EJECUCION, ETIQUETA_ORIGEN, duracionLegible, estadoTarea, etiquetaResultado, fechaHoraConDia,
  mensajeEjecucion, mensajeErrorTareas, validarCronNoVacio
} from "./tareas-programadas.util";

const ejecucion = (p: Partial<Ejecucion>): Ejecucion => ({
  id: 1, clave: "liquidaciones", nombreTarea: "Liquidaciones", inicio: "2026-12-10T12:00:00Z", fin: null,
  duracionMs: null, estado: "en_curso", origen: "manual", resumen: null, error: null, usuarioId: 1, usuarioNombre: "Admin",
  ...p
});

describe("tareas-programadas.util", () => {
  it("etiquetas de origen, estado de ejecucion y resultado", () => {
    expect(ETIQUETA_ORIGEN.planificador).toBe("Planificador");
    expect(ETIQUETA_ORIGEN.manual).toBe("Manual");
    expect(ETIQUETA_ORIGEN.cron).toBe("Cron del sistema");
    expect(ETIQUETA_ESTADO_EJECUCION.en_curso).toBe("En curso");
    expect(ETIQUETA_ESTADO_EJECUCION.ok).toBe("OK");
    expect(ETIQUETA_ESTADO_EJECUCION.error).toBe("Error");
    expect(etiquetaResultado("ok")).toBe("OK");
    expect(etiquetaResultado("error")).toBe("Error");
    expect(etiquetaResultado(null)).toBe("—");
  });

  it("estado de la tarea: en ejecucion manda sobre activa/pausada", () => {
    expect(estadoTarea({ activa: true, enEjecucion: false }).etiqueta).toBe("Activa");
    expect(estadoTarea({ activa: false, enEjecucion: false }).etiqueta).toBe("Pausada");
    expect(estadoTarea({ activa: false, enEjecucion: true }).etiqueta).toBe("En ejecución");
  });

  it("duracion legible", () => {
    expect(duracionLegible(null)).toBe("—");
    expect(duracionLegible(undefined)).toBe("—");
    expect(duracionLegible(850)).toBe("850 ms");
    expect(duracionLegible(1200)).toBe("1,2 s");
    expect(duracionLegible(3000)).toBe("3 s");
    expect(duracionLegible(125_000)).toBe("2 min 5 s");
    expect(duracionLegible(120_000)).toBe("2 min");
    expect(duracionLegible(3_780_000)).toBe("1 h 3 min");
    expect(duracionLegible(7_200_000)).toBe("2 h");
  });

  it("fecha con dia de la semana en hora local", () => {
    const iso = new Date(2026, 11, 14, 3, 0).toISOString(); // lunes 14-12-2026 03:00 local
    expect(fechaHoraConDia(iso)).toBe("lun 14-12-2026 03:00");
    expect(fechaHoraConDia(null)).toBe("—");
    expect(fechaHoraConDia("no-es-fecha")).toBe("—");
  });

  it("mensaje tras ejecutar segun el estado", () => {
    expect(mensajeEjecucion({ estado: "ok", ejecucion: ejecucion({ estado: "ok", resumen: "3 liquidaciones" }) }))
      .toEqual({ tipo: "aviso", texto: "Terminó OK: 3 liquidaciones" });
    expect(mensajeEjecucion({ estado: "ok", ejecucion: ejecucion({ estado: "ok" }) }).texto).toBe("Terminó OK.");
    expect(mensajeEjecucion({ estado: "error", ejecucion: ejecucion({ estado: "error", error: "Sin conexión" }) }))
      .toEqual({ tipo: "mensaje", texto: "Terminó con error: Sin conexión" });
    expect(mensajeEjecucion({ estado: "en_curso", ejecucion: ejecucion({}) }))
      .toEqual({ tipo: "aviso", texto: "Sigue en ejecución; el resultado aparecerá en el historial." });
  });

  it("valida que la expresion no este vacia", () => {
    expect(validarCronNoVacio("   ")).toBeTruthy();
    expect(validarCronNoVacio("0 5 * * *")).toBeNull();
  });

  it("mensajes de error", () => {
    expect(mensajeErrorTareas({ status: 409, error: { error: { code: "TAREA_EN_EJECUCION", message: "x" } } }))
      .toBe("La tarea ya se está ejecutando. Intenta en un momento.");
    expect(mensajeErrorTareas({ status: 400, error: { error: { code: "EXPRESION_CRON_INVALIDA", message: "El campo hora va de 0 a 23." } } }))
      .toBe("El campo hora va de 0 a 23.");
    expect(mensajeErrorTareas({ status: 400, error: { error: { code: "ZONA_HORARIA_INVALIDA", message: "" } } }))
      .toBe("La zona horaria no es válida.");
    expect(mensajeErrorTareas({ status: 400, error: { error: { code: "VALIDATION_ERROR", message: "activa debe ser booleano" } } }))
      .toBe("activa debe ser booleano");
    expect(mensajeErrorTareas({ status: 400 })).toContain("Revisa los datos");
    expect(mensajeErrorTareas({ status: 401 })).toContain("sesión expiró");
    expect(mensajeErrorTareas({ status: 403 })).toContain("permiso");
    expect(mensajeErrorTareas({ status: 404 })).toBe("La tarea no existe.");
    expect(mensajeErrorTareas({ status: 0 })).toContain("conectar");
    expect(mensajeErrorTareas({ status: 500 })).toContain("No se pudo completar");
  });
});
