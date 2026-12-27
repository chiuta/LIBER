# LIBER — server Node.js fără dependențe + PWA single-file
# Apache-2.0 — Alexio
#
#   docker build -t liber .
#   docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
#   docker run -d --name liber-demo -p 8787:8787 -e LIBER_DEMO=1 liber

FROM node:24-alpine

LABEL org.opencontainers.image.title="LIBER" \
      org.opencontainers.image.description="Real-time community map of likely-free parking spots (server + PWA)" \
      org.opencontainers.image.source="https://github.com/chiuta/LIBER" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.authors="Alexio <alexio@trom.tf>"

ENV NODE_ENV=production \
    PORT=8787 \
    HOST=0.0.0.0 \
    LIBER_DATA=/app/data \
    LIBER_PUBLIC=/app/public

WORKDIR /app

# Nu există dependențe npm — copiem doar ce rulează.
COPY package.json LICENSE NOTICE ./
COPY server/ ./server/
COPY public/ ./public/

# Datele persistente (celule, istoric, dispozitive) trăiesc în /app/data.
RUN mkdir -p /app/data && chown -R node:node /app
VOLUME ["/app/data"]

USER node
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/health >/dev/null 2>&1 || exit 1

# `node` direct (nu prin npm) ca să primească SIGTERM și să salveze datele la oprire.
CMD ["node", "server/server.js"]
