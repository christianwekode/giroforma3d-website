# Giroforma3D

Web de impresión 3D por encargo, con una calculadora que lamina el archivo en el navegador y da un precio aproximado.

Next.js 16, React 19, Tailwind 4 y three.js. Hace falta Node 20.9 o superior y pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

| Comando | Qué hace |
| --- | --- |
| `pnpm build` y `pnpm start` | Compila y arranca la versión de producción |
| `pnpm test` | Pruebas de lectura de archivos, laminado, precios y solicitudes |
| `pnpm typecheck` y `pnpm lint` | Tipos y estilo |

## Cómo se calcula el precio

1. El navegador lee el archivo (STL, OBJ, 3MF o STEP) y lo lamina capa a capa en segundo plano: paredes, relleno, capas macizas, puentes y soportes.
2. Del laminado salen el **peso** y el **tiempo** de cada pieza.
3. Con las tarifas:

```
total = gramos × precio del material + horas × precio por hora + preparación
```

El margen se aplica a los tres sumandos y, si el total no llega al pedido mínimo, se cobra el mínimo. La preparación se cobra una vez por pedido. Al enviar la solicitud, el servidor repite la cuenta con sus propias tarifas.

Si el archivo trae varias piezas (varias bandejas, un conjunto montado o un STL con cosas sueltas), se separan, se apoyan en la base y se colocan juntas. Si no caben en una tanda, se reparten en varias y se suman. El precio es el de todo el archivo, que en la web se llama "juego".

El laminado imita a una Bambu Lab P2S con boquilla de 0,4 mm y los perfiles de Bambu Studio 0,24 mm Standard (Rápido), 0,20 mm Standard (Estándar) y 0,12 mm High Quality (Fino). En 86 comparaciones con Bambu Studio se desvía de media un 5 % en tiempo y un 2 % en peso. Si tu máquina tarda más o menos, cambia `FACTOR_TIEMPO`. Las piezas que no caben en la impresora no llevan precio: salen como "A consultar" y se pueden solicitar igual.

## Cambiar los precios

Hay dos formas. Si usas las dos, manda Global Config.

### Variables de entorno

Están todas en [`.env.example`](.env.example). En local, cópialo como `.env.local`. En Vercel, añádelas al proyecto y vuelve a desplegar.

| Variable | Por defecto | Qué es |
| --- | --- | --- |
| `PRECIO_PLA_KG` | 40 | Euros por kilo de PLA |
| `PRECIO_PETG_KG` | 45 | Euros por kilo de PETG |
| `PRECIO_HORA` | 1.5 | Euros por hora de impresión |
| `PRECIO_PREPARACION` | 3 | Euros por pedido |
| `PEDIDO_MINIMO` | 0 | Euros |
| `MARGEN_PORCENTAJE` | 0 | 20 significa un 20 % más |
| `PLAZO_DIAS_BASE` | 1 | Días laborables que se suman siempre |
| `PLAZO_HORAS_POR_DIA` | 10 | Horas de impresión que caben en un día |
| `FACTOR_TIEMPO` | 1 | 1.1 si tu máquina tarda un 10 % más |

### Vercel Global Config

Sirve para cambiar los precios sin volver a desplegar. Global Config es el nombre actual de Edge Config.

1. Crea un almacén de Global Config en Vercel y conéctalo a este proyecto. Vercel añade la variable `GLOBAL_CONFIG` (también vale `EDGE_CONFIG`).
2. Crea en él la clave `precios`. Pon solo lo que quieras cambiar:

```json
{
  "precios": {
    "materiales": {
      "PLA": { "precioKg": 38 },
      "PETG": { "precioKg": 44 }
    },
    "precioHora": 1.8,
    "preparacion": 3,
    "pedidoMinimo": 10,
    "margenPorcentaje": 0,
    "plazo": { "diasBase": 1, "horasPorDia": 10 }
  }
}
```

Los demás campos, como las medidas de la impresora (`impresora.volumenMm`), están en `DEFAULT_CONFIG`, en `src/lib/pricing/config.ts`. Un valor mal escrito se ignora y queda anotado en los registros del servidor. Los precios se leen al abrir la calculadora.

## Correo

Las solicitudes llegan a `CORREO_DESTINO` (por defecto, christian@wekode.es) con todos los datos y el archivo adjunto. Al responder, contestas directamente al cliente.

Elige una opción:

- **Resend:** `RESEND_API_KEY` con tu clave y `CORREO_REMITENTE` con una dirección de un dominio verificado en Resend. Sin `CORREO_REMITENTE` se usa la dirección de pruebas de Resend, que solo entrega al correo de la propia cuenta.
- **Otro servidor:** `SMTP_URL`, por ejemplo `smtps://usuario:clave@smtp.tudominio.com:465`, y `CORREO_REMITENTE`.

Sin ninguna de las dos, `pnpm dev` guarda cada correo en `.correos/` en vez de enviarlo. En producción, el visitante ve un aviso de que no se ha podido enviar.

## Tamaño de los archivos

El límite es de 5 MB y está en `src/lib/files.ts`. Vercel no acepta peticiones de más de 4,5 MB, así que el archivo se comprime antes de enviarlo. Los 3MF ya vienen comprimidos y su límite es de 4,4 MB. Para subirlo más habría que pasar los archivos por un almacén como Vercel Blob.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Correo, teléfono, Instagram y menú | `src/lib/site.ts` |
| Materiales, colores, acabados y rellenos | `src/lib/options.ts` |
| Fotos | `src/assets/` |
| Textos legales | `src/app/(legal)/` |
| Contenido del correo | `src/lib/mail/templates.ts` |
| Lectura de archivos 3D y colocación de las piezas | `src/lib/mesh/` |
| Laminado | `src/lib/slicer/` |
| Calculadora | `src/components/quote/` |
