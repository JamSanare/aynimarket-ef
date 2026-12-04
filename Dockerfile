# Imagen de la aplicación AyniMarket (Rúbrica T3, criterio 2: Docker cuando corresponde).
# Usa node:sqlite integrado (Node >= 22.13), por lo que no requiere compilar módulos nativos.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DB_CLIENT=sqlite \
    SQLITE_FILE=/app/data/aynimarket.sqlite \
    UPLOADS_DIR=/app/uploads

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY db ./db
COPY public ./public
COPY knexfile.js ./
RUN mkdir -p /app/data /app/uploads

EXPOSE 3000
# JWT_SECRET es obligatorio en producción (src/config.js); pasarlo con -e JWT_SECRET=...
CMD ["node", "src/server.js"]
