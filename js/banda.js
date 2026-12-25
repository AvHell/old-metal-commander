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

    // ---- estado de la sección de comentarios ----
    // `errorTabla`: la migración `comentarios` aún no está aplicada en Supabase.
    const COM = { lista: [], filtro: '*', errorTabla: false, cargado: false };

    function fmtFecha(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: '2-digit' })
            + ' \u00b7 ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    }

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

    // `idx` es la posición del álbum en la discografía: el catálogo la usa
    // para enlazar directo a un disco (banda.html?b=slug#album-N).
    function albumHtml(album, puedeDescargar, idx) {
        const img = `<img src="${esc(album.CoverUrl)}" alt="Portada de ${esc(album.TituloBase)}" class="${album.EsFront ? 'front' : ''}" loading="lazy">`;
        const botones = album.Enlaces.map(e => {
            if (puedeDescargar) {
                return `<a class="btn-download" href="${esc(e.link)}" target="_blank" rel="nofollow noopener">${esc(e.texto)}</a>`;
            }
            return `<button type="button" class="btn-download locked" data-lock="1">&#128274; ${esc(e.texto)}</button>`;
        }).join('');
        return `
        <div class="album-block" id="album-${idx}">
            <div class="album-cover">${img}</div>
            <div class="album-title">${esc(album.TituloBase)}</div>
            <div class="album-year">${esc(album.Anio || '—')}</div>
            <div class="album-btns">${botones}</div>
        </div>`;
    }

    // Al llegar con #album-N (desde una coincidencia del catálogo) se
    // marca el disco y se lleva la vista hasta él.
    function resaltarAlbumDelHash() {
        const m = /^#album-(\d+)$/.exec(window.location.hash || '');
        if (!m) return;
        const el = document.getElementById('album-' + m[1]);
        if (!el) return;
        el.classList.add('is-target');
        // Un frame de espera: el navegador ya midió la rejilla de discos.
        requestAnimationFrame(() => {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
    }

    /* ---------- Comentarios de la discografía ----------
       Cada comentario cuelga de la banda y, opcionalmente, de un
       álbum concreto (`album` = título base; vacío = general). */
    function comentHtml(c, puedeModerar, u) {
        const esAutor = u && String(c.autorId) === String(u.id);
        const destino = c.album
            ? `<span class="coment-destino">${esc(c.album)}</span>`
            : `<span class="coment-destino general">General</span>`;
        const borrar = (puedeModerar || esAutor)
            ? `<button class="btn btn-ghost btn-borrar" type="button" data-del="${esc(c.id)}">Eliminar</button>`
            : '';
        return `
        <article class="coment">
            <header class="coment-head">
                <span class="coment-avatar" aria-hidden="true">${esc(UI.initials(c.autorNombre || 'Anónimo'))}</span>
                <b class="coment-autor">${esc(c.autorNombre || 'Anónimo')}</b>
                ${destino}
                <time class="coment-fecha">${esc(fmtFecha(c.creado))}</time>
                ${borrar}
            </header>
            <p class="coment-body">${esc(c.cuerpo)}</p>
        </article>`;
    }

    function pintarComentarios(banda) {
        const cont = document.getElementById('comentarios-root');
        if (!cont) return;

        const contador = document.getElementById('comentarios-count');
        if (contador) contador.textContent = String(COM.lista.length);

        if (COM.errorTabla) {
            cont.innerHTML = `<p class="coment-aviso">Los comentarios todavía no están disponibles: falta aplicar
                <code>supabase/migracion-comentarios.sql</code> en la base de datos.</p>`;
            cont.onclick = null;
            return;
        }

        const u = BACKEND.auth ? BACKEND.auth.usuarioActual() : null;
        const puedeModerar = BACKEND.esModerador ? BACKEND.esModerador() : false;

        // Chips de filtro: Todos / General / álbumes que ya tienen comentarios
        const albumesConComent = [];
        COM.lista.forEach(c => {
            if (c.album && albumesConComent.indexOf(c.album) < 0) albumesConComent.push(c.album);
        });
        const chip = (valor, etiqueta) => `<button type="button" class="chip${COM.filtro === valor ? ' active' : ''}"
            data-filtro="${esc(valor)}">${esc(etiqueta)}</button>`;
        const chips = chip('*', 'Todos') + chip('', 'General')
            + albumesConComent.map(a => chip(a, a)).join('');

        const visibles = COM.lista.filter(c => COM.filtro === '*' ? true : (c.album || '') === COM.filtro);
        const listaHtml = visibles.length
            ? visibles.map(c => comentHtml(c, puedeModerar, u)).join('')
            : `<p class="coment-vacio">Todavía no hay comentarios aquí. Deja el tuyo.</p>`;

        // El formulario se ofrece a cualquier usuario con sesión.
        const opciones = ['<option value="">General (toda la banda)</option>']
            .concat((banda.albumes || []).map(a => {
                const t = a.Anio ? `${a.TituloBase} (${a.Anio})` : a.TituloBase;
                return `<option value="${esc(a.TituloBase)}">${esc(t)}</option>`;
            }))
            .join('');
        const formHtml = u
            ? `<form class="coment-form" id="comentForm" novalidate>
                    <div class="coment-form-row">
                        <label for="comentDestino">Comentar sobre</label>
                        <select id="comentDestino" class="coment-select">${opciones}</select>
                    </div>
                    <textarea id="comentCuerpo" maxlength="4000" placeholder="Escribe tu comentario sobre la banda o sobre un disco..." required></textarea>
                    <div class="coment-form-foot">
                        <span class="coment-hint">M&aacute;ximo 4000 caracteres.</span>
                        <button class="btn btn-primary btn-sm" type="submit" id="comentEnviar">Publicar comentario</button>
                    </div>
               </form>`
            : '';

        cont.innerHTML = `
            <div class="coment-chips">${chips}</div>
            ${formHtml}
            <div class="coment-lista">${listaHtml}</div>`;

        // Delegación: filtros y borrado
        cont.onclick = async (ev) => {
            const chipEl = ev.target.closest('[data-filtro]');
            if (chipEl) {
                COM.filtro = chipEl.getAttribute('data-filtro');
                pintarComentarios(banda);
                return;
            }
            const del = ev.target.closest('[data-del]');
            if (!del) return;
            if (!window.confirm('¿Eliminar este comentario?')) return;
            const id = del.getAttribute('data-del');
            del.disabled = true;
            try {
                await BACKEND.comentarios.eliminar(id);
                COM.lista = COM.lista.filter(c => String(c.id) !== String(id));
                UI.toast('Comentario eliminado', 'ok');
                pintarComentarios(banda);
            } catch (err) {
                del.disabled = false;
                UI.toast(err.message || 'No se pudo eliminar', 'err');
            }
        };

        const form = cont.querySelector('#comentForm');
        if (form) {
            form.onsubmit = async (ev) => {
                ev.preventDefault();
                const sel = form.querySelector('#comentDestino');
                const area = form.querySelector('#comentCuerpo');
                const btn = form.querySelector('#comentEnviar');
                const cuerpo = area.value.trim();
                if (cuerpo.length < 2) { UI.toast('El comentario es demasiado corto', 'err'); return; }
                btn.disabled = true;
                try {
                    const nuevo = await BACKEND.comentarios.crear({
                        slug: banda.slug,
                        album: sel ? (sel.value || '') : '',
                        cuerpo
                    });
                    COM.lista.push(nuevo);
                    area.value = '';
                    UI.toast('Comentario publicado', 'ok');
                    pintarComentarios(banda);
                } catch (err) {
                    btn.disabled = false;
                    UI.toast(err.message || 'No se pudo publicar', 'err');
                }
            };
        }
    }

    async function cargarComentarios(banda) {
        const cont = document.getElementById('comentarios-root');
        if (!cont) return;
        if (!COM.cargado) {
            cont.innerHTML = '<p class="coment-vacio">Cargando comentarios…</p>';
            try {
                const lista = await BACKEND.comentarios.listar(banda.slug);
                COM.lista = Array.isArray(lista) ? lista : [];
                COM.errorTabla = false;
            } catch (e) {
                // Sin la migración aplicada la tabla no existe: aviso discreto.
                COM.lista = [];
                COM.errorTabla = true;
            }
            COM.cargado = true;
        }
        pintarComentarios(banda);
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
            ? banda.albumes.map((a, i) => albumHtml(a, puedeDescargar, i)).join('')
            : `<div class="empty"><h3>Sin álbumes</h3><p>Esta banda aún no tiene álbumes cargados.</p></div>`;

        const totalDiscos = banda.albumes.length;
        const discosTxt = `${totalDiscos} álbum${totalDiscos === 1 ? '' : 'es'}`;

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
                    <h2 class="section-title">Discografía <span class="disc-count">${esc(discosTxt)}</span></h2>
                    <a class="btn btn-ghost btn-sm" href="index.html">&larr; Volver al catálogo</a>
                </div>
                ${gateNote}
                <div class="grid grid-discos" id="albums">${albumsHtml}</div>
            </div>
        </section>

        <section class="comments" id="comentarios">
            <div class="wrap">
                <div class="section-head">
                    <h2 class="section-title">Comentarios</h2>
                    <span class="comments-count" id="comentarios-count">0</span>
                </div>
                <div class="comments-body" id="comentarios-root"></div>
            </div>
        </section>`;

        // La lista vive fuera del render principal: se recarga en cada render.
        COM.lista = [];
        COM.filtro = '*';
        COM.cargado = false;
        cargarComentarios(banda);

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

        resaltarAlbumDelHash();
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
