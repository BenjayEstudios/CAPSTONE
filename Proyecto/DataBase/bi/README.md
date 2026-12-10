# BI con Metabase (KAN-221)

Lo que necesita el Metabase local para conectarse a la base de Cotizapp y
armar el tablero **Cotizapp · BI**. La guía completa, con cómo levantarlo y
la base con los datos de la demo, está en
[docs/desarrollo/METABASE.md](../../docs/desarrollo/METABASE.md).

| Archivo | Qué hace |
|---|---|
| `usuario-solo-lectura.sql` | Crea `cotizapp_bi`, con `SELECT` solo sobre las tablas del tablero. La clave se pasa al ejecutarlo. |
| `armar-tableros.py` | Por la API de Metabase: hace el asistente inicial, conecta la base, crea las preguntas y arma el tablero. |
| `tableros/*.sql` | Una pregunta por archivo. Los comentarios `-- clave: valor` del encabezado dicen el título, el gráfico y el formato. |

Para agregar una pregunta: crear su `.sql` y darle una posición en
`DISPOSICION`, dentro de `armar-tableros.py`.
