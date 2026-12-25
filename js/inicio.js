/* ============================================================
   Lógica de la portada: carrusel, filtros y grid de bandas
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const DATOS = window.OMC_DATOS;
    const esc = UI.escapeHtml;

    let catalogo = null;
    let filtro = { texto: '', genero: '', letra: 'Todos' };

    function cardHtml(b) {
        const tags = [];
        if (b.genero) tags.push(`<span class="tag">${esc(b.genero)}</span>`);
        if (b.pais) tags.push(`<span class="tag alt">${esc(b.pais)}</span>`);
        return `
        <a class="card" href="banda.html?b=${encodeURIComponent(b.slug)}">
            <div class="card-cover">
                <img src="${esc(b.coverPrincipal)}" alt="Portada de ${esc(b.nombre)}" loading="lazy">
            </div>
            <div class="card-body">
                <h3 class="card-name">${esc(b.nombre)}</h3>
                <div class="card-meta">${tags.join('')}</div>
                <div class="card-count">${b.totalAlbumes} álbum${b.totalAlbumes === 1 ? '' : 'es'}</div>
            </div>
        </a>`;
    }

    function slideHtml(b) {
        return `
        <a class="carrusel-item" href="banda.html?b=${encodeURIComponent(b.slug)}">
            <span class="slide-tag">${esc(b.genero || 'Metal')}</span>
            <img class="slide-cover" src="${esc(b.coverPrincipal)}" alt="Portada de ${esc(b.nombre)}" loading="lazy">
            <div class="slide-body">
                <h3>${esc(b.nombre)}</h3>
                <p>${esc(b.pais || '')}${b.anioFormacion ? ' · ' + esc(b.anioFormacion) : ''}</p>
            </div>
        </a>`;
    }

    function renderCarrusel(bandas) {
        const track = document.getElementById('carruselTrack');
        if (!track) return;
        const lista = DATOS.destacadas({ bandas }, 8);
        track.innerHTML = lista.map(slideHtml).join('');
    }

    function initCarrusel() {
        const track = document.getElementById('carruselTrack');
        const prev = document.getElementById('carrPrev');
        const next = document.getElementById('carrNext');
        if (!track || !prev || !next) return;
        const paso = () => Math.max(260, Math.min(track.clientWidth * 0.8, 720));
        prev.addEventListener('click', () => track.scrollBy({ left: -paso(), behavior: 'smooth' }));
        next.addEventListener('click', () => track.scrollBy({ left: paso(), behavior: 'smooth' }));

        // Auto-avance suave (se pausa al interactuar)
        let pausado = false;
        ['pointerenter', 'touchstart', 'focusin'].forEach(ev =>
            track.addEventListener(ev, () => { pausado = true; }, { passive: true }));
        ['pointerleave', 'touchend', 'focusout'].forEach(ev =>
            track.addEventListener(ev, () => { pausado = false; }, { passive: true }));
        setInterval(() => {
            if (pausado) return;
            if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 8) {
                track.scrollTo({ left: 0, behavior: 'smooth' });
            } else {
                track.scrollBy({ left: paso(), behavior: 'smooth' });
            }
        }, 6000);
    }

    function renderFiltros() {
        const cont = document.getElementById('filtros');
        if (!cont) return;
        const generos = DATOS.generosUnicos(catalogo.bandas);
        const letras = ['Todos', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), '#'];

        cont.innerHTML = `
            <input type="text" id="fBuscar" placeholder="Buscar por nombre..." aria-label="Buscar por nombre" value="${esc(filtro.texto)}">
            <select id="fGenero" aria-label="Filtrar por género">
                <option value="">Todos los géneros</option>
                ${generos.map(g => `<option value="${esc(g)}"${g === filtro.genero ? ' selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
            <div class="filters" id="fLetras" style="margin:0;gap:6px;"></div>`;

        const letrasCont = document.getElementById('fLetras');
        letrasCont.innerHTML = letras.map(l =>
            `<button type="button" class="chip${l === filtro.letra ? ' active' : ''}" data-letra="${esc(l)}">${esc(l)}</button>`
        ).join('');

        document.getElementById('fBuscar').addEventListener('input', (e) => {
            filtro.texto = e.target.value;
            aplicar();
        });
        document.getElementById('fGenero').addEventListener('change', (e) => {
            filtro.genero = e.target.value;
            aplicar();
        });
        letrasCont.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-letra]');
            if (!btn) return;
            filtro.letra = btn.dataset.letra;
            letrasCont.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === btn));
            aplicar();
        });
    }

    function aplicar() {
        const grid = document.getElementById('grid');
        const vacio = document.getElementById('vacio');
        const contador = document.getElementById('contador');
        const lista = DATOS.filtrarBandas(catalogo.bandas, filtro);
        grid.innerHTML = lista.map(cardHtml).join('');
        vacio.classList.toggle('hidden', lista.length > 0);
        contador.textContent = `${lista.length} banda${lista.length === 1 ? '' : 's'}`;
    }

    async function init() {
        // Espera a la guarda de sesión: sin sesión no se pide el catálogo.
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            const autorizado = await window.OMC_LAYOUT.listo;
            if (!autorizado) return;
        }

        // Prefill de búsqueda desde ?buscar=
        const q = UI.getQueryParam('buscar');
        if (q) filtro.texto = q;

        try {
            catalogo = await DATOS.cargarCatalogo();
        } catch (err) {
            document.getElementById('grid').innerHTML =
                `<div class="empty"><h3>No se pudo cargar el catálogo</h3><p>${esc(err.message)}</p></div>`;
            return;
        }

        renderCarrusel(catalogo.bandas);
        initCarrusel();
        renderFiltros();
        aplicar();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
