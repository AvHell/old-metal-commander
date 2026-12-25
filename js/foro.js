/* ============================================================
   Foro: listado de hilos, hilo con respuestas, crear y responder
   - Lectura abierta; crear hilo / responder requiere sesión.
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const BACKEND = window.OMC_BACKEND;
    const esc = UI.escapeHtml;
    const root = () => document.getElementById('foroRoot');

    function fmtFecha(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function usuario() { return BACKEND.auth.usuarioActual(); }

    // Autor de un hilo/respuesta: el modo demo usa autorId y Supabase autor_id.
    function autorIdDe(item) {
        return item ? (item.autorId != null ? item.autorId : item.autor_id) : null;
    }

    // Puede borrar un moderador/admin o el propio autor.
    function puedeBorrar(item) {
        const u = usuario();
        if (!u) return false;
        if (BACKEND.puedeModerar && BACKEND.puedeModerar()) return true;
        const autorId = autorIdDe(item);
        return !!autorId && String(autorId) === String(u.id);
    }

    async function borrarConConfirmacion(mensaje, accion) {
        if (!window.confirm(mensaje)) return false;
        try {
            await accion();
            UI.toast('Eliminado', 'ok');
            return true;
        } catch (err) {
            UI.toast(err.message || 'No se pudo eliminar.', 'err');
            return false;
        }
    }

    function goHilo(id) { window.location.href = 'foro.html?hilo=' + encodeURIComponent(id); }
    function goLista() { window.location.href = 'foro.html'; }

    // -------------------- LISTA DE HILOS --------------------
    async function renderLista() {
        const u = usuario();
        let hilos = [];
        try {
            hilos = await BACKEND.foro.listarHilos();
        } catch (err) {
            root().innerHTML = `<div class="empty"><h3>No se pudo cargar el foro</h3><p>${esc(err.message)}</p></div>`;
            return;
        }

        const cta = u
            ? `<button class="btn btn-primary btn-sm" id="btnNuevo" type="button">+ Nuevo hilo</button>`
            : `<a class="btn btn-primary btn-sm" href="login.html?next=foro.html">Inicia sesión para participar</a>`;

        const listaHtml = hilos.length
            ? hilos.map(h => {
                const n = h.respuestas != null ? h.respuestas : h.respuestas_count;
                const resp = (typeof n === 'number') ? n : '';
                const borrar = puedeBorrar(h)
                    ? `<button class="btn btn-danger btn-sm btn-borrar" type="button" data-borrar-hilo="${esc(h.id)}" title="Eliminar hilo">Eliminar</button>`
                    : '';
                return `
                <div class="hilo" data-id="${esc(h.id)}">
                    <div class="hilo-head">
                        <h3>${esc(h.titulo)}</h3>
                        ${borrar}
                    </div>
                    <div class="hilo-meta">
                        <span>&#128100; ${esc(h.autor || h.autor_nombre || 'Anónimo')}</span>
                        <span>&#128337; ${esc(fmtFecha(h.creado))}</span>
                        ${resp !== '' ? `<span>&#128172; ${resp} respuesta${resp === 1 ? '' : 's'}</span>` : ''}
                    </div>
                    <p class="hilo-excerpt">${esc((h.cuerpo || '').slice(0, 160))}${(h.cuerpo || '').length > 160 ? '…' : ''}</p>
                </div>`;
            }).join('')
            : `<div class="empty"><h3>Aún no hay hilos</h3><p>Sé el primero en abrir la conversación.</p></div>`;

        root().innerHTML = `
            <div class="foro-toolbar">
                <p class="muted" style="margin:0;">Comparte recomendaciones, peticiones y charla metalera.</p>
                ${cta}
            </div>
            <div id="nuevoHiloBox"></div>
            <div id="hilosList" class="foro-layout">${listaHtml}</div>`;

        const btnNuevo = document.getElementById('btnNuevo');
        if (btnNuevo) btnNuevo.addEventListener('click', mostrarNuevoHilo);

        document.querySelectorAll('.hilo').forEach(el => {
            el.addEventListener('click', () => goHilo(el.dataset.id));
        });

        // El botón de borrar no debe abrir el hilo.
        document.querySelectorAll('[data-borrar-hilo]').forEach(btn => {
            btn.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                const id = btn.dataset.borrarHilo;
                const ok = await borrarConConfirmacion(
                    '¿Eliminar este hilo y todas sus respuestas?',
                    () => BACKEND.foro.eliminarHilo(id)
                );
                if (ok) renderLista();
            });
        });
    }

    function mostrarNuevoHilo() {
        const box = document.getElementById('nuevoHiloBox');
        box.innerHTML = `
            <div class="new-thread" style="margin-bottom:16px;">
                <h3 style="margin:0;font-family:var(--font-head);color:#fff;">Nuevo hilo</h3>
                <input type="text" id="ntTitulo" placeholder="Título del hilo" maxlength="120">
                <textarea id="ntCuerpo" placeholder="Escribe tu mensaje..."></textarea>
                <div class="form-error" id="ntError"></div>
                <div style="display:flex;gap:10px;">
                    <button class="btn btn-primary btn-sm" id="ntEnviar" type="button">Publicar</button>
                    <button class="btn btn-ghost btn-sm" id="ntCancelar" type="button">Cancelar</button>
                </div>
            </div>`;

        document.getElementById('ntCancelar').addEventListener('click', () => { box.innerHTML = ''; });
        document.getElementById('ntEnviar').addEventListener('click', async () => {
            const errBox = document.getElementById('ntError');
            errBox.classList.remove('show');
            try {
                await BACKEND.foro.crearHilo({
                    titulo: document.getElementById('ntTitulo').value,
                    cuerpo: document.getElementById('ntCuerpo').value
                });
                UI.toast('Hilo publicado', 'ok');
                renderLista();
            } catch (err) {
                errBox.textContent = err.message || 'No se pudo publicar.';
                errBox.classList.add('show');
            }
        });
    }

    // -------------------- HILO --------------------
    async function renderHilo(id) {
        let hilo;
        try {
            hilo = await BACKEND.foro.obtenerHilo(id);
        } catch (err) {
            root().innerHTML = `<div class="empty"><h3>Hilo no encontrado</h3><p>${esc(err.message)}</p>
                <p><a href="foro.html">Volver al foro</a></p></div>`;
            return;
        }

        const u = usuario();
        const respuestas = (hilo.respuestas || []).map(r => `
            <div class="reply">
                <div class="reply-head">
                    <span class="reply-author">${esc(r.autor || r.autor_nombre || 'Anónimo')}</span>
                    <span>&#128337; ${esc(fmtFecha(r.creado))}</span>
                    ${puedeBorrar(r) ? `<button class="btn btn-danger btn-sm btn-borrar" type="button" data-borrar-respuesta="${esc(r.id)}" title="Eliminar respuesta">Eliminar</button>` : ''}
                </div>
                <p>${esc(r.cuerpo)}</p>
            </div>`).join('') || '<p class="muted">Sin respuestas todavía.</p>';

        const borrarHilo = puedeBorrar(hilo)
            ? `<button class="btn btn-danger btn-sm btn-borrar" id="btnBorrarHilo" type="button" title="Eliminar hilo">Eliminar hilo</button>`
            : '';

        const replyForm = u
            ? `<div class="reply-form">
                    <textarea id="rpCuerpo" placeholder="Escribe una respuesta..."></textarea>
                    <div class="form-error" id="rpError"></div>
                    <div><button class="btn btn-primary btn-sm" id="rpEnviar" type="button">Responder</button></div>
               </div>`
            : `<div class="gate-note" style="margin-top:18px;">
                    <span>&#128274; Inicia sesión para responder.</span>
                    <a class="btn btn-primary btn-sm" href="login.html?next=${encodeURIComponent('foro.html?hilo=' + encodeURIComponent(id))}">Entrar</a>
               </div>`;

        root().innerHTML = `
            <button class="btn btn-ghost btn-sm" id="btnVolverLista" type="button" style="align-self:flex-start;">&larr; Volver al foro</button>
            <div class="thread">
                <div class="thread-head">
                    <h2 style="margin:0 0 6px;font-family:var(--font-head);color:#fff;">${esc(hilo.titulo)}</h2>
                    ${borrarHilo}
                </div>
                <div class="hilo-meta" style="font-size:.78rem;color:var(--muted);margin-bottom:14px;">
                    <span>&#128100; ${esc(hilo.autor || hilo.autor_nombre || 'Anónimo')}</span>
                    <span>&#128337; ${esc(fmtFecha(hilo.creado))}</span>
                </div>
                <p style="white-space:pre-line;font-size:.95rem;">${esc(hilo.cuerpo)}</p>
                <hr style="border:0;border-top:1px solid var(--border);margin:22px 0;">
                <h3 style="font-family:var(--font-head);color:#fff;margin:0 0 4px;">Respuestas</h3>
                ${respuestas}
                ${replyForm}
            </div>`;

        document.getElementById('btnVolverLista').addEventListener('click', goLista);

        const btnBorrarHilo = document.getElementById('btnBorrarHilo');
        if (btnBorrarHilo) {
            btnBorrarHilo.addEventListener('click', async () => {
                const ok = await borrarConConfirmacion(
                    '¿Eliminar este hilo y todas sus respuestas?',
                    () => BACKEND.foro.eliminarHilo(id)
                );
                if (ok) goLista();
            });
        }

        document.querySelectorAll('[data-borrar-respuesta]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const ok = await borrarConConfirmacion(
                    '¿Eliminar esta respuesta?',
                    () => BACKEND.foro.eliminarRespuesta(btn.dataset.borrarRespuesta)
                );
                if (ok) renderHilo(id);
            });
        });

        const btnResp = document.getElementById('rpEnviar');
        if (btnResp) {
            btnResp.addEventListener('click', async () => {
                const errBox = document.getElementById('rpError');
                errBox.classList.remove('show');
                try {
                    await BACKEND.foro.responder({
                        idHilo: id,
                        cuerpo: document.getElementById('rpCuerpo').value
                    });
                    UI.toast('Respuesta publicada', 'ok');
                    renderHilo(id);
                } catch (err) {
                    errBox.textContent = err.message || 'No se pudo responder.';
                    errBox.classList.add('show');
                }
            });
        }
    }

    async function init() {
        // Espera a la guarda de sesión: el foro es solo para registrados.
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            const autorizado = await window.OMC_LAYOUT.listo;
            if (!autorizado) return;
        }
        const id = UI.getQueryParam('hilo');
        if (id) renderHilo(id);
        else renderLista();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
