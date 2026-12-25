/* ============================================================
   Página de detalle de banda
   - Renderiza el diseño derivado de construirHtmlBlogger()
   - Los botones de descarga requieren sesión iniciada
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const DATOS = window.OMC_DATOS;
    const BACKEND = window.OMC_BACKEND;
    const esc = UI.escapeHtml;

    let bandaActual = null;
    let ultimoEstado = null;

    function infoItem(label, valueHtml) {
        if (!valueHtml) return '';
        return `<div class="info-item"><b>${esc(label)}:</b> <span>${valueHtml}</span></div>`;
    }

    function supportHtml(url) {
        if (url && /^https?:/i.test(url)) {
            return `<a href="${esc(url)}" target="_blank" rel="noopener" class="support-link">Oficial &#8599;</a>`;
        }
        return url ? esc(url) : '';
    }

    function albumHtml(album, puedeDescargar) {
        const img = `<img src="${esc(album.CoverUrl)}" alt="Portada de ${esc(album.TituloBase)}" class="${album.EsFront ? 'front' : ''}" loading="lazy">`;
        const botones = album.Enlaces.map(e => {
            if (puedeDescargar) {
                return `<a class="btn-download" href="${esc(e.link)}" target="_blank" rel="nofollow noopener">${esc(e.texto)}</a>`;
            }
            return `<button type="button" class="btn-download locked" data-lock="1">&#128274; ${esc(e.texto)}</button>`;
        }).join('');
        return `
        <div class="album-block">
            <div class="album-cover">${img}</div>
            <div class="album-title">${esc(album.TituloBase)}</div>
            <div class="album-year">${esc(album.Anio || '—')}</div>
            <div class="album-btns">${botones}</div>
        </div>`;
    }

    function render(banda) {
        const puedeDescargar = BACKEND.puedeDescargar();
        bandaActual = banda;
        ultimoEstado = puedeDescargar;
        document.title = `${banda.nombre} — Old Metal Commander`;

        const items = [
            banda.pais ? infoItem('ORIGEN', esc(banda.pais)) : '',
            banda.localizacion ? infoItem('LOCALIZACIÓN', esc(banda.localizacion)) : '',
            banda.anioFormacion ? infoItem('FORMADA', esc(banda.anioFormacion)) : '',
            banda.genero ? infoItem('GÉNERO', esc(banda.genero)) : '',
            banda.supportUrl ? infoItem('APOYA A LA BANDA', supportHtml(banda.supportUrl)) : ''
        ].join('');

        const descripcion = banda.descripcion
            ? `<div class="description-box">${esc(banda.descripcion)}</div>`
            : '';

        const gateNote = puedeDescargar ? '' : `
            <div class="wrap">
                <div class="gate-note">
                    <span>&#128274; Inicia sesión para desbloquear las descargas de esta banda.</span>
                    <a class="btn btn-primary btn-sm" href="login.html">Entrar / Registrarse</a>
                </div>
            </div>`;

        const albumsHtml = banda.albumes.length
            ? banda.albumes.map(a => albumHtml(a, puedeDescargar)).join('')
            : `<div class="empty"><h3>Sin álbumes</h3><p>Esta banda aún no tiene álbumes cargados.</p></div>`;

        const root = document.getElementById('banda-root');
        root.innerHTML = `
        <section class="band-hero">
            <div class="wrap">
                ${banda.logoUrl ? `<img class="band-logo" src="${esc(banda.logoUrl)}" alt="Logo de ${esc(banda.nombre)}" loading="lazy">` : ''}
                <h1 class="band-title">${esc(banda.nombre)}</h1>
                <div class="info-box">${items}</div>
                ${descripcion}
            </div>
        </section>

        <section class="discography">
            <div class="wrap">
                <div class="section-head">
                    <h2 class="section-title">Discografía</h2>
                    <a class="btn btn-ghost btn-sm" href="index.html">&larr; Volver al catálogo</a>
                </div>
                ${gateNote}
                <div class="grid" id="albums">${albumsHtml}</div>
            </div>
        </section>`;

        // Delegación: botón bloqueado -> aviso + login
        const albums = document.getElementById('albums');
        if (albums) {
            albums.addEventListener('click', (e) => {
                const lock = e.target.closest('[data-lock]');
                if (!lock) return;
                UI.toast('Inicia sesión para descargar', 'err');
                setTimeout(() => { window.location.href = 'login.html'; }, 700);
            });
        }

    }

    // Re-renderiza si la sesión cambia (p. ej. login en otra pestaña)
    function registrarCambioSesion() {
        if (!BACKEND.onCambio) return;
        BACKEND.onCambio(() => {
            if (!bandaActual) return;
            const puede = BACKEND.puedeDescargar();
            if (puede !== ultimoEstado) render(bandaActual);
        });
    }

    async function init() {
        // Espera a la guarda de sesión: sin sesión no se pide la banda.
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            const autorizado = await window.OMC_LAYOUT.listo;
            if (!autorizado) return;
        }

        const slug = UI.getQueryParam('b');
        const root = document.getElementById('banda-root');
        if (!slug) {
            root.innerHTML = `<div class="empty"><h3>Banda no especificada</h3><p><a href="index.html">Volver al catálogo</a></p></div>`;
            return;
        }
        try {
            const catalogo = await DATOS.cargarCatalogo();
            const banda = DATOS.bandaPorSlug(catalogo, slug);
            if (!banda) {
                root.innerHTML = `<div class="empty"><h3>Banda no encontrada</h3><p>El enlace puede estar roto. <a href="index.html">Volver al catálogo</a></p></div>`;
                return;
            }
            registrarCambioSesion();
            render(banda);
        } catch (err) {
            root.innerHTML = `<div class="empty"><h3>Error cargando la banda</h3><p>${esc(err.message)}</p></div>`;
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
