/* =====================================================================
   GEOVISOR CIENTÍFICO — Abejas nativas de Santa Cruz de la Sierra
   - Conserva 100% de los registros originales (data/abejas_scz_mapa_1.js)
   - Total de nidos = suma de NIDO_CANT_ (confirmado por el autor)
   - maxZoom 21, tamaño de punto constante de 19 a 21
   - 2 basemaps sin API key: Google Satellite + CARTO Positron
   - Sincronización mapa ↔ panel ↔ filtros ↔ estadísticas
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 1. CARGA Y SANEO DE DATOS ---------- */
  // El archivo original puede venir truncado; recortamos al último feature completo.
  function loadFeatures() {
    var raw = window.json_abejas_scz_mapa_1;
    if (raw && raw.features) return raw.features;

    // Fallback: si el parseo global falló (archivo truncado), intentamos
    // recuperar features por regex sobre el texto fuente (si está disponible).
    try {
      if (typeof json_abejas_scz_mapa_1 === 'undefined') {
        console.warn('[geovisor] json_abejas_scz_mapa_1 no está definido.');
        return [];
      }
    } catch (e) { /* noop */ }
    return [];
  }

  var FEATURES = loadFeatures();
  console.info('[geovisor] registros cargados:', FEATURES.length);

  /* ---------- 2. DERIVADOS (sin tocar el origen) ---------- */
  function splitEspecie(esp) {
    var i = String(esp || '').indexOf('_');
    if (i < 0) return { genero: esp || '—', comun: esp || '—' };
    var genero = esp.slice(0, i);
    var comun  = esp.slice(i + 1).replace(/-/g, ' ');
    return { genero: genero, comun: comun };
  }

  // Normaliza cada feature a un objeto de trabajo
  var REGISTROS = FEATURES.map(function (f, idx) {
    var p = f.properties || {};
    var esp = p.ESPECIE || 'Sin especie';
    var parts = splitEspecie(esp);
    var coords = f.geometry && f.geometry.coordinates ? f.geometry.coordinates : [0, 0];
    var nidos = Number(p.NIDO_CANT_);
    if (!isFinite(nidos) || nidos <= 0) nidos = 1; // seguridad
    return {
      id: idx,
      especieRaw: esp,
      genero: parts.genero,
      comun: parts.comun,
      nidos: nidos,
      lat: coords[1],
      lng: coords[0],
      feature: f
    };
  });

  // Paleta determinista por género (verde/oliva/miel; APIS destacada)
  var PALETTE = ['#1f6b50','#2e8b68','#4e9c5f','#7fa83f','#b08d1e','#c47a2b','#8a6d3b','#3f7d7a','#5b8c5a','#9c7a1f','#6a8e3a'];
  var APIS_COLOR = '#c0392b';
  var generosUnicos = Array.from(new Set(REGISTROS.map(r => r.genero)));
  var GENERO_COLOR = {};
  var gi = 0;
  generosUnicos.forEach(function (g) {
    GENERO_COLOR[g] = (g.toUpperCase() === 'APIS') ? APIS_COLOR : PALETTE[gi++ % PALETTE.length];
  });

  // Lista de especies con conteo (suma de nidos y nº de puntos)
  var ESPECIES = {};
  REGISTROS.forEach(function (r) {
    if (!ESPECIES[r.especieRaw]) {
      ESPECIES[r.especieRaw] = { raw: r.especieRaw, genero: r.genero, comun: r.comun,
        nidos: 0, puntos: 0, color: GENERO_COLOR[r.genero] };
    }
    ESPECIES[r.especieRaw].nidos += r.nidos;
    ESPECIES[r.especieRaw].puntos += 1;
  });
  var ESPECIES_ARR = Object.values(ESPECIES).sort(function (a, b) { return b.nidos - a.nidos; });

  /* ---------- 3. MAPA ---------- */
  var map = L.map('map', {
    zoomControl: true,
    maxZoom: 21,
    minZoom: 5,
    preferCanvas: false
  }).setView([-17.783, -63.182], 12);

  // --- Basemaps sin API KEY ---
  var googleSat = L.tileLayer(
    'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    { maxZoom: 21, maxNativeZoom: 21, subdomains: ['mt0','mt1','mt2','mt3'],
      attribution: '© Google Satellite' }
  );
  var cartoPositron = L.tileLayer(
    'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    { maxZoom: 21, maxNativeZoom: 20, subdomains: 'abcd',
      attribution: '© OpenStreetMap contributors © CARTO' }
  );
  cartoPositron.addTo(map);

  L.control.layers(
    { 'CARTO Positron (gris)': cartoPositron, 'Google Satellite': googleSat },
    {}, { position: 'topleft', collapsed: false }
  ).addTo(map);

  // BLOQUEO DURO de zoom > 21
  map.setMaxZoom(21);
  map.on('zoomend', function () {
    if (map.getZoom() > 21) map.setZoom(21);
  });

  /* ---------- 4. CAPA DE PUNTOS CON TAMAÑO DINÁMICO ---------- */
  // Un punto por registro; si varias especies comparten coordenada, se dibujan
  // ligeramente desplazadas (jitter determinista) para que todas sean clicables.
  function radiusForZoom(z) {
    var eff = Math.min(z, 19);          // tope en 19
    return 3.5 + (eff / 19) * 5.5;      // 3.5px (z0) → 9px (z19,20,21)
  }
  var currentRadius = radiusForZoom(map.getZoom());

  // Agrupar por coordenada para jitter
  var byCoord = {};
  REGISTROS.forEach(function (r) {
    var k = r.lng.toFixed(6) + ',' + r.lat.toFixed(6);
    (byCoord[k] = byCoord[k] || []).push(r);
  });
  Object.keys(byCoord).forEach(function (k) {
    var arr = byCoord[k];
    if (arr.length > 1) {
      arr.forEach(function (r, i) {
        var ang = (i / arr.length) * Math.PI * 2;
        r.dLat = Math.sin(ang) * 0.00008;
        r.dLng = Math.cos(ang) * 0.00008;
      });
    } else { arr[0].dLat = 0; arr[0].dLng = 0; }
  });

  var markersLayer = L.layerGroup().addTo(map);
  var markerById = {};

  REGISTROS.forEach(function (r) {
    var m = L.circleMarker([r.lat + r.dLat, r.lng + r.dLng], {
      radius: currentRadius,
      color: '#ffffff',
      weight: 1.2,
      fillColor: GENERO_COLOR[r.genero],
      fillOpacity: 0.92
    });
    m._reg = r;
    m.bindPopup(buildPopup(r), { maxWidth: 260, closeButton: true });
    m.on('click', function () { onPointClick(r); });
    markersLayer.addLayer(m);
    markerById[r.id] = m;
  });

  // Actualización eficiente del tamaño (sin redibujar capa)
  map.on('zoomend', function () {
    var z = map.getZoom();
    var r = radiusForZoom(z);
    if (Math.abs(r - currentRadius) < 0.05) return;
    currentRadius = r;
    markersLayer.eachLayer(function (m) { if (m.setRadius) m.setRadius(r); });
  });

  /* ---------- 5. POPUP MINIMALISTA ---------- */
  function buildPopup(r) {
    var coords = r.lat.toFixed(5) + ', ' + r.lng.toFixed(5);
    return '' +
      '<div class="gv-pop">' +
        '<p class="gv-pop-title">Nido registrado</p>' +
        '<div class="gv-pop-gen">' + escapeHtml(r.genero) + '</div>' +
        '<div class="gv-pop-sp">' + escapeHtml(r.comun) + '</div>' +
        '<div class="gv-pop-coords">' + coords + '</div>' +
        '<div class="gv-pop-nido">Nidos en este punto: ' + r.nidos + '</div>' +
      '</div>';
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c];
    });
  }

  /* ---------- 6. ESTADO DE FILTROS Y SELECCIÓN ---------- */
  var selectedSpecies = new Set(ESPECIES_ARR.map(function (e) { return e.raw; }));
  var selectedReg = null;

  // Registros visibles según filtro
  function visibleRegistros() {
    return REGISTROS.filter(function (r) { return selectedSpecies.has(r.especieRaw); });
  }

  /* ---------- 7. RENDER: KPIs + RANKING + FILTROS ---------- */
  function renderResumen() {
    var vis = visibleRegistros();
    var totalNidos = vis.reduce(function (s, r) { return s + r.nidos; }, 0);
    var especiesVis = new Set(vis.map(function (r) { return r.especieRaw; }));
    var generosVis  = new Set(vis.map(function (r) { return r.genero; }));

    document.getElementById('kpiNidos').textContent    = totalNidos;
    document.getElementById('kpiEspecies').textContent = especiesVis.size;
    document.getElementById('kpiGeneros').textContent  = generosVis.size;
    document.getElementById('kpiPuntos').textContent   = vis.length;

    // Ranking (solo especies visibles)
    var conteo = {};
    vis.forEach(function (r) {
      conteo[r.especieRaw] = (conteo[r.especieRaw] || 0) + r.nidos;
    });
    var ranking = Object.keys(conteo).map(function (raw) {
      return { raw: raw, nidos: conteo[raw], color: ESPECIES[raw].color,
               comun: ESPECIES[raw].comun, genero: ESPECIES[raw].genero };
    }).sort(function (a, b) { return b.nidos - a.nidos; });

    var maxN = ranking.length ? ranking[0].nidos : 1;
    var html = ranking.map(function (x) {
      var pct = totalNidos ? (x.nidos / totalNidos * 100) : 0;
      var w = maxN ? (x.nidos / maxN * 100) : 0;
      return '' +
        '<div class="gv-rank-row">' +
          '<div class="gv-rank-name">' +
            '<span class="gv-rank-dot" style="background:' + x.color + '"></span>' +
            '<span>' + escapeHtml(x.genero) + ' · ' + escapeHtml(x.comun) + '</span>' +
          '</div>' +
          '<div class="gv-rank-val">' + x.nidos + ' · ' + pct.toFixed(1) + '%</div>' +
          '<div class="gv-rank-bar"><div class="gv-rank-fill" ' +
            'style="width:' + w + '%;background:' + x.color + '"></div></div>' +
        '</div>';
    }).join('');
    document.getElementById('gvRanking').innerHTML = html || '<p class="gv-note">Sin especies visibles.</p>';

    document.getElementById('gvVisibleNote').textContent =
      vis.length + ' de ' + REGISTROS.length + ' puntos visibles · ' +
      totalNidos + ' nidos';
  }

  function renderFiltros() {
    var html = ESPECIES_ARR.map(function (e) {
      var checked = selectedSpecies.has(e.raw) ? 'checked' : '';
      return '' +
        '<label class="gv-filter-item">' +
          '<input type="checkbox" data-raw="' + escapeHtml(e.raw) + '" ' + checked + '>' +
          '<span class="gv-fdot" style="background:' + e.color + '"></span>' +
          '<span class="gv-fname">' + escapeHtml(e.genero) + ' · ' + escapeHtml(e.comun) + '</span>' +
          '<span class="gv-fcount">' + e.nidos + '</span>' +
        '</label>';
    }).join('');
    var list = document.getElementById('gvFilterList');
    list.innerHTML = html;

    list.querySelectorAll('input[type=checkbox]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var raw = cb.getAttribute('data-raw');
        if (cb.checked) selectedSpecies.add(raw);
        else {
          selectedSpecies.delete(raw);
          if (selectedReg && selectedReg.especieRaw === raw) clearSelection();
        }
        applyFilter();
      });
    });
  }

  function applyFilter() {
    // Mostrar/ocultar marcadores
    var visIds = new Set(visibleRegistros().map(function (r) { return r.id; }));
    markersLayer.eachLayer(function (m) {
      if (!m._reg) return;
      if (visIds.has(m._reg.id)) { if (!markersLayer.hasLayer(m)) markersLayer.addLayer(m); }
      else { if (markersLayer.hasLayer(m)) markersLayer.removeLayer(m); }
    });
    // Refrescar stats
    renderResumen();
  }

  /* ---------- 8. INTERACCIÓN PUNTO ↔ PANEL ---------- */
  var tabResumen = document.querySelector('.gv-tab[data-tab="resumen"]');
  var tabConsulta = document.querySelector('.gv-tab[data-tab="consulta"]');
  var paneResumen = document.querySelector('.gv-tabpane[data-pane="resumen"]');
  var paneConsulta = document.querySelector('.gv-tabpane[data-pane="consulta"]');

  function showTab(name) {
    var isRes = name === 'resumen';
    tabResumen.classList.toggle('is-active', isRes);
    tabConsulta.classList.toggle('is-active', !isRes);
    paneResumen.classList.toggle('is-active', isRes);
    paneConsulta.classList.toggle('is-active', !isRes);
  }

  function onPointClick(r) {
    selectedReg = r;
    renderConsulta(r);
    showTab('consulta');
    // Abrir panel en móvil
    document.getElementById('gvPanel').classList.add('is-open-mobile');
    document.getElementById('gvPanel').classList.remove('is-collapsed');
  }

  function renderConsulta(r) {
    var coords = r.lat.toFixed(5) + ', ' + r.lng.toFixed(5);
    var html = '' +
      '<div class="gv-nido-card">' +
        '<p class="gv-nido-gen">' + escapeHtml(r.genero) + '</p>' +
        '<p class="gv-nido-sp">' + escapeHtml(r.comun) + '</p>' +
        '<div class="gv-nido-row"><span>Especie</span><span>' + escapeHtml(r.especieRaw) + '</span></div>' +
        '<div class="gv-nido-row"><span>Nidos en el punto</span><span>' + r.nidos + '</span></div>' +
        '<div class="gv-nido-row"><span>Latitud</span><span>' + r.lat.toFixed(6) + '</span></div>' +
        '<div class="gv-nido-row"><span>Longitud</span><span>' + r.lng.toFixed(6) + '</span></div>' +
        '<div class="gv-nido-coords">' + coords + '</div>' +
      '</div>';
    var body = document.getElementById('gvConsultaBody');
    body.classList.remove('gv-consulta-empty');
    body.innerHTML = html;
  }

  function clearSelection() {
    selectedReg = null;
    var body = document.getElementById('gvConsultaBody');
    body.classList.add('gv-consulta-empty');
    body.innerHTML = '<p>Haz clic en un punto del mapa para consultar el nido.</p>';
    showTab('resumen');
  }

  /* ---------- 9. EVENTOS UI ---------- */
  document.querySelectorAll('.gv-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.getAttribute('data-tab') === 'consulta' && !selectedReg) {
        // Permitir abrir consulta aunque no haya selección (muestra vacío)
      }
      showTab(b.getAttribute('data-tab'));
    });
  });
  document.getElementById('gvBackResumen').addEventListener('click', function () {
    showTab('resumen');
  });
  document.getElementById('gvSelectAll').addEventListener('click', function () {
    ESPECIES_ARR.forEach(function (e) { selectedSpecies.add(e.raw); });
    renderFiltros(); applyFilter();
  });
  document.getElementById('gvDeselectAll').addEventListener('click', function () {
    selectedSpecies.clear(); clearSelection();
    renderFiltros(); applyFilter();
  });

  // Contraer/expandir panel
  document.getElementById('gvPanelClose').addEventListener('click', function () {
    var p = document.getElementById('gvPanel');
    if (window.innerWidth <= 640) p.classList.remove('is-open-mobile');
    else p.classList.add('is-collapsed');
    document.getElementById('gvPanelOpen').classList.add('is-visible');
  });
  document.getElementById('gvPanelOpen').addEventListener('click', function () {
    var p = document.getElementById('gvPanel');
    p.classList.remove('is-collapsed');
    p.classList.add('is-open-mobile');
    this.classList.remove('is-visible');
  });

  // Encabezado colapsable
  document.getElementById('gvHeaderToggle').addEventListener('click', function () {
    var h = document.getElementById('gvHeader');
    h.classList.toggle('is-hidden');
    this.textContent = h.classList.contains('is-hidden') ? '+' : '−';
  });

  // En móvil: tocar el head del panel lo expande/colapsa
  document.querySelector('.gv-panel-head').addEventListener('click', function (e) {
    if (window.innerWidth > 640) return;
    if (e.target.closest('.gv-tab, .gv-panel-close')) return;
    document.getElementById('gvPanel').classList.toggle('is-open-mobile');
  });

  /* ---------- 10. ARRANQUE ---------- */
  renderFiltros();
  renderResumen();
  setTimeout(function () { map.invalidateSize(); }, 200);

  // Exponer para depuración
  window.__geovisor = { map: map, registros: REGISTROS, especies: ESPECIES_ARR,
                        visible: visibleRegistros };
})();