import type {
  ClaveTarea,
  EjecucionTarea,
  EvaluadorCron,
  RegistroAuditoria,
  TareaProgramada,
  TareaProgramadaRepository
} from "@cotizapp/domain";
import { TAREAS_PREDETERMINADAS } from "@cotizapp/domain";

// Dobles de prueba de las tareas programadas (KAN-235), compartidos por los
// tests de casos de uso y del planificador.

/**
 * Evaluador minimo en UTC: "* * * * *" (cada minuto), "M H * * *" (cada dia)
 * y "M H * * D" (semanal). Suficiente para probar las reglas sin croner.
 */
export const evaluadorFalso: EvaluadorCron = {
  validar(e) {
    const c = e.trim().split(/\s+/);
    if (c.length !== 5) return "La expresión debe tener 5 campos";
    if (e.trim() === "* * * * *") return null;
    if (/^\d+$/.test(c[0]!) && /^\d+$/.test(c[1]!) && c[2] === "*" && c[3] === "*" && /^(\*|\d)$/.test(c[4]!)) return null;
    return "Expresión cron inválida";
  },
  zonaValida: (z) => z === "UTC" || z === "America/Santiago",
  proximas(e, _z, desde, n) {
    if (this.validar(e, "UTC")) throw new Error("invalida");
    const out: Date[] = [];
    let t = new Date(Math.floor(desde.getTime() / 60_000) * 60_000 + 60_000);
    const [m, h, , , d] = e.trim().split(/\s+/);
    while (out.length < n) {
      const ok =
        e.trim() === "* * * * *" ||
        (t.getUTCMinutes() === Number(m) && t.getUTCHours() === Number(h) && (d === "*" || t.getUTCDay() === Number(d)));
      if (ok) out.push(t);
      t = new Date(t.getTime() + 60_000);
    }
    return out;
  }
};

export function repoTareasMem(inicial?: Partial<Record<ClaveTarea, Partial<TareaProgramada>>>) {
  const tareas: TareaProgramada[] = TAREAS_PREDETERMINADAS.map((t, i) => ({
    id: i + 1,
    ...t,
    zonaHoraria: "UTC",
    activa: true,
    enEjecucion: false,
    bloqueadaDesde: null,
    ultimaEjecucion: null,
    ultimoResultado: null,
    ultimaDuracionMs: null,
    ultimoResumen: null,
    proximaEjecucion: null,
    actualizadoEn: new Date("2026-12-01T00:00:00Z"),
    ...(inicial?.[t.clave] ?? {})
  }));
  const ejecuciones: EjecucionTarea[] = [];
  const auditoria: RegistroAuditoria[] = [];
  const buscar = (clave: ClaveTarea) => tareas.find((t) => t.clave === clave) ?? null;
  const repo: TareaProgramadaRepository = {
    async listar() {
      return tareas.map((t) => ({ ...t }));
    },
    async buscarPorClave(clave) {
      const t = buscar(clave);
      return t ? { ...t } : null;
    },
    async actualizar(clave, cambios, a) {
      const t = buscar(clave)!;
      Object.assign(t, cambios);
      auditoria.push(a);
      return { ...t };
    },
    async fijarProxima(clave, proxima) {
      buscar(clave)!.proximaEjecucion = proxima;
    },
    // Mismo contrato que el UPDATE condicional: chequear y marcar sin await de por medio (atomico en JS).
    async tomarCandado(clave, ahora, venceAntesDe, origen, usuarioId, aud) {
      const t = buscar(clave)!;
      if (t.enEjecucion && t.bloqueadaDesde && t.bloqueadaDesde >= venceAntesDe) return null;
      t.enEjecucion = true;
      t.bloqueadaDesde = ahora;
      const id = ejecuciones.length + 1;
      ejecuciones.push({
        id, clave, nombreTarea: t.nombre, inicio: ahora, fin: null, duracionMs: null, estado: "en_curso", origen,
        resumen: null, error: null, usuarioId, usuarioNombre: usuarioId ? `Usuario ${usuarioId}` : null
      });
      if (aud) auditoria.push(aud(id));
      return id;
    },
    async terminar(clave, fin) {
      const e = ejecuciones.find((x) => x.id === fin.ejecucionId)!;
      Object.assign(e, { fin: fin.fin, estado: fin.estado, resumen: fin.resumen, error: fin.error, duracionMs: fin.fin.getTime() - e.inicio.getTime() });
      const t = buscar(clave)!;
      if (t.bloqueadaDesde?.getTime() !== fin.bloqueadaDesde.getTime()) return;
      Object.assign(t, {
        enEjecucion: false, bloqueadaDesde: null, ultimaEjecucion: e.inicio, ultimoResultado: fin.estado,
        ultimaDuracionMs: e.duracionMs, ultimoResumen: fin.estado === "ok" ? fin.resumen : fin.error, proximaEjecucion: fin.proximaEjecucion
      });
    },
    async ejecuciones(f) {
      const todas = ejecuciones.filter((e) => !f.clave || e.clave === f.clave).sort((a, b) => b.id - a.id);
      return { items: todas.slice((f.pagina - 1) * f.tamano, f.pagina * f.tamano), total: todas.length };
    },
    async buscarEjecucion(id) {
      const e = ejecuciones.find((x) => x.id === id);
      return e ? { ...e } : null;
    },
    async podarHistorial(clave, conservar) {
      const propias = ejecuciones.filter((e) => e.clave === clave).sort((a, b) => b.id - a.id);
      const borrar = new Set(propias.slice(conservar).map((e) => e.id));
      for (let i = ejecuciones.length - 1; i >= 0; i--) if (borrar.has(ejecuciones[i]!.id)) ejecuciones.splice(i, 1);
      return borrar.size;
    }
  };
  return { repo, tareas, ejecuciones, auditoria, buscar };
}
