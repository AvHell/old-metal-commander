/* ============================================================
   Header/footer compartidos + GUARDA DE SESIÓN.

   Las páginas cuyo <body> lleva data-auth="required" (index,
   banda y foro) solo son accesibles para usuarios registrados:
   sin sesión se redirige a login.html?next=<página actual>.

   `window.OMC_LAYOUT.listo` es una promesa que resuelve a true
   cuando la sesión está validada (o false si se está redirigiendo).
   Los scripts de página la esperan antes de pedir datos.
   Requiere: config.js, ui.js, backend.js
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const BACKEND = window.OMC_BACKEND || {};
    const CONFIG = window.OMC_CONFIG || {};

    // ---- promesa de "sesión lista" ----
    let resolverListo;
    const listo = new Promise((res) => { resolverListo = res; });
    window.OMC_LAYOUT = { listo };

    let redirigiendo = false;

    function requiereSesion() {
        return !!(document.body && document.body.dataset.auth === 'required');
    }

    function urlLogin() {
        const pagina = (window.location.pathname.split('/').pop() || 'index.html') + window.location.search;
        return 'login.html?next=' + encodeURIComponent(pagina);
    }

    function redirigirLogin() {
        if (redirigiendo) return;
        redirigiendo = true;
        window.location.replace(urlLogin());
    }

    // ---- salida rápida: si la página exige sesión y no hay ninguna
    //      guardada, ni siquiera se cargan los datos de la página ----
    let sesionInicial = false;
    try {
        sesionInicial = !!(BACKEND.auth && BACKEND.auth.usuarioActual());
    } catch (e) { sesionInicial = false; }

    if (requiereSesion() && !sesionInicial) {
        redirigirLogin();
        resolverListo(false);
    }

    function pageActual() {
        return (document.body && document.body.dataset.page) || '';
    }

    // Etiqueta visible del rol: solo moderadores y admins llevan badge.
    function rolBadgeHtml() {
        if (!BACKEND.esModerador || !BACKEND.esModerador()) return '';
        const admin = BACKEND.esAdmin && BACKEND.esAdmin();
        return `<span class="rol-badge ${admin ? 'rol-admin' : 'rol-mod'}" title="${admin ? 'Administrador' : 'Moderador'}">${admin ? 'ADMIN' : 'MOD'}</span>`;
    }

    function userAreaHtml() {
        const u = (BACKEND && BACKEND.auth) ? BACKEND.auth.usuarioActual() : null;
        if (!u) {
            return '<a href="login.html" data-nav="auth">Acceder</a>';
        }
        const ini = UI.escapeHtml(UI.initials(u.nombre));
        const nombre = UI.escapeHtml(u.nombre || u.email);
        return `
            <span class="user-chip">
                <span class="avatar" title="${nombre}">${ini}</span>
                ${rolBadgeHtml()}
                <span style="font-size:.8rem;color:#ccc;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${nombre}</span>
                <button class="btn btn-ghost btn-sm" id="btnLogout" type="button">Salir</button>
            </span>`;
    }

    function bindLogout() {
        const btnLogout = document.getElementById('btnLogout');
        if (!btnLogout) return;
        btnLogout.addEventListener('click', () => {
            BACKEND.auth.logout();
            UI.toast('Sesión cerrada', 'ok');
            setTimeout(() => window.location.reload(), 300);
        });
    }

    function renderHeader() {
        const host = document.getElementById('app-header');
        if (!host) return;
        const actual = pageActual();
        const activo = (p) => actual === p ? 'active' : '';
        const conSesion = BACKEND.auth && BACKEND.auth.usuarioActual();
        // Los enlaces internos solo tienen sentido con sesión iniciada.
        // Solo moderadores y administradores ven el acceso al panel.
        const navAdmin = (conSesion && BACKEND.esModerador && BACKEND.esModerador())
            ? `<a href="admin.html" class="${activo('admin')}">Administración</a>`
            : '';
        const nav = conSesion
            ? `<a href="index.html" class="${activo('inicio')}">Inicio</a>
               <a href="foro.html" class="${activo('foro')}">Foro</a>
               ${navAdmin}`
            : '';
        const buscador = conSesion
            ? `<form class="topbar-search" action="index.html" method="get">
                    <input type="text" name="buscar" placeholder="Buscar banda..." aria-label="Buscar banda">
               </form>`
            : '';

        host.innerHTML = `
        <div class="topbar">
            <div class="wrap topbar-inner">
                <a class="brand" href="${conSesion ? 'index.html' : 'login.html'}">
                    <img src="img/logo.svg" alt="Logo Old Metal Commander">
                    <span>Old Metal Commander</span>
                </a>
                <button class="burger" aria-label="Abrir menú" type="button">&#9776;</button>
                ${buscador}
                <nav class="topnav">
                    ${nav}
                    <span id="user-area">${userAreaHtml()}</span>
                </nav>
            </div>
        </div>`;

        UI.initBurger();
        bindLogout();
    }

    // ---- pie de página: marca + lema + redes + legal ----
    // Iconos en trazo (24x24, currentColor) para no depender de fuentes
    // ni de imágenes externas. La clave es el `id` de CONFIG.redes.
    const ICONOS = {
        blogger:   '<path d="M9 5.5v13"/><path d="M9 12h3.1a3.5 3.5 0 0 1 0 7H9"/>',
        youtube:   '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.4 9.5l5 2.5-5 2.5z"/>',
        instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.9" r=".9" fill="currentColor" stroke="none"/>',
        facebook:  '<path d="M14.9 6.2h-1.6a2.4 2.4 0 0 0-2.4 2.4V21"/><path d="M8.5 12.2h6.3"/>',
        x:         '<path d="M5 5l14 14M19 5L5 19"/>',
        telegram:  '<path d="M20.6 4.6L3.4 11.1l5.4 1.9 1.9 5.2 2.8-3.9 4.2 2.9z"/><path d="M8.8 13l11.8-8.4"/>',
        apoyo:     '<path d="M12 20.2s-7.1-4.5-7.1-9.5A3.9 3.9 0 0 1 12 8.2a3.9 3.9 0 0 1 7.1 2.5c0 5-7.1 9.5-7.1 9.5z"/>'
    };

    function iconoRed(id) {
        const trazo = ICONOS[id] || '<circle cx="12" cy="12" r="8"/>';
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"'
             + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + trazo + '</svg>';
    }

    function redesHtml() {
        const lista = Array.isArray(CONFIG.redes) ? CONFIG.redes : [];
        const activas = lista.filter((r) => r && r.url);
        if (!activas.length) return '';
        return '<nav class="footer-redes" aria-label="Redes sociales">' + activas.map((r) =>
            `<a class="social-link" href="${UI.escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer"`
            + ` title="${UI.escapeHtml(r.etiqueta || r.id)}" aria-label="${UI.escapeHtml(r.etiqueta || r.id)}">`
            + iconoRed(r.id)
            + `<span>${UI.escapeHtml(r.etiqueta || r.id)}</span></a>`
        ).join('') + '</nav>';
    }

    function renderFooter() {
        const host = document.getElementById('app-footer');
        if (!host) return;
        const anio = new Date().getFullYear();
        host.innerHTML = `
        <footer class="footer">
            <div class="wrap footer-inner">
                <a class="footer-brand" href="${BACKEND.auth && BACKEND.auth.usuarioActual() ? 'index.html' : 'login.html'}">
                    <img src="img/logo.svg" alt="">
                    <span>Old Metal Commander</span>
                </a>
                <p class="footer-lema">Síguenos en las sombras</p>
                ${redesHtml()}
                <p class="footer-legal">&copy; ${anio} | THE ANCIENT CULT | HECHO POR AVHELL</p>
            </div>
        </footer>`;
    }

    function refrescarUserArea() {
        const el = document.getElementById('user-area');
        if (!el) return;
        el.innerHTML = userAreaHtml();
        bindLogout();
    }

    async function init() {
        renderHeader();
        renderFooter();
        if (redirigiendo) { resolverListo(false); return; }

        // Revalidar sesión: renueva el token de Supabase o descarta sesiones caducadas.
        let ok = sesionInicial;
        if (BACKEND.auth && typeof BACKEND.auth.revalidar === 'function') {
            try { ok = await BACKEND.auth.revalidar(); }
            catch (e) { ok = !!(BACKEND.auth && BACKEND.auth.usuarioActual()); }
        }
        if (redirigiendo) return;
        // El rol (admin/moderador) solo se conoce tras revalidar, así que se
        // repinta el header para mostrar el badge y el enlace de administración.
        renderHeader();

        if (requiereSesion() && !ok) {
            redirigirLogin();
            resolverListo(false);
            return;
        }
        resolverListo(true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    if (BACKEND && BACKEND.onCambio) BACKEND.onCambio(refrescarUserArea);
})();
