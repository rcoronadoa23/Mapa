# Geovisor científico — Abejas nativas de Santa Cruz de la Sierra

Mapa interactivo de nidos de abejas nativas sin aguijón (Meliponini) y
*Apis mellifera* en el área urbana de Santa Cruz de la Sierra, Bolivia.
Elaborado por **Roger Coronado**.

## Contenido
- `index.html` — entrada del geovisor
- `css/leaflet.css` — Leaflet (sin cambios)
- `css/geovisor.css` — estilos nuevos del panel/geovisor
- `js/leaflet.js` — Leaflet (sin cambios)
- `js/geovisor.js` — lógica: filtros, estadísticas, popups, sincronización
- `data/abejas_scz_mapa_1.js` — **datos originales intactos**
- `img/abeja-nativa.jpg` — foto de abeja nativa (opcional; si falta se usa un SVG)

## Funcionalidades
- KPIs: total de **nidos** (suma de `NIDO_CANT_`), especies, géneros, puntos.
- Ranking "Especies más abundantes" ordenado y con porcentaje.
- Filtro individual por especie (sincroniza mapa, KPIs y ranking).
- Pestaña "Consulta de nidos": al hacer clic en un punto muestra género,
  nombre común, especie, nº de nidos y coordenadas en una línea.
- Popups minimalistas (sin tablas).
- Dos basemaps **sin API key**: CARTO Positron (gris) y Google Satellite.
- `maxZoom: 21`; tamaño de punto crece hasta zoom 19 y **se mantiene igual en 19, 20 y 21**.
- Responsive: en móvil el panel se convierte en hoja inferior colapsable.

## Publicar en GitHub Pages
1. Crea un repositorio y sube **todos** los archivos respetando la estructura.
2. Asegúrate de que `data/abejas_scz_mapa_1.js` sea el **archivo completo original**.
3. En GitHub → *Settings → Pages* → *Source*: `Deploy from a branch`
   → Branch `main` → carpeta `/ (root)` → **Save**.
4. Espera ~1 min. La URL será `https://<usuario>.github.io/<repo>/`.

> Si añades la foto, guárdala como `img/abeja-nativa.jpg`. Si no, el geovisor
> muestra automáticamente un SVG de respaldo con una abeja nativa estilizada.

## Notas técnicas
- No se modifican coordenadas ni registros: `data/…js` se consume tal cual.
- `NIDO_CANT_` = nº de nidos en ese punto; el total es la **suma**.
- Si varias especies comparten coordenada, se dibujan con un pequeño
  desplazamiento determinista para que todas sean clicables.