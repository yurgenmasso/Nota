# Nota

Ventana flotante **siempre encima** para Windows: pega texto o tareas de seguimiento y tenlas visibles sobre el navegador, el IDE o cualquier otra aplicación, sin distracciones.

## Características

- Siempre encima real (`screen-saver`), con botón de chincheta para activarlo/desactivarlo.
- Ventana sin marco, arrastrable desde la barra superior y redimensionable.
- Colapsar a una barra delgada con la primera línea de la nota.
- Pegado limpio: `Ctrl+V` inserta solo texto plano, sin estilos de páginas web.
- Copiar todo y limpiar nota (con confirmación rápida).
- Control de opacidad del 40% al 100%.
- Autoguardado automático de texto, posición, tamaño, opacidad y estado del pin en `%APPDATA%\Nota\nota-state.json`.

## Desarrollo

```bash
npm install
npm start
```

## Compilar el instalador

```bash
npm run build
```

Genera el instalador NSIS (`.exe`) en `dist/`, con accesos directos en escritorio y menú inicio.

## Release

Al subir un tag `v*` (por ejemplo `v1.0.0`), GitHub Actions compila en `windows-latest` y publica el Release con el instalador `.exe`.
