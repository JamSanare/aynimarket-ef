# Ejecución con Docker

```bash
docker build -t aynimarket:t3 .
docker run --rm -p 3000:3000 -e JWT_SECRET="cambie-este-secreto" aynimarket:t3
```

Verificación: `curl http://localhost:3000/api/salud` debe responder `{"estado":"ok",...}`.

## Por qué Docker en este proyecto

La aplicación usa SQLite embebido (`node:sqlite`), así que no necesita un contenedor de base de datos. Docker se usa para lo que sí aporta: una imagen reproducible (Node 22 Alpine, `npm ci --omit=dev`) que deja fuera de la imagen todas las herramientas de prueba, incluidas las dependencias con vulnerabilidades conocidas (ver DEF-09 y `reports/npm-audit.json`).

## Validación

- **Pipeline:** el job `docker` de `.github/workflows/ci.yml` construye la imagen, levanta el contenedor y hace una prueba de humo (`/api/salud` y `/api/productos`). Es la evidencia de que la imagen funciona.
- **Local:** la máquina de desarrollo del equipo (Windows) no tiene Docker instalado, por lo que la imagen no se ha construido localmente. La validación queda a cargo del pipeline.
