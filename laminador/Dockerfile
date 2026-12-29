# Bambu Studio oficial para Linux, sin modificar, para laminar sin pantalla.
# La versión tiene que ser la misma que ENGINE_VERSION, en src/lib/bambu/engine.ts.
# Cómo se construye y se sube a Vercel está en el README.

FROM ubuntu:24.04 AS descarga
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends squashfs-tools
ADD --checksum=sha256:7a94fed5e851157dd6ec18877a7657dd6d6407284c592736d3144555ed5bc04c \
  https://github.com/bambulab/BambuStudio/releases/download/v02.09.02.65/BambuStudio_ubuntu24.04-v02.09.02.65-20261208142859.AppImage \
  /bambu.AppImage
# Un AppImage es un programa pequeño con los archivos pegados detrás. Se sacan sin ejecutarlo.
RUN set -e; \
  number() { od -An -t "u$2" -j "$1" -N "$2" /bambu.AppImage | tr -d ' '; }; \
  start=$(( $(number 40 8) + $(number 58 2) * $(number 60 2) )); \
  unsquashfs -quiet -no-progress -dest /bambu -offset "$start" /bambu.AppImage; \
  test -x /bambu/bin/bambu-studio
# Algunos perfiles vienen sin permiso de lectura, y el laminado no se hace como administrador.
# Los dibujos de errores de la impresora ocupan 200 MB y no hacen falta para laminar.
RUN chmod -R a+rX /bambu && rm -rf /bambu/resources/hms

FROM ubuntu:24.04
RUN apt-get update -qq \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    ca-certificates libdbus-1-3 libegl1 libgl1 libglu1-mesa libgstreamer-plugins-base1.0-0 libgstreamer1.0-0 \
    libgtk-3-0t64 libsecret-1-0 libsoup-3.0-0 libwebkit2gtk-4.1-0 \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -m 1777 /trabajo
COPY --from=descarga /bambu/bin /opt/bambu/bin
COPY --from=descarga /bambu/resources /opt/bambu/resources
ENV LD_LIBRARY_PATH=/opt/bambu/bin LC_ALL=C
WORKDIR /trabajo
