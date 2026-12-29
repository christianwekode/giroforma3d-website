# Giroforma3D

Web de impresión 3D por encargo, con una calculadora que lamina el archivo (en el navegador o con Bambu Studio en el servidor) y da un precio aproximado, y una zona de pedidos para seguir cada encargo desde la solicitud hasta la entrega.

Next.js 16, React 19, Tailwind 4 y three.js. Hace falta Node 20.9 o superior y pnpm. Para laminar en Vercel, el proyecto tiene que usar Node 22 o superior.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

| Comando | Qué hace |
| --- | --- |
| `pnpm build` y `pnpm start` | Compila y arranca la versión de producción |
| `pnpm test` | Pruebas de lectura de archivos, laminado, precios, solicitudes, pedidos y pagos |
| `pnpm typecheck` y `pnpm lint` | Tipos y estilo |

## Cómo se calcula el precio

1. Se lee el archivo (STL, OBJ, 3MF o STEP) y se lamina capa a capa: paredes, relleno, capas macizas, puentes y soportes. Lo hace el navegador o el servidor, según [lo que elijas](#elegir-quién-lamina).
2. Del laminado salen el **peso** y el **tiempo** de cada pieza.
3. Con las tarifas:

```
total = gramos × precio del material + horas × precio por hora + preparación
```

El margen se aplica a los tres sumandos y, si el total no llega al pedido mínimo, se cobra el mínimo. La preparación se cobra una vez por pedido. Al enviar la solicitud, el servidor repite la cuenta con sus propias tarifas.

Si el archivo trae varias piezas (varias bandejas, un conjunto montado o un STL con cosas sueltas), se separan, se apoyan en la base y se colocan juntas. Si no caben en una tanda, se reparten en varias y se suman. El precio es el de todo el archivo, que en la web se llama "juego".

La impresora es una Bambu Lab P2S con boquilla de 0,4 mm y los perfiles de Bambu Studio 0,24 mm Standard (Rápido), 0,20 mm Standard (Estándar) y 0,12 mm High Quality (Fino). Si tu máquina tarda más o menos, cambia `FACTOR_TIEMPO`. Las piezas que no caben en la impresora no llevan precio: salen como "A consultar" y se pueden solicitar igual.

Cuentan las opciones elegidas en la web, no las que traiga un 3MF guardadas de Bambu Studio, como la altura de capa o el tipo de relleno. Los bloques auxiliares que solo marcan una zona no se cuentan como pieza.

## Elegir quién lamina

Se elige con la variable de entorno `LAMINADO`:

| | `local` (por defecto) | `servidor` |
| --- | --- | --- |
| Quién lamina | El navegador del visitante, con un laminador propio | Bambu Studio 2.09.02.65, sin modificar, en Vercel Sandbox |
| Resultado | Aproximado. En 235 comparaciones con Bambu Studio 2.09 se desvía de media un 4 % en tiempo de impresión y un 2 % en peso; en la peor, un 16 % y un 8 % | El de Bambu Studio |
| Preparación de la máquina | No la cuenta: son unos 7 minutos por tanda | La cuenta, una vez por tanda |
| Espera | Al momento; entre 10 y 20 segundos en figuras muy detalladas | Unos segundos. Repetir un cálculo es inmediato |
| El archivo | No sale del navegador hasta que se envía la solicitud | Se sube para calcular el precio y no se guarda. La página de privacidad lo dice |

En Vercel, los cambios en las variables de entorno se aplican al volver a desplegar. Para cambiarlo al instante, pon `"laminado": "servidor"` o `"laminado": "local"` en la clave `precios` de [Global Config](#vercel-global-config), que manda sobre la variable.

Con `servidor`, el precio de cada solicitud sale siempre de Bambu Studio, no de lo que mande el navegador. Si Bambu Studio falla, no se usa el otro laminador: sale "A consultar", con un botón para volver a intentarlo, y la solicitud se puede enviar igual. Quien ya tuviera la página abierta al cambiar de modo no pierde lo que estaba haciendo.

### Preparar Vercel para `servidor`

Hay que hacerlo una vez, y repetirlo al cambiar de versión de Bambu Studio. Hacen falta Docker y el programa de Vercel (`pnpm add -g vercel`). Desde la carpeta del proyecto:

```bash
vercel link
vercel vcr login docker
vercel vcr build docker laminador laminador:2.09.02.65 --push
```

Sube la imagen de `laminador/` al registro del proyecto (unos 350 MB). Vercel tarda un poco en prepararla: espera a que salga como `Ready`. Después, pon `LAMINADO=servidor` y vuelve a desplegar. No hacen falta claves: la web se identifica sola dentro de Vercel.

Cada cálculo arranca un equipo aislado y sin internet, con 4 CPU y 8 GB, y lo borra al terminar. El plan gratuito de Vercel incluye 5 horas de CPU y 5.000 arranques al mes; si se agotan, no cobra más, pero los precios salen como "A consultar" hasta que pasan 30 días desde el primer uso. Cada visitante puede pedir 60 cálculos nuevos por hora (`src/lib/bambu/slice.ts`).

### Probarlo en tu ordenador

Pon `LAMINADO=servidor` en `.env.local`. Se usa el Bambu Studio de Aplicaciones o el de `BAMBU_STUDIO`, y tiene que ser la versión 2.09.02.65: con otra, los perfiles no coinciden y falla.

### Cambiar de versión de Bambu Studio

1. En `laminador/Dockerfile`, cambia la dirección de la descarga y su suma `sha256`. Las dos están en la página de versiones de Bambu Studio en GitHub.
2. Pon la misma versión en `ENGINE_VERSION`, en `src/lib/bambu/engine.ts`.
3. Genera los perfiles con los de esa versión: `node laminador/perfiles.mjs CARPETA`, donde `CARPETA` es `resources/profiles` del programa.
4. Vuelve a subir la imagen con la etiqueta nueva y despliega.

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
| `LAMINADO` | local | [Quién lamina](#elegir-quién-lamina): `local` o `servidor` |

### Vercel Global Config

Sirve para cambiar los precios y el laminado sin volver a desplegar. Global Config es el nombre actual de Edge Config.

1. Crea un almacén de Global Config en Vercel y conéctalo a este proyecto. Vercel añade la variable `GLOBAL_CONFIG` (también vale `EDGE_CONFIG`).
2. Crea en él la clave `precios`. Pon solo lo que quieras cambiar:

```json
{
  "precios": {
    "laminado": "local",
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

## Pedidos

Cada solicitud crea un pedido con su propia página, `/pedidos/CLAVE`. El cliente recibe el enlace por correo y entra escribiendo el correo con el que lo pidió. Los pedidos se gestionan en `/admin`.

```
En revisión → Pago pendiente → Pagado → En fabricación → Enviado → Finalizado
```

- **Cancelado:** el cliente puede cancelar hasta que paga, y el administrador hasta que lo envía. Si ya estaba pagado, se devuelve el dinero por Stripe.
- **En disputa:** el cliente puede reclamar desde que paga hasta 14 días después de finalizar. El administrador lo resuelve dejándolo donde estaba, repitiendo la pieza o devolviendo todo o una parte.

Quién puede hacer qué en cada estado está en `src/lib/orders/rules.ts`.

### Probarlo en tu ordenador

Crea `.env.local` con `ADMIN_USUARIO` y `ADMIN_PASSWORD` y arranca `pnpm dev`. No hace falta nada más: los pedidos se guardan en `.datos/`, los correos en `.correos/` y el pago se simula con un botón. Borra `.datos/` para empezar de cero.

### Ponerlo en marcha en Vercel

1. **Base de datos.** En el proyecto, Storage > Create Database > Neon, con el plan gratuito. Al conectarla, Vercel añade `DATABASE_URL`. Las tablas se crean solas la primera vez.
2. **Administración.** Añade `ADMIN_USUARIO` y `ADMIN_PASSWORD`. Al cambiar cualquiera de las dos se cierran las sesiones abiertas.
3. **Pago.** Añade `STRIPE_SECRET_KEY`. En Stripe, crea un webhook que apunte a `https://TU-DOMINIO/api/stripe` con el evento `checkout.session.completed` y copia su secreto en `STRIPE_WEBHOOK_SECRET`. Para probar una vista previa sin Stripe, pon `PAGO_SIMULADO=1` solo en Preview.
4. **Correo.** Los clientes también reciben correos, así que hace falta un dominio verificado. Lo tienes en el apartado siguiente.
5. **Dirección.** Si tienes dominio propio, ponlo en `URL_WEB` para los enlaces de los correos.

Vuelve a desplegar después de añadir las variables. Sin base de datos, las solicitudes de presupuesto fallan.

### Lo que es provisional

- **El acceso.** El servidor compara lo que escribes con las variables de entorno y el navegador guarda una clave firmada en `localStorage`. Está en `src/lib/orders/access.ts` y `src/lib/orders/browser.ts`, que es lo que cambiará con Supabase.
- **Los archivos.** Se guardan en la propia base de datos para no depender de otro servicio. El plan gratuito de Neon da 0,5 GB, suficiente para pruebas. El guardado está en `src/lib/orders/files.ts`.

Supabase también es Postgres, así que para cambiar la base de datos basta con poner su `DATABASE_URL`.

## Correo

Los avisos de pedidos y los mensajes de contacto llegan a `CORREO_DESTINO` (por defecto, christian@wekode.es). El de una solicitud nueva lleva el archivo adjunto. Los clientes reciben un correo con el enlace a su pedido cada vez que cambia algo o les escribes.

Elige una opción:

- **Resend:** `RESEND_API_KEY` con tu clave y `CORREO_REMITENTE` con una dirección de un dominio verificado en Resend. Sin `CORREO_REMITENTE` se usa la dirección de pruebas de Resend, que solo entrega al correo de la propia cuenta: a los clientes no les llegaría nada.
- **Otro servidor:** `SMTP_URL`, por ejemplo `smtps://usuario:clave@smtp.tudominio.com:465`, y `CORREO_REMITENTE`.

Sin ninguna de las dos, `pnpm dev` guarda cada correo en `.correos/` en vez de enviarlo. En producción, si el correo de una solicitud no sale, el pedido queda guardado y el visitante ve el enlace en pantalla.

## Tamaño de los archivos

El límite es de 5 MB y está en `src/lib/files.ts`. Vercel no acepta peticiones de más de 4,5 MB, así que el archivo se comprime antes de enviarlo. Los 3MF ya vienen comprimidos y su límite es de 4,4 MB. Para subirlo más habría que pasar los archivos por un almacén como Vercel Blob.

En los mensajes de un pedido caben 10 archivos de 5 MB. Se suben en trozos de hasta 4 MB, así que ese límite de Vercel no les afecta.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Correo, teléfono, Instagram y menú | `src/lib/site.ts` |
| Materiales, colores, acabados y rellenos | `src/lib/options.ts` |
| Fotos | `src/assets/` |
| Textos legales | `src/app/(web)/(legal)/` |
| Contenido de los correos de pedidos | `src/lib/orders/mails.ts` |
| Contenido del correo de contacto | `src/lib/mail/templates.ts` |
| Estados, permisos y plazos de los pedidos | `src/lib/orders/rules.ts` |
| Textos de cada estado | `src/lib/orders/texts.ts` |
| Tablas de la base de datos | `src/lib/db/schema.ts` |
| Pago con Stripe | `src/lib/orders/payments.ts` |
| Páginas de pedidos y administración | `src/components/orders/` y `src/components/admin/` |
| Lectura de archivos 3D y colocación de las piezas | `src/lib/mesh/` |
| Laminado en el navegador | `src/lib/slicer/` |
| Laminado con Bambu Studio | `src/lib/bambu/` y `laminador/` |
| Calculadora | `src/components/quote/` |
