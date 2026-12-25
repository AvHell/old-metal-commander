/* ============================================================
   Capa de datos del sitio estático
   - Carga data/bandas.json (generado por tools/build-data.js)
   - Resuelve URLs de la bóveda (/boveda/... -> dominio real)
   - agruparAlbumes(): port fiel de la lógica de construirHtmlBlogger
     (agrupación Multi-CD y etiquetas de botón)
   ============================================================ */
(function () {
    'use strict';

    const CONFIG = window.OMC_CONFIG || {};
    const BOVEDA_BASE = (CONFIG.bovedaBase || 'https://avhell.bsite.net').replace(/\/$/, '');
    const PLACEHOLDER_COVER = 'img/portada-placeholder.svg';
    const DESCARGAR = '\u2720 Descargar \u2720'; // ✠ Descargar ✠

    // ---- Decodificador de entidades HTML ----
    function decodeHtml(html) {
        if (html === null || html === undefined) return '';
        const txt = document.createElement('textarea');
        txt.innerHTML = String(html);
        return txt.value;
    }

    // ---- Resuelve URLs locales de la bóveda ----
    function resolveBoveda(url) {
        let u = String(url || '').trim();
        if (!u) return '';
        if (u.startsWith('~/')) u = u.substring(1);
        if (u.toLowerCase().startsWith('/boveda/')) u = BOVEDA_BASE + u;
        return u;
    }

    function coverOf(url) {
        const resolved = resolveBoveda(url);
        return resolved || PLACEHOLDER_COVER;
    }

    // ---- Slug URL-safe ----
    function slugify(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    /* ------------------------------------------------------------
       Port de construirHtmlBlogger(): agrupa filas planas de álbumes
       en bloques con enlaces Multi-CD. Acepta filas con claves
       Titulo|titulo, Anio|anio, LinkAcortado|linkAcortado,
       LinkOriginal|linkOriginal, CoverUrl|coverUrl, EsFront|esFront.
       ------------------------------------------------------------ */
    function agruparAlbumes(rows) {
        const albumesAgrupados = [];
        for (const row of (rows || [])) {
            const tituloRaw = decodeHtml(row.Titulo != null ? row.Titulo : (row.titulo || ''))
                .replace(/&nbsp;/g, ' ').trim();
            const anio = String(row.Anio != null ? row.Anio : (row.anio || '')).trim();
            const linkCorto = row.LinkAcortado != null ? row.LinkAcortado : row.linkAcortado;
            const linkOrig = row.LinkOriginal != null ? row.LinkOriginal : row.linkOriginal;
            const link = linkCorto ? String(linkCorto).trim() : String(linkOrig || '').trim();
            const cover = coverOf(row.CoverUrl != null ? row.CoverUrl : row.coverUrl);
            const esFrontRaw = row.EsFront != null ? row.EsFront : row.esFront;
            const esFront = String(esFrontRaw).toLowerCase() === 'true' || esFrontRaw === true;

            let tituloBase = tituloRaw;
            let textoBoton = DESCARGAR;

            const regexMultiCD = /^(.*?)\s*(?:-)?\s*(CD|DVD|DISC)\s*(\d+)\s*$/i;
            const matchMultiCD = tituloRaw.match(regexMultiCD);
            if (matchMultiCD) {
                tituloBase = matchMultiCD[1].trim();
                textoBoton = matchMultiCD[2].toUpperCase() + ' ' + matchMultiCD[3];
            }

            let grupo = albumesAgrupados.find(a =>
                a.TituloBase.toLowerCase() === tituloBase.toLowerCase() && a.Anio === anio
            );

            if (grupo) {
                if (grupo.Enlaces.length === 1 && grupo.Enlaces[0].texto === DESCARGAR) {
                    const linkOriginal = grupo.Enlaces[0].link;
                    let prefijo = 'CD';
                    if (textoBoton.includes('DVD')) prefijo = 'DVD';
                    else if (textoBoton.includes('DISC')) prefijo = 'DISC';

                    grupo.Enlaces[0] = { texto: prefijo + ' 1', link: linkOriginal };
                    if (textoBoton === DESCARGAR) {
                        textoBoton = prefijo + ' ' + (grupo.Enlaces.length + 1);
                    }
                }
                grupo.Enlaces.push({ texto: textoBoton, link });
            } else {
                albumesAgrupados.push({
                    TituloBase: tituloBase,
                    Anio: anio,
                    CoverUrl: cover,
                    EsFront: esFront,
                    Enlaces: [{ texto: textoBoton, link }]
                });
            }
        }
        // Ordenar enlaces de cada álbum igual que el template
        for (const a of albumesAgrupados) {
            a.Enlaces.sort((x, y) => x.texto.localeCompare(y.texto));
        }
        return albumesAgrupados;
    }

    // ---- Normaliza una banda cruda a la forma que consume la UI ----
    function normalizarBanda(raw) {
        const albumesRaw = raw.albumes || raw.Albumes || [];
        const albumes = agruparAlbumes(albumesRaw);
        const coverPrincipal = albumes.length ? albumes[0].CoverUrl : PLACEHOLDER_COVER;
        return {
            idBanda: raw.idBanda != null ? raw.idBanda : raw.IdBanda,
            slug: raw.slug || slugify(raw.nombre || raw.Nombre || ''),
            nombre: decodeHtml(raw.nombre || raw.Nombre || '').trim(),
            pais: decodeHtml(raw.pais || raw.Pais || '').trim(),
            localizacion: decodeHtml(raw.localizacion || raw.Localizacion || '').trim(),
            anioFormacion: String(raw.anioFormacion || raw.AnioFormacion || '').trim(),
            genero: decodeHtml(raw.genero || raw.Genero || '').trim(),
            supportUrl: (raw.supportUrl || raw.SupportUrl || '').trim(),
            logoUrl: resolveBoveda(raw.logoUrl || raw.LogoUrl || ''),
            descripcion: decodeHtml(raw.descripcion || raw.Descripcion || ''),
            bloggerPostId: raw.bloggerPostId || raw.BloggerPostId || '',
            textoSeo: raw.textoSeo || raw.TextoSEO || '',
            albumes,
            coverPrincipal,
            totalAlbumes: albumes.length
        };
    }

    // ---- Fuente del catálogo ----
    // 'auto' -> Supabase si el sitio está en modo supabase, si no el JSON.
    function fuenteCatalogo() {
        const cfg = window.OMC_CONFIG || {};
        const fuente = String(cfg.catalogoFuente || 'auto').toLowerCase();
        if (fuente === 'supabase' || fuente === 'json') return fuente;
        return String(cfg.modo || 'demo').toLowerCase() === 'supabase' ? 'supabase' : 'json';
    }

    // JSON estático: público, válido solo para el modo demo.
    async function cargarCatalogoJson() {
        const r = await fetch(CONFIG.catalogoUrl || 'data/bandas.json', { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await r.json();
        return {
            generado: data.generado || '',
            bandas: (data.bandas || data.Bandas || []).map(normalizarBanda)
        };
    }

    // Supabase: tablas `bandas` + `albumes` (RLS solo autenticados).
    async function cargarCatalogoSupabase() {
        const be = window.OMC_BACKEND;
        if (!be || !be.catalogo) {
            throw new Error('El backend de Supabase no está configurado (revisa js/config.js).');
        }
        const filas = await be.catalogo.listarBandas();
        return {
            generado: new Date().toISOString(),
            bandas: (filas || []).map(normalizarBanda)
        };
    }

    // ---- Carga el catálogo (con cache) ----
    let _cache = null;
    let _promesa = null;

    async function construirCatalogo() {
        const fuente = fuenteCatalogo();
        const res = fuente === 'supabase'
            ? await cargarCatalogoSupabase()
            : await cargarCatalogoJson();
        _cache = res;
        return res;
    }

    async function cargarCatalogo(forzar) {
        if (_cache && !forzar) return _cache;
        if (_promesa && !forzar) return _promesa;
        _promesa = construirCatalogo();
        try {
            return await _promesa;
        } finally {
            _promesa = null;
        }
    }

    function bandaPorSlug(catalogo, slug) {
        const s = slugify(slug);
        return catalogo.bandas.find(b => b.slug === s) ||
            catalogo.bandas.find(b => b.slug === slugify(slug)) || null;
    }

    // ---- Destacadas: ordena por nº de álbumes y año más reciente ----
    function destacadas(catalogo, n) {
        const maxAnio = b => {
            let m = 0;
            for (const a of b.albumes) {
                const y = parseInt(a.Anio, 10);
                if (!isNaN(y) && y > m) m = y;
            }
            return m;
        };
        return [...catalogo.bandas]
            .sort((a, b) => (b.totalAlbumes - a.totalAlbumes) || (maxAnio(b) - maxAnio(a)))
            .slice(0, n || 6);
    }

    // ---- Filtro de bandas ----
    function filtrarBandas(bandas, filtro) {
        const norm = window.OMC_UI.normalizeText;
        const texto = norm(filtro.texto || '');
        const genero = (filtro.genero || '').toLowerCase();
        const letra = (filtro.letra || 'todos').toUpperCase();

        return bandas.filter(b => {
            if (texto && !norm(b.nombre).includes(texto)) return false;
            if (genero && (b.genero || '').toLowerCase() !== genero) return false;
            if (letra !== 'TODOS') {
                const first = (b.nombre || '').trim().charAt(0).toUpperCase();
                const esLetra = /[A-Z]/.test(first);
                if (letra === '#') { if (esLetra) return false; }
                else if (first !== letra) return false;
            }
            return true;
        });
    }

    function generosUnicos(bandas) {
        const set = new Set();
        bandas.forEach(b => { if (b.genero) set.add(b.genero); });
        return [...set].sort((a, b) => a.localeCompare(b));
    }

    window.OMC_DATOS = {
        BOVEDA_BASE,
        PLACEHOLDER_COVER,
        DESCARGAR,
        decodeHtml,
        resolveBoveda,
        coverOf,
        slugify,
        fuenteCatalogo,
        agruparAlbumes,
        normalizarBanda,
        cargarCatalogo,
        bandaPorSlug,
        destacadas,
        filtrarBandas,
        generosUnicos
    };
})();
