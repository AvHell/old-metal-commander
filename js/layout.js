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
        const nav = conSesion
            ? `<a href="index.html" class="${activo('inicio')}">Inicio</a>
               <a href="foro.html" class="${activo('foro')}">Foro</a>`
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

    function renderFooter() {
        const host = document.getElementById('app-footer');
        if (!host) return;
        const anio = new Date().getFullYear();
        host.innerHTML = `
        <footer class="footer">
            <div class="wrap">
                <p class="footnote">
                    Old Metal Commander es un catálogo administrado por una sola persona (<strong>AvHell</strong>).
                    Las donaciones son totalmente opcionales, pero si gustas
                    <a class="cult-link" href="https://black-metalcommander.blogspot.com/p/apoya-al-culto.html" target="_blank" rel="noopener">apoyar al culto</a>,
                    cualquier aporte sirve de motivación para seguir trayendo el mejor acero a la bóveda.
                </p>
                <p>&copy; ${anio} Old Metal Commander. Contenido gestionado desde el panel OMC.</p>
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
        refrescarUserArea();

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
