#!/bin/sh
# Copies the LIBER web app (repo ../public) into the app bundle as www/.
# Runs as an Xcode "Run Script" phase (see project.yml → postBuildScripts).
set -eu

SRC="${SRCROOT}/../public"
DST="${BUILT_PRODUCTS_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/www"

if [ ! -f "${SRC}/liber.html" ]; then
  echo "warning: ${SRC}/liber.html not found — LIBER will load the online version (https://liber.fediverse.ro/app/liber.html) instead"
  exit 0
fi

rm -rf "${DST}"
mkdir -p "${DST}"
cp -R "${SRC}/." "${DST}/"
# a service worker cannot register from a file:// bundle; drop it to avoid console noise
rm -f "${DST}/sw.js"

echo "LIBER web app copied into ${DST}"
