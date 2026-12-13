import { HttpErrorResponse } from "@angular/common/http";

/**
 * Codigo de error del backend ({ error: { code } }) de una respuesta pedida
 * como blob: con responseType "blob" el cuerpo del error tambien llega como
 * Blob y hay que leerlo para saber el codigo. undefined si no se puede leer.
 */
export async function codigoDeErrorBlob(err: unknown): Promise<string | undefined> {
  if (!(err instanceof HttpErrorResponse)) return undefined;
  try {
    const cuerpo: unknown = err.error instanceof Blob ? JSON.parse(await err.error.text()) : err.error;
    return (cuerpo as { error?: { code?: string } } | null)?.error?.code;
  } catch {
    return undefined;
  }
}
