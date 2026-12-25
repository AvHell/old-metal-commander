/* ============================================================
   Lógica de la portada: carrusel, filtros, índice alfabético y
   grid de bandas.

   El catálogo tiene ~936 bandas y ~8000 álbumes: pintar todas las
   tarjetas de golpe deja el DOM (y el hilo principal) temblando.
   Aquí se pintan por tandas (`LOTE`) a medida que el usuario se
   acerca al final de la lista, y el buscador resuelve coincidencias
   en los dos sentidos: por nombre de banda y por título de álbum.
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const DATOS = window.OMC_DATOS;
    const esc = UI.escapeHtml;

    const LOTE = 60;                       // tarjetas por tanda
    const MAX_HITS = 3;                    // discos que se listan en la tarjeta
    const LETRAS = ['Todos'].concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), ['#']);

    let catalogo = null;
    let filtro = { texto: '', genero: '', letra: 'Todos' };
    let resultados = [];
    let totalAlbumes = 0;
    let pintados = 0;
    let observador = null;
    let tPage = null;
    let tTop = null;

    // ------------------------------------------------------------
    // Tarjetas
    // ------------------------------------------------------------
    function cardHtml(banda, res) {
        const tags = [];
        if (banda.genero) tags.push(`<span class="tag">${esc(banda.genero)}</span>`);
        if (banda.pais) tags.push(`<span class="tag alt">${esc(banda.pais)}</span>`);
        const url = `banda.html?b=${encodeURIComponent(banda.slug)}`;

        // Coincidencias por álbum: cada chip enlaza al disco concreto
        // dentro de la ficha (banda.js pinta id="album-N").
        const hits = (res && res.albumes) ? res.albumes : [];
        const visibles = hits.slice(0, MAX_HITS);
        const resto = hits.length - visibles.length;
        const hitsHtml = visibles.length ? `
            <div class="card-hits">
                ${visibles.map(a => `<a class="card-hit" href="${url}#album-${a.idx}" title="Ir a «${esc(a.titulo)}»">${esc(a.titulo)}${a.anio ? ` <span>${esc(a.anio)}</span>` : ''}</a>`).join('')}
                ${resto > 0 ? `<span class="card-hit mas">+${resto} disco${resto === 1 ? '' : 's'}</span>` : ''}
            </div>` : '';

        return `
        <article class="card">
            <div class="card-cover">
                <img src="${esc(banda.coverPrincipal)}" alt="Portada de ${esc(banda.nombre)}" loading="lazy">
            </div>
            <div class="card-body">
                <h3 class="card-name"><a href="${url}">${esc(banda.nombre)}</a></h3>
                <div class="card-meta">${tags.join('')}</div>
                ${hitsHtml}
                <div class="card-count">${banda.totalAlbumes} álbum${banda.totalAlbumes === 1 ? '' : 'es'}</div>
            </div>
        </article>`;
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

    // ------------------------------------------------------------
    // Filtros (buscador + género) e índice alfabético
    // ------------------------------------------------------------
    function renderFiltros() {
        const cont = document.getElementById('filtros');
        if (!cont) return;
        const generos = DATOS.generosUnicos(catalogo.bandas);

        cont.innerHTML = `
            <div class="filters-search">
                <input type="text" id="fBuscar" placeholder="Buscar banda o álbum…"
                    aria-label="Buscar por banda o álbum" autocomplete="off" spellcheck="false"
                    value="${esc(filtro.texto)}">
                <button type="button" id="fLimpiar" class="filters-clear${filtro.texto ? '' : ' hidden'}"
                    aria-label="Limpiar búsqueda" title="Limpiar búsqueda">&times;</button>
            </div>
            <select id="fGenero" aria-label="Filtrar por género">
                <option value="">Todos los géneros</option>
                ${generos.map(g => `<option value="${esc(g)}"${g === filtro.genero ? ' selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
            <span class="filters-hint muted">Escribe el nombre de una banda <b>o el de un disco</b>: ambos devuelven resultados.</span>`;

        const input = document.getElementById('fBuscar');
        const limpiar = document.getElementById('fLimpiar');
        const sel = document.getElementById('fGenero');

        input.addEventListener('input', () => {
            limpiar.classList.toggle('hidden', !input.value);
            clearTimeout(tPage);
            tPage = setTimeout(() => setTexto(input.value, 'page'), 150);
        });
        limpiar.addEventListener('click', () => {
            input.value = '';
            input.focus();
            setTexto('', 'page');
        });
        sel.addEventListener('change', () => {
            filtro.genero = sel.value;
            refrescarFiltros();
        });
    }

    function renderAlfabeto(cuenta) {
        const cont = document.getElementById('alfabeto');
        if (!cont) return;
        cont.innerHTML = '<div class="alfabeto-track">' + LETRAS.map(l => {
            const n = l === 'Todos' ? null : (cuenta[l] || 0);
            const vacia = n === 0;
            const activa = l === filtro.letra;
            const titulo = l === 'Todos'
                ? 'Ver todas las bandas'
                : (vacia ? 'Sin bandas en «' + l + '»'
                         : l + ' · ' + n + ' banda' + (n === 1 ? '' : 's'));
            return `<button type="button" class="letra${activa ? ' active' : ''}${vacia ? ' vacia' : ''}"`
                + ` data-letra="${esc(l)}"${vacia ? ' disabled' : ''} aria-pressed="${activa}"`
                + ` title="${esc(titulo)}">${esc(l)}</button>`;
        }).join('') + '</div>';
    }

    function enlazarAlfabeto() {
        const cont = document.getElementById('alfabeto');
        if (!cont) return;
        cont.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-letra]');
            if (!btn || btn.disabled) return;
            filtro.letra = btn.getAttribute('data-letra');
            refrescarFiltros();
            const sec = document.getElementById('secCatalogo');
            if (sec && sec.getBoundingClientRect().top < 60) {
                sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    // El buscador del header alimenta el mismo filtro que el del catálogo:
    // así los dos inputs devuelven resultados sin recargar la página.
    function enlazarTopbar() {
        const form = document.querySelector('.topbar-search');
        const input = form ? form.querySelector('input') : null;
        if (!input) return;
        input.placeholder = 'Buscar banda o álbum…';
        input.value = filtro.texto;
        form.addEventListener('submit', (ev) => ev.preventDefault());
        input.addEventListener('input', () => {
            clearTimeout(tTop);
            tTop = setTimeout(() => setTexto(input.value, 'top'), 150);
        });
    }

    // ------------------------------------------------------------
    // Estado: aplicar filtros y pintar por tandas
    // ------------------------------------------------------------
    function refrescarFiltros() {
        const cuenta = DATOS.conteoPorLetra(catalogo.bandas, {
            texto: filtro.texto, genero: filtro.genero
        });
        // Si la letra activa se queda sin bandas con el texto nuevo, se suelta.
        if (filtro.letra !== 'Todos' && !cuenta[filtro.letra]) filtro.letra = 'Todos';
        renderAlfabeto(cuenta);
        aplicar();
    }

    function setTexto(valor, origen) {
        filtro.texto = valor;
        const page = document.getElementById('fBuscar');
        const top = document.querySelector('.topbar-search input');
        if (origen !== 'page' && page && page.value !== valor) page.value = valor;
        if (origen !== 'top' && top && top.value !== valor) top.value = valor;
        const limpiar = document.getElementById('fLimpiar');
        if (limpiar) limpiar.classList.toggle('hidden', !valor);
        refrescarFiltros();
    }

    function aplicar() {
        const grid = document.getElementById('grid');
        const vacio = document.getElementById('vacio');
        const contador = document.getElementById('contador');
        const res = DATOS.buscar(catalogo.bandas, filtro);

        resultados = res.resultados;
        totalAlbumes = res.totalAlbumes;
        pintados = 0;
        grid.innerHTML = '';

        if (contador) {
            const nb = resultados.length;
            contador.textContent = `${nb} banda${nb === 1 ? '' : 's'}`
                + (filtro.texto
                    ? ` · ${totalAlbumes} álbum${totalAlbumes === 1 ? '' : 'es'}`
                    : '');
        }
        vacio.classList.toggle('hidden', resultados.length > 0);

        if (resultados.length) pintarLote();
        else { actualizarPie(); if (observador) { observador.disconnect(); observador = null; } }
    }

    function pintarLote() {
        const grid = document.getElementById('grid');
        const fin = Math.min(pintados + LOTE, resultados.length);
        let html = '';
        for (let i = pintados; i < fin; i++) html += cardHtml(resultados[i].banda, resultados[i]);
        if (html) grid.insertAdjacentHTML('beforeend', html);
        pintados = fin;
        actualizarPie();
    }

    function actualizarPie() {
        const wrap = document.getElementById('cargarMasWrap');
        const btn = document.getElementById('cargarMas');
        const info = document.getElementById('cargarMasInfo');
        const restan = resultados.length - pintados;
        if (wrap) wrap.classList.toggle('hidden', restan <= 0);
        if (btn) btn.textContent = restan > 0 ? `Cargar más bandas (${restan})` : '';
        if (info) {
            info.textContent = resultados.length
                ? `Mostrando ${pintados} de ${resultados.length}`
                : '';
        }
        if (restan <= 0 && observador) { observador.disconnect(); observador = null; }
    }

    function enlazarCargarMas() {
        const wrap = document.getElementById('cargarMasWrap');
        const btn = document.getElementById('cargarMas');
        if (btn) btn.addEventListener('click', () => pintarLote());
        if (!wrap || !('IntersectionObserver' in window)) return;
        observador = new IntersectionObserver((entradas) => {
            if (entradas.some(e => e.isIntersecting)) pintarLote();
        }, { rootMargin: '500px 0px' });
        observador.observe(wrap);
    }

    // ------------------------------------------------------------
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
        enlazarAlfabeto();
        enlazarTopbar();
        enlazarCargarMas();
        refrescarFiltros();

        if (q) {
            const sec = document.getElementById('secCatalogo');
            if (sec) sec.scrollIntoView();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
