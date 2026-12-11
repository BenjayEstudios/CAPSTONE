import { createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CorreoSmtp } from "./correo-smtp.js";
import { CorreoRedirigido } from "./correo-redirigido.js";
import { CorreoEnMemoria } from "./correo-memoria.js";

// Servidor SMTP minimo en memoria (sin TLS): registra comandos y el DATA.
// Sirve para comprobar que CorreoSmtp habla SMTP de verdad con nodemailer
// (host, puerto, usuario, clave y remitente), sin salir a internet.
function servidorSmtp() {
  const comandos: string[] = [];
  const mensajes: string[] = [];
  const server: Server = createServer((s: Socket) => {
    let enData = false;
    let data = "";
    let resto = "";
    s.write("220 prueba ESMTP\r\n");
    s.on("data", (chunk) => {
      resto += chunk.toString("utf8");
      let i: number;
      while ((i = resto.indexOf("\r\n")) >= 0) {
        const linea = resto.slice(0, i);
        resto = resto.slice(i + 2);
        if (enData) {
          if (linea === ".") {
            enData = false;
            mensajes.push(data);
            data = "";
            s.write("250 OK encolado\r\n");
          } else data += linea + "\n";
          continue;
        }
        comandos.push(linea);
        const cmd = linea.split(" ")[0]!.toUpperCase();
        if (cmd === "EHLO") s.write("250-prueba\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (cmd === "AUTH") s.write("235 Autenticado\r\n");
        else if (cmd === "DATA") {
          enData = true;
          s.write("354 Adelante\r\n");
        } else if (cmd === "QUIT") {
          s.write("221 Chao\r\n");
          s.end();
        } else s.write("250 OK\r\n");
      }
    });
  });
  return new Promise<{ puerto: number; comandos: string[]; mensajes: string[]; cerrar: () => Promise<void> }>((listo) => {
    server.listen(0, "127.0.0.1", () =>
      listo({
        puerto: (server.address() as AddressInfo).port,
        comandos,
        mensajes,
        cerrar: () => new Promise((r) => server.close(() => r()))
      })
    );
  });
}

let cerrar: (() => Promise<void>) | null = null;
afterEach(async () => {
  await cerrar?.();
  cerrar = null;
});

describe("CorreoSmtp", () => {
  it("entrega por SMTP con autenticacion, remitente, asunto, texto y HTML", async () => {
    const srv = await servidorSmtp();
    cerrar = srv.cerrar;
    const smtp = new CorreoSmtp({ host: "127.0.0.1", port: srv.puerto, user: "usuario-smtp", pass: "clave-smtp", from: "Cotizapp <demo@x.cl>", secure: false });
    await smtp.enviar({ para: "ana@x.cl", asunto: "Confirmacion de compra CM-1", texto: "Hola Ana", html: "<p>Hola <strong>Ana</strong></p>" });

    expect(srv.comandos.some((c) => c.startsWith("AUTH PLAIN") || c.startsWith("AUTH LOGIN"))).toBe(true);
    expect(srv.comandos).toContain("MAIL FROM:<demo@x.cl>");
    expect(srv.comandos).toContain("RCPT TO:<ana@x.cl>");
    const msg = srv.mensajes[0]!;
    expect(msg).toContain("Subject: Confirmacion de compra CM-1");
    expect(msg).toContain("From: Cotizapp <demo@x.cl>");
    expect(msg).toContain("text/plain");
    expect(msg).toContain("text/html");
  });

  it("sin usuario no autentica", async () => {
    const srv = await servidorSmtp();
    cerrar = srv.cerrar;
    await new CorreoSmtp({ host: "127.0.0.1", port: srv.puerto, from: "demo@x.cl" }).enviar({ para: "a@x.cl", asunto: "x", texto: "y" });
    expect(srv.comandos.some((c) => c.startsWith("AUTH"))).toBe(false);
    expect(srv.mensajes).toHaveLength(1);
  });
});

describe("CorreoRedirigido", () => {
  it("manda todo a la casilla y deja el destinatario original en el asunto", async () => {
    const memoria = new CorreoEnMemoria();
    await new CorreoRedirigido(memoria, "demo@gmail.com").enviar({ para: "compras@elfogon.test", asunto: "Confirmacion de compra CM-1", texto: "t", html: "<p>t</p>" });
    expect(memoria.enviados).toEqual([
      { para: "demo@gmail.com", asunto: "[para: compras@elfogon.test] Confirmacion de compra CM-1", texto: "t", html: "<p>t</p>" }
    ]);
  });
});
