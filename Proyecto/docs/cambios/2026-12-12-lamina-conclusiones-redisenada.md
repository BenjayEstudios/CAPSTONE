# Lámina de conclusiones rediseñada, más limpia

**Fecha:** 2026-12-12 · **Épica:** KAN-203 · **Ticket:** KAN-205

## Por qué

Samuel pidió una lámina de «Conclusiones y proyección» más limpia. La anterior
tenía una franja oscura con un trofeo y «Falta: validarlo con usuarios piloto»,
tres tarjetas con viñetas («Disponible en entorno de QA», «Siguiente», «Lo que
queda») y un espacio vacío abajo. Además repetía cosas que la comisión ya ve en
la demo: correo con plantillas, tareas programadas, PayPal e IA.

## Qué cambió

### `Fase 3/Defensa_final_Cotizap_diciembre.pptx`

Se editó en su lugar. Antes de editarla se comprobó que no tenía lock y que
era idéntica a la última versión escrita. Respaldo:
`respaldo-pre-conclusiones.pptx`, en el scratchpad de la sesión.

Solo cambian estas partes:

- **Lámina 15** (`slide15.xml`, con el número 13 en pantalla). Se conservan el
  logo, el rótulo «04 · CIERRE», el título, el pie y el número de página. El
  resto se reemplaza por tres bloques, sin viñetas:
  1. Una frase a 30 pt en petróleo, con barra de acento verde azulado:
     «**Cotizapp funciona de punta a punta:** tienda web, panel del proveedor,
     administración y app móvil, en QA.»
  2. Tres tarjetas de cifra, con el estilo de las tarjetas de la lámina de
     flujo de caja (fondo `EEF6F6`, cifra a 60 pt):
     - «7/7 · objetivos cumplidos»;
     - «2.160 · pruebas automáticas»;
     - «Mes 7 · equilibrio del negocio».
  3. Una franja petróleo con el rótulo «PRÓXIMOS PASOS» y tres pasos unidos por
     flechas. Cada paso lleva un círculo con su ícono del deck y un número en
     ámbar:
     1. «Piloto con usuarios reales»;
     2. «Facturación SII vía proveedor autorizado»;
     3. «Colas con Redis y logística».
- **Relaciones** (`slide15.xml.rels`): se agregan `rId9` a `rId11` para los
  tres íconos. Las relaciones anteriores quedan.
- **Media:** una entrada nueva al final del paquete, `media/image76.png`. Es el
  ícono de usuarios del deck (`image24`), recoloreado a blanco para la franja
  oscura. Los íconos de documento y camión son los del deck (`image27` e
  `image28`).
- **Nota de la lámina 15** (`notesSlide15.xml`, cerca de 1:00): frase de
  resumen, las tres cifras y los tres pasos.

Salen de la lámina, porque se ven en la demo o son de menor nivel:

- PayPal;
- correo con plantillas y tareas programadas;
- vencer órdenes impagas y precios por presentación.

El guion indica decir estos dos últimos solo si preguntan.

### Cifras

Se tomaron de lo ya verificado el 12-12. No se volvieron a contar en esta
edición:

- **7/7:** la lámina de objetivos.
- **2.160 pruebas:** `main` en `235db4b`, en
  [la entrada de QA](2026-12-12-presentacion-con-la-version-de-qa.md).
- **Mes 7:** el escenario ajustado de
  [FLUJO-DE-CAJA.md](../negocio/FLUJO-DE-CAJA.md).

### Guiones

- **Guion detallado** (`Cotizapp-Guion-Detallado.docx` y `.pdf`, 23 páginas):
  - lámina 15 con la nueva pantalla, qué decir y cómo explicarla;
  - la referencia de la lámina 4 al «Falta» ahora apunta al paso 1 de
    «Próximos pasos».
  - En la respuesta a «¿Es viable como emprendimiento?» se cambió «el
    pesimista no se paga en cinco años». Con el escenario ajustado, la caja
    del pesimista vuelve a positivo en el mes 48
    ([GASTOS-Y-ESCENARIO-AJUSTADO.md](../negocio/GASTOS-Y-ESCENARIO-AJUSTADO.md)).
- **`Cotizapp-Guion-Presentacion.pdf`:** regenerado desde los mismos datos.

## Verificación

- `validate.py --original` contra el respaldo: pasa.
- El paquete conserva el orden y la compresión de las 180 entradas originales.
- Render con LibreOffice: las 16 láminas abren. En la 15 no hay texto cortado
  ni huecos.
