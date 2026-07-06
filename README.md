# Quiniela React para GitHub Pages

Version estatica de la quiniela pensada para GitHub Pages y JSONBin.

## Arranque local

```bash
npm install
npm run dev
```

Si no configuras JSONBin, la app funciona en modo demo usando `localStorage`.

## JSONBin

1. Entra en https://jsonbin.io/app/bins.
2. Crea un bin nuevo copiando el contenido de `jsonbin.seed.json`.
3. Crea un Access Key con permisos `Bins Read` y `Bins Update`.
4. Copia `.env.example` a `.env` y rellena:

```bash
VITE_JSONBIN_BIN_ID=tu_bin_id
VITE_JSONBIN_ACCESS_KEY=tu_access_key
VITE_BASE_PATH=./
```

JSONBin documenta la lectura con `GET /v3/b/<BIN_ID>/latest` y la actualizacion con `PUT /v3/b/<BIN_ID>`, usando `X-Access-Key` para apps JavaScript.

Tambien puedes crear el bin desde terminal sin guardar claves:

```bash
export JSONBIN_MASTER_KEY='tu_master_key'
npm run jsonbin:create
```

El comando imprimira `VITE_JSONBIN_BIN_ID=...`.

Para probar que la app podra leer y escribir:

```bash
export VITE_JSONBIN_BIN_ID='tu_bin_id'
export VITE_JSONBIN_ACCESS_KEY='tu_access_key_con_read_y_update'
npm run jsonbin:test
```

## Accesos iniciales

Usuario admin inicial:

- Usuario: `admin`
- Password: `admin1234`

El codigo admin opcional inicial tambien es `admin1234`. Cambialo editando el hash `adminInviteCodeHash` en JSONBin.

## Publicar en GitHub Pages

```bash
npm run build
```

Este repo incluye `.github/workflows/pages.yml`. Al hacer push a `main`, GitHub Actions compila React y publica `dist/` en GitHub Pages.

En el repositorio de GitHub configura estos secrets si quieres usar JSONBin en produccion:

- `VITE_JSONBIN_BIN_ID`
- `VITE_JSONBIN_ACCESS_KEY`

En Settings > Pages selecciona como fuente `GitHub Actions`.

## Nota de seguridad

GitHub Pages no ejecuta backend. Cualquier clave incluida en React puede verse desde el navegador. Para una quiniela entre conocidos usa `X-Access-Key` con permisos minimos. Para seguridad real, validacion privada de usuarios o claves ocultas, la version Python o un backend intermedio es la opcion correcta.

## Version Python

La version Flask original queda conservada en la carpeta `python/`.
