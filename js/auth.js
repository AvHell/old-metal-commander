/* ============================================================
   Flujo de autenticación (Acceder / Registrarse)
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const BACKEND = window.OMC_BACKEND;
    let modo = 'login'; // 'login' | 'registro'

    const $ = (id) => document.getElementById(id);

    function nextUrl() {
        const n = UI.getQueryParam('next');
        // Evita redirecciones externas
        if (n && /^[\w./-]+\.html(\?.*)?$/.test(n)) return n;
        return 'index.html';
    }


    
    function setModo(nuevo) {
        modo = nuevo;
        const esRegistro = modo === 'registro';
        $('authTitle').textContent = esRegistro ? 'Crear cuenta' : 'Acceder';
        $('authSub').textContent = esRegistro
            ? 'Crea tu cuenta para acceder al catálogo, las descargas y el foro.'
            : 'Entra para acceder al catálogo, las descargas y el foro.';
        $('authSubmit').textContent = esRegistro ? 'Registrarme' : 'Acceder';
        $('fieldNombre').classList.toggle('hidden', !esRegistro);
        $('fPass').setAttribute('autocomplete', esRegistro ? 'new-password' : 'current-password');
        $('authSwitch').innerHTML = esRegistro
            ? '¿Ya tienes cuenta? <a id="linkToggle" href="#">Accede</a>'
            : '¿No tienes cuenta? <a id="linkToggle" href="#">Regístrate</a>';
        $('linkToggle').addEventListener('click', (e) => {
            e.preventDefault();
            setModo(esRegistro ? 'login' : 'registro');
        });
        ocultarError();
    }

    function mostrarError(msg) {
        const box = $('authError');
        box.textContent = msg;
        box.classList.add('show');
    }
    function ocultarError() {
        const box = $('authError');
        box.textContent = '';
        box.classList.remove('show');
    }

    // Aviso informativo (mismo contenedor que el error, sin carácter de fallo).
    function mostrarAviso(msg) {
        const box = $('authError');
        box.textContent = msg;
        box.classList.add('show');
    }

    async function onSubmit(e) {
        e.preventDefault();
        ocultarError();
        const email = $('fEmail').value.trim();
        const pass = $('fPass').value;
        const nombre = $('fNombre').value.trim();

        if (!email || !pass) {
            mostrarError('Rellena correo y contraseña.');
            return;
        }
        if (modo === 'registro' && !nombre) {
            mostrarError('Escribe un nombre de usuario.');
            return;
        }

        const btn = $('authSubmit');
        btn.disabled = true;
        const textoOriginal = btn.textContent;
        btn.textContent = 'Procesando...';

        try {
            if (modo === 'login') {
                await BACKEND.auth.login({ email, pass });
                UI.toast('Bienvenido al culto', 'ok');
                setTimeout(() => { window.location.href = nextUrl(); }, 400);
            } else {
                const res = await BACKEND.auth.registrar({ nombre, email, pass });
                if (res && res.pendienteConfirmacion) {
                    UI.toast('Revisa tu correo para confirmar la cuenta', 'ok');
                    setModo('login');
                    mostrarAviso('Te enviamos un correo de confirmación. Ábrelo para activar tu cuenta y poder entrar.');
                } else {
                    UI.toast('Cuenta creada. Bienvenido al culto', 'ok');
                    setTimeout(() => { window.location.href = nextUrl(); }, 400);
                }
            }
        } catch (err) {
            mostrarError(err.message || 'No se pudo completar la operación.');
        } finally {
            btn.disabled = false;
            btn.textContent = textoOriginal;
        }
    }

    async function init() {
        // Espera a que layout.js valide la sesión (p. ej. la devuelta por
        // Supabase en el hash al confirmar el correo).
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            try { await window.OMC_LAYOUT.listo; } catch (e) { /* sigue */ }
        }

        $('authModo').textContent = BACKEND.modo === 'supabase' ? 'Supabase (producción)' : 'demo local (localStorage)';

        if (BACKEND.auth.usuarioActual()) {
            // Ya hay sesión activa
            const u = BACKEND.auth.usuarioActual();
            UI.toast('Sesión activa como ' + (u.nombre || u.email), 'ok');
            setTimeout(() => { window.location.href = nextUrl(); }, 500);
            return;
        }

        setModo('login');
        $('authForm').addEventListener('submit', onSubmit);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
