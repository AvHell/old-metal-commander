/* ============================================================
   Backend del sitio estático (Old Metal Commander)

   GitHub Pages NO ejecuta servidor, así que la lógica real vive
   en Supabase (PostgreSQL + Auth + RLS) y se consume por REST:

     - usuarios : Supabase Auth (correo + contraseña, JWT + refresh)
     - catálogo : tablas `bandas` y `albumes` (SELECT solo authenticated)
     - foro     : tablas `foro_hilos` y `foro_respuestas`

   Modo 'demo' guarda todo en localStorage para poder probar el
   flujo completo sin configurar nada.
   ============================================================ */
(function () {
    'use strict';

    const CONFIG = window.OMC_CONFIG || {};
    const MODO = (CONFIG.modo || 'demo').toLowerCase() === 'supabase' ? 'supabase' : 'demo';
    const SB = CONFIG.supabase || {};
    const SB_BASE = String(SB.url || '').replace(/\/$/, '');
    const SB_OK = MODO === 'supabase' && !!SB_BASE && !!SB.anonKey;

    const LS = {
        usuarios: 'omc_usuarios',
        sesion: 'omc_sesion',
        hilos: 'omc_foro_hilos',
        respuestas: 'omc_foro_respuestas',
        comentarios: 'omc_comentarios',
        sbsesion: 'omc_sb_sesion'
    };

    // ---------- utilidades ----------
    function leer(k, def) {
        try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; }
        catch (e) { return def; }
    }
    function escribir(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* noop */ } }
    function borrar(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

    const listeners = [];
    function emit() {
        const u = usuarioActual();
        listeners.forEach(fn => { try { fn(u); } catch (e) { /* noop */ } });
    }
    function onCambio(fn) { if (typeof fn === 'function') listeners.push(fn); }

    function usuarioActual() {
        return activo && activo.auth ? activo.auth.usuarioActual() : null;
    }

    // ---------- roles ----------
    function rolActual() {
        const u = usuarioActual();
        return (u && ROLES.indexOf(u.rol) >= 0) ? u.rol : 'usuario';
    }
    function esAdmin() { return rolActual() === 'admin'; }
    // Un admin también modera.
    function esModerador() { return esAdmin() || rolActual() === 'moderador'; }
    function puedeModerar() { return esModerador(); }

    // ---------- hash de contraseña (solo modo demo) ----------
    async function hashPass(pass, salt) {
        if (!window.crypto || !window.crypto.subtle) return 'plain:' + pass;
        const enc = new TextEncoder();
        const buf = await window.crypto.subtle.digest('SHA-256', enc.encode(salt + '::' + pass));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    // Roles disponibles en la BD: 'usuario' | 'moderador' | 'admin'
    const ROLES = ['usuario', 'moderador', 'admin'];

    function sesionDe(u) {
        return {
            id: u.id,
            nombre: u.nombre,
            email: u.email,
            rol: ROLES.indexOf(u.rol) >= 0 ? u.rol : 'usuario',
            bloqueado: !!u.bloqueado
        };
    }

    // ==========================================================
    //  AUTH — implementación DEMO (localStorage)
    // ==========================================================
    const authDemo = {
        async registrar({ nombre, email, pass }) {
            email = String(email || '').trim().toLowerCase();
            nombre = String(nombre || '').trim();
            if (!nombre || !email || !pass) throw new Error('Rellena todos los campos.');
            if (pass.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
            const usuarios = leer(LS.usuarios, []);
            if (usuarios.some(u => u.email === email)) throw new Error('Ese correo ya está registrado.');
            const u = {
                id: uid(), nombre, email,
                passHash: await hashPass(pass, email),
                // En modo demo el primer registro hace de administrador
                // para poder probar la moderación sin Supabase.
                rol: usuarios.length ? 'usuario' : 'admin',
                bloqueado: false,
                creado: new Date().toISOString()
            };
            usuarios.push(u);
            escribir(LS.usuarios, usuarios);
            const sesion = sesionDe(u);
            escribir(LS.sesion, sesion);
            emit();
            return sesion;
        },
        async login({ email, pass }) {
            email = String(email || '').trim().toLowerCase();
            const usuarios = leer(LS.usuarios, []);
            const u = usuarios.find(x => x.email === email);
            if (!u) throw new Error('No existe una cuenta con ese correo.');
            const h = await hashPass(pass, email);
            if (h !== u.passHash) throw new Error('Contraseña incorrecta.');
            const sesion = sesionDe(u);
            escribir(LS.sesion, sesion);
            emit();
            return sesion;
        },
        // La sesión demo no caduca: basta con comprobar que existe.
        async revalidar() { emit(); return !!leer(LS.sesion, null); },
        logout() { borrar(LS.sesion); emit(); },
        usuarioActual() {
            const s = leer(LS.sesion, null);
            return s ? sesionDe(s) : null;
        }
    };

    // ==========================================================
    //  FORO — implementación DEMO (localStorage)
    // ==========================================================
    const foroDemo = {
        async listarHilos() {
            const hilos = leer(LS.hilos, []);
            const resp = leer(LS.respuestas, []);
            return hilos
                .map(h => ({ ...h, respuestas: resp.filter(r => r.idHilo === h.id).length }))
                .sort((a, b) => new Date(b.creado) - new Date(a.creado));
        },
        async obtenerHilo(id) {
            const hilos = leer(LS.hilos, []);
            const h = hilos.find(x => x.id === id);
            if (!h) throw new Error('Hilo no encontrado.');
            const resp = leer(LS.respuestas, []).filter(r => r.idHilo === id)
                .sort((a, b) => new Date(a.creado) - new Date(b.creado));
            return { ...h, respuestas: resp };
        },
        async crearHilo({ titulo, cuerpo }) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para crear un hilo.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            titulo = String(titulo || '').trim();
            cuerpo = String(cuerpo || '').trim();
            if (titulo.length < 3) throw new Error('El título es demasiado corto.');
            if (cuerpo.length < 3) throw new Error('El mensaje es demasiado corto.');
            const hilo = { id: uid(), titulo, cuerpo, autor: u.nombre, autorId: u.id, creado: new Date().toISOString() };
            const hilos = leer(LS.hilos, []);
            hilos.push(hilo);
            escribir(LS.hilos, hilos);
            return hilo;
        },
        async responder({ idHilo, cuerpo }) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para responder.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            cuerpo = String(cuerpo || '').trim();
            if (cuerpo.length < 2) throw new Error('La respuesta es demasiado corta.');
            const resp = { id: uid(), idHilo, cuerpo, autor: u.nombre, autorId: u.id, creado: new Date().toISOString() };
            const todas = leer(LS.respuestas, []);
            todas.push(resp);
            escribir(LS.respuestas, todas);
            return resp;
        },
        async eliminarHilo(id) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Inicia sesión para borrar.');
            const hilos = leer(LS.hilos, []);
            const h = hilos.find(x => x.id === id);
            if (!h) throw new Error('Hilo no encontrado.');
            if (!puedeModerar() && h.autorId !== u.id) throw new Error('No puedes borrar este hilo.');
            escribir(LS.hilos, hilos.filter(x => x.id !== id));
            escribir(LS.respuestas, leer(LS.respuestas, []).filter(r => r.idHilo !== id));
        },
        async eliminarRespuesta(id) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Inicia sesión para borrar.');
            const todas = leer(LS.respuestas, []);
            const r = todas.find(x => x.id === id);
            if (!r) throw new Error('Respuesta no encontrada.');
            if (!puedeModerar() && r.autorId !== u.id) throw new Error('No puedes borrar esta respuesta.');
            escribir(LS.respuestas, todas.filter(x => x.id !== id));
        }
    };

    // ==========================================================
    //  COMENTARIOS DE DISCOGRAFÍA — DEMO (localStorage)
    //  Un comentario cuelga de la banda (`slug`) y, opcionalmente,
    //  de un álbum concreto (`album` = título base). Si `album`
    //  va vacío, es un comentario general de la banda.
    // ==========================================================
    const comentariosDemo = {
        async listar(slug) {
            return leer(LS.comentarios, [])
                .filter(c => c.bandaSlug === slug)
                .sort((a, b) => new Date(a.creado) - new Date(b.creado));
        },
        async crear({ slug, album, cuerpo }) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para comentar.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            cuerpo = String(cuerpo || '').trim();
            if (cuerpo.length < 2) throw new Error('El comentario es demasiado corto.');
            if (cuerpo.length > 4000) throw new Error('El comentario es demasiado largo.');
            const c = {
                id: uid(),
                bandaSlug: slug,
                album: album || '',
                cuerpo,
                autorNombre: u.nombre,
                autorId: u.id,
                creado: new Date().toISOString()
            };
            const todos = leer(LS.comentarios, []);
            todos.push(c);
            escribir(LS.comentarios, todos);
            return c;
        },
        async eliminar(id) {
            const u = authDemo.usuarioActual();
            if (!u) throw new Error('Inicia sesión para borrar.');
            const todos = leer(LS.comentarios, []);
            const c = todos.find(x => x.id === id);
            if (!c) throw new Error('Comentario no encontrado.');
            if (!puedeModerar() && c.autorId !== u.id) throw new Error('No puedes borrar este comentario.');
            escribir(LS.comentarios, todos.filter(x => x.id !== id));
        }
    };

    // ==========================================================
    //  ADMIN — implementación DEMO (localStorage)
    // ==========================================================
    const adminDemo = {
        async listarUsuarios() {
            if (!puedeModerar()) throw new Error('Acceso restringido a moderadores y administradores.');
            return leer(LS.usuarios, [])
                .map(u => ({
                    id: u.id,
                    nombre: u.nombre || '',
                    email: u.email || '',
                    rol: u.rol || 'usuario',
                    bloqueado: !!u.bloqueado,
                    creado: u.creado || null
                }))
                .sort((a, b) => String(b.creado || '').localeCompare(String(a.creado || '')));
        },
        async asignarRol(id, rol) {
            const u = authDemo.usuarioActual();
            if (!u || u.rol !== 'admin') throw new Error('Solo un administrador puede asignar roles.');
            if (id === u.id) throw new Error('No puedes cambiar tu propio rol.');
            if (ROLES.indexOf(rol) < 0) throw new Error('Rol inválido.');
            const usuarios = leer(LS.usuarios, []);
            const t = usuarios.find(x => x.id === id);
            if (!t) throw new Error('Usuario no encontrado.');
            t.rol = rol;
            escribir(LS.usuarios, usuarios);
            return rol;
        },
        async bloquearUsuario(id, bloqueado) {
            const u = authDemo.usuarioActual();
            if (!u || u.rol !== 'admin') throw new Error('Solo un administrador puede bloquear usuarios.');
            if (id === u.id) throw new Error('No puedes bloquearte a ti mismo.');
            const usuarios = leer(LS.usuarios, []);
            const t = usuarios.find(x => x.id === id);
            if (!t) throw new Error('Usuario no encontrado.');
            t.bloqueado = !!bloqueado;
            escribir(LS.usuarios, usuarios);
            return !!bloqueado;
        }
    };

    // ==========================================================
    //  SUPABASE — transporte REST
    // ==========================================================
    function jwtPayload(token) {
        try {
            const parte = String(token || '').split('.')[1];
            if (!parte) return null;
            const b64 = parte.replace(/-/g, '+').replace(/_/g, '/');
            const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
            let json;
            try { json = decodeURIComponent(escape(bin)); } catch (e) { json = bin; }
            return JSON.parse(json);
        } catch (e) { return null; }
    }

    async function sbRaw(path, opciones) {
        const res = await fetch(SB_BASE + path, opciones || {});
        const texto = await res.text();
        let data = null;
        if (texto) { try { data = JSON.parse(texto); } catch (e) { data = texto; } }
        if (!res.ok) {
            const msg = (data && (data.msg || data.error_description || data.error || data.message)) || ('HTTP ' + res.status);
            throw new Error(msg);
        }
        return data;
    }

    // ---------- sesión Supabase (JWT + refresh) ----------
    function sesionLocal() {
        const s = leer(LS.sbsesion, null);
        return (s && s.access_token) ? s : null;
    }

    function guardarSesion(data) {
        const ahora = Math.floor(Date.now() / 1000);
        const sesion = {
            access_token: data.access_token,
            refresh_token: data.refresh_token || null,
            expires_at: data.expires_at || (ahora + (parseInt(data.expires_in, 10) || 3600)),
            user: data.user || null
        };
        escribir(LS.sbsesion, sesion);
        return sesion;
    }

    function borrarSesion() { borrar(LS.sbsesion); }

    function usuarioDe(sesion) {
        if (!sesion || !sesion.access_token) return null;
        const payload = jwtPayload(sesion.access_token) || {};
        const u = sesion.user || {};
        const meta = u.user_metadata || payload.user_metadata || {};
        const id = u.id || payload.sub || '';
        const email = u.email || payload.email || '';
        if (!id && !email) return null;
        return {
            id,
            email,
            nombre: meta.nombre || meta.name || (email ? email.split('@')[0] : 'Usuario'),
            rol: ROLES.indexOf(sesion.rol) >= 0 ? sesion.rol : 'usuario',
            bloqueado: !!sesion.bloqueado
        };
    }

    // Trae `rol` y `bloqueado` desde public.perfiles y los guarda en la
    // sesión local. Si la migración de roles aún no se aplicó, la consulta
    // falla y se sigue como 'usuario' (el sitio no se rompe).
    async function cargarPerfil() {
        const sesion = sesionLocal();
        if (!sesion) return null;
        const token = await tokenValido();
        if (!token) return null;

        const payload = jwtPayload(token) || {};
        const id = (sesion.user && sesion.user.id) || payload.sub;
        if (!id) return null;

        try {
            const filas = await sbRest('/rest/v1/perfiles?id=eq.' + encodeURIComponent(id) + '&select=rol,bloqueado');
            const fila = (filas && filas[0]) || null;
            sesion.rol = (fila && ROLES.indexOf(fila.rol) >= 0) ? fila.rol : 'usuario';
            sesion.bloqueado = !!(fila && fila.bloqueado);
        } catch (e) {
            sesion.rol = ROLES.indexOf(sesion.rol) >= 0 ? sesion.rol : 'usuario';
            sesion.bloqueado = !!sesion.bloqueado;
        }
        escribir(LS.sbsesion, sesion);
        return sesion;
    }

    // Sesión devuelta por Supabase en el hash tras confirmar el correo
    // (#access_token=...&refresh_token=...&expires_in=...)
    function capturarSesionDesdeUrl() {
        const hash = String(window.location.hash || '');
        if (hash.indexOf('access_token=') === -1) return null;
        const params = new URLSearchParams(hash.replace(/^#/, ''));
        const access = params.get('access_token');
        if (!access) return null;
        const sesion = guardarSesion({
            access_token: access,
            refresh_token: params.get('refresh_token'),
            expires_in: parseInt(params.get('expires_in'), 10) || 3600
        });
        try {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (e) { /* noop */ }
        return sesion;
    }

    let _refrescando = null;

    // Devuelve un access_token válido (renovándolo si caducó) o null.
    async function tokenValido() {
        const sesion = sesionLocal();
        if (!sesion) return null;
        const ahora = Math.floor(Date.now() / 1000);
        if (sesion.expires_at && sesion.expires_at - 60 > ahora) return sesion.access_token;
        if (!sesion.refresh_token) { borrarSesion(); return null; }

        if (!_refrescando) {
            _refrescando = (async () => {
                try {
                    const data = await sbRaw('/auth/v1/token?grant_type=refresh_token', {
                        method: 'POST',
                        headers: { 'apikey': SB.anonKey, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ refresh_token: sesion.refresh_token })
                    });
                    return guardarSesion(data).access_token;
                } catch (e) {
                    borrarSesion();
                    return null;
                } finally {
                    _refrescando = null;
                }
            })();
        }
        return _refrescando;
    }

    // Petición autenticada a /rest/*.
    // La API key (publishable/anon) va SOLO en `apikey`. El header
    // `Authorization: Bearer` se envía únicamente con el JWT del usuario,
    // porque las claves nuevas (sb_publishable_...) no son JWT.
    async function sbRest(path, opciones) {
        const op = Object.assign({}, opciones || {});
        const token = await tokenValido();
        const headers = Object.assign({
            'apikey': SB.anonKey,
            'Content-Type': 'application/json'
        }, op.headers || {});
        if (token) headers['Authorization'] = 'Bearer ' + token;
        op.headers = headers;
        return sbRaw(path, op);
    }

    /* ---------- lectura paginada ----------
       PostgREST corta cada respuesta en `max_rows` (1000 por defecto en
       Supabase). El catálogo tiene ~8.000 álbumes, así que una sola
       petición devolvía 1000 filas y el resto se perdía en silencio.
       Estas dos funciones piden la tabla por tandas con `Range` y
       siguen hasta agotar las filas (usando `Prefer: count=exact` para
       conocer el total). Nunca se sabe de antemano cuántas filas hay. */
    const SB_PAGINA = 1000;

    async function sbRestRango(path, desde, hasta) {
        const token = await tokenValido();
        const headers = {
            'apikey': SB.anonKey,
            'Content-Type': 'application/json',
            'Range-Unit': 'items',
            'Range': desde + '-' + hasta,
            'Prefer': 'count=exact'
        };
        if (token) headers['Authorization'] = 'Bearer ' + token;

        const res = await fetch(SB_BASE + path, { headers });
        // PostgREST responde 416 cuando el rango pedido queda fuera del total.
        if (res.status === 416) return { filas: [], total: 0 };

        const texto = await res.text();
        let data = null;
        if (texto) { try { data = JSON.parse(texto); } catch (e) { data = texto; } }
        if (!res.ok) {
            const msg = (data && (data.msg || data.error_description || data.error || data.message)) || ('HTTP ' + res.status);
            throw new Error(msg);
        }
        // `Content-Range: 0-999/8185` -> total = 8185 ('*' si no se pidió count)
        const cr = res.headers.get('content-range') || '';
        const m = cr.match(/\/(\d+)\s*$/);
        const total = m ? parseInt(m[1], 10) : null;
        return { filas: Array.isArray(data) ? data : [], total };
    }

    // Devuelve TODAS las filas de `path` (sin `limit`), página a página.
    async function sbTodo(path) {
        const todas = [];
        let desde = 0;
        let total = null;
        let paginas = 0;
        const tope = 500; // 500 páginas * 1000 = techo de seguridad

        while (paginas < tope) {
            const { filas, total: t } = await sbRestRango(path, desde, desde + SB_PAGINA - 1);
            if (t !== null && total === null) total = t;
            if (!filas.length) break;
            todas.push.apply(todas, filas);
            paginas++;
            desde += filas.length;
            if (total !== null && todas.length >= total) break;
            // Sin total conocido: se sigue hasta recibir una página incompleta.
            if (total === null && filas.length < SB_PAGINA) break;
        }
        return todas;
    }

    function urlDirectorio() {
        return String(window.location.href).replace(/[^/]*(\?.*)?(#.*)?$/, '');
    }

    // ==========================================================
    //  AUTH — implementación SUPABASE
    // ==========================================================
    const authSupabase = {
        async registrar({ nombre, email, pass }) {
            email = String(email || '').trim().toLowerCase();
            nombre = String(nombre || '').trim();
            if (!email || !pass) throw new Error('Rellena correo y contraseña.');
            if (pass.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');

            const redirect = urlDirectorio() + 'login.html?confirmado=1';
            const data = await sbRaw('/auth/v1/signup?redirect_to=' + encodeURIComponent(redirect), {
                method: 'POST',
                headers: { 'apikey': SB.anonKey, 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password: pass, data: { nombre } })
            });

            // Si el proyecto pide confirmar el correo, aún no hay sesión.
            if (data && data.access_token) {
                guardarSesion(data);
                emit();
                return { pendienteConfirmacion: false, email, usuario: usuarioDe(sesionLocal()) };
            }
            return { pendienteConfirmacion: true, email };
        },

        async login({ email, pass }) {
            email = String(email || '').trim().toLowerCase();
            if (!email || !pass) throw new Error('Rellena correo y contraseña.');
            const data = await sbRaw('/auth/v1/token?grant_type=password', {
                method: 'POST',
                headers: { 'apikey': SB.anonKey, 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password: pass })
            });
            guardarSesion(data);
            await cargarPerfil();
            emit();
            return usuarioDe(sesionLocal());
        },

        async revalidar() {
            capturarSesionDesdeUrl();
            const token = await tokenValido();
            await cargarPerfil();
            emit();
            return !!token && !!usuarioDe(sesionLocal());
        },

        logout() { borrarSesion(); emit(); },

        usuarioActual() { return usuarioDe(sesionLocal()); }
    };

    // ==========================================================
    //  FORO — implementación SUPABASE
    // ==========================================================
    const foroSupabase = {
        async listarHilos() {
            const hilos = await sbRest('/rest/v1/foro_hilos?select=*,foro_respuestas(count)&order=creado.desc');
            return (hilos || []).map(h => {
                const embebido = h.foro_respuestas || [];
                const count = (embebido[0] && typeof embebido[0].count === 'number') ? embebido[0].count : 0;
                const fila = Object.assign({}, h, { respuestas_count: count });
                delete fila.foro_respuestas;
                return fila;
            });
        },

        async obtenerHilo(id) {
            const hiloArr = await sbRest('/rest/v1/foro_hilos?id=eq.' + encodeURIComponent(id) + '&select=*');
            if (!hiloArr || !hiloArr.length) throw new Error('Hilo no encontrado.');
            const resp = await sbRest('/rest/v1/foro_respuestas?hilo_id=eq.' + encodeURIComponent(id) + '&select=*&order=creado.asc');
            return Object.assign({}, hiloArr[0], { respuestas: resp || [] });
        },

        async crearHilo({ titulo, cuerpo }) {
            const u = authSupabase.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para crear un hilo.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            titulo = String(titulo || '').trim();
            cuerpo = String(cuerpo || '').trim();
            if (titulo.length < 3) throw new Error('El título es demasiado corto.');
            if (cuerpo.length < 3) throw new Error('El mensaje es demasiado corto.');
            return sbRest('/rest/v1/foro_hilos', {
                method: 'POST',
                headers: { 'Prefer': 'return=representation' },
                body: JSON.stringify({ titulo, cuerpo, autor_nombre: u.nombre, autor_id: u.id })
            });
        },

        async responder({ idHilo, cuerpo }) {
            const u = authSupabase.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para responder.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            cuerpo = String(cuerpo || '').trim();
            if (cuerpo.length < 2) throw new Error('La respuesta es demasiado corta.');
            return sbRest('/rest/v1/foro_respuestas', {
                method: 'POST',
                headers: { 'Prefer': 'return=representation' },
                body: JSON.stringify({ hilo_id: idHilo, cuerpo, autor_nombre: u.nombre, autor_id: u.id })
            });
        },

        // La RLS decide: el autor borra lo suyo y moderación borra cualquier cosa.
        async eliminarHilo(id) {
            await sbRest('/rest/v1/foro_hilos?id=eq.' + encodeURIComponent(id), {
                method: 'DELETE',
                headers: { 'Prefer': 'return=representation' }
            });
        },

        async eliminarRespuesta(id) {
            await sbRest('/rest/v1/foro_respuestas?id=eq.' + encodeURIComponent(id), {
                method: 'DELETE',
                headers: { 'Prefer': 'return=representation' }
            });
        }
    };

    // ==========================================================
    //  COMENTARIOS DE DISCOGRAFÍA — SUPABASE (tabla `comentarios`)
    //  La RLS manda: solo autenticados leen, cada uno crea los suyos
    //  (si no está bloqueado) y borra; moderación borra todo.
    // ==========================================================
    const comentariosSupabase = {
        async listar(slug) {
            const filas = await sbRest('/rest/v1/comentarios?banda_slug=eq.'
                + encodeURIComponent(slug) + '&select=*&order=creado.asc');
            return (filas || []).map(f => ({
                id: f.id,
                bandaSlug: f.banda_slug,
                album: f.album || '',
                cuerpo: f.cuerpo,
                autorNombre: f.autor_nombre || 'Anónimo',
                autorId: f.autor_id,
                creado: f.creado
            }));
        },

        async crear({ slug, album, cuerpo }) {
            const u = authSupabase.usuarioActual();
            if (!u) throw new Error('Debes iniciar sesión para comentar.');
            if (u.bloqueado) throw new Error('Tu cuenta está bloqueada para publicar.');
            cuerpo = String(cuerpo || '').trim();
            if (cuerpo.length < 2) throw new Error('El comentario es demasiado corto.');
            if (cuerpo.length > 4000) throw new Error('El comentario es demasiado largo.');
            const filas = await sbRest('/rest/v1/comentarios', {
                method: 'POST',
                headers: { 'Prefer': 'return=representation' },
                body: JSON.stringify({
                    banda_slug: slug,
                    album: album || null,
                    cuerpo: cuerpo,
                    autor_nombre: u.nombre,
                    autor_id: u.id
                })
            });
            const f = (filas && filas[0]) || {};
            return {
                id: f.id,
                bandaSlug: slug,
                album: album || '',
                cuerpo: cuerpo,
                autorNombre: u.nombre,
                autorId: u.id,
                creado: f.creado || new Date().toISOString()
            };
        },

        // La RLS decide: el autor borra lo suyo y moderación borra cualquier cosa.
        async eliminar(id) {
            await sbRest('/rest/v1/comentarios?id=eq.' + encodeURIComponent(id), {
                method: 'DELETE',
                headers: { 'Prefer': 'return=representation' }
            });
        }
    };

    // ==========================================================
    //  ADMIN — implementación SUPABASE (RPC security definer)
    //  La autorización real vive en la BD: si el usuario no es
    //  admin/moderador, la función lanza excepción.
    // ==========================================================
    async function sbRpc(nombre, cuerpo) {
        return sbRest('/rest/v1/rpc/' + nombre, {
            method: 'POST',
            body: JSON.stringify(cuerpo || {})
        });
    }

    const adminSupabase = {
        async listarUsuarios() {
            const filas = await sbRpc('listar_usuarios', {});
            return (filas || []).map(f => ({
                id: f.id,
                nombre: f.nombre || '',
                email: f.email || '',
                rol: f.rol || 'usuario',
                bloqueado: !!f.bloqueado,
                creado: f.creado || null
            }));
        },
        async asignarRol(id, rol) {
            return sbRpc('asignar_rol', { p_usuario: id, p_rol: rol });
        },
        async bloquearUsuario(id, bloqueado) {
            return sbRpc('bloquear_usuario', { p_usuario: id, p_bloqueado: !!bloqueado });
        }
    };

    // ==========================================================
    //  CATÁLOGO — implementación SUPABASE (solo autenticados por RLS)
    // ==========================================================
    const catalogoSupabase = {
        async listarBandas() {
            const token = await tokenValido();
            if (!token) throw new Error('Inicia sesión para ver el catálogo.');

            // Paginado: `bandas` son ~936 filas y `albumes` ~8.185, así que
            // una sola petición se quedaría en 1000 y perdería el resto
            // (justo lo que hacía que Lacrimosa mostrase sólo parte de su
            // discografía). sbTodo() recorre la tabla entera por tandas.
            const [bandas, albumes] = await Promise.all([
                sbTodo('/rest/v1/bandas?select=*&order=nombre.asc,id_banda.asc'),
                sbTodo('/rest/v1/albumes?select=*&order=orden.asc,id.asc')
            ]);

            const porBanda = new Map();
            (albumes || []).forEach(a => {
                const key = String(a.id_banda);
                if (!porBanda.has(key)) porBanda.set(key, []);
                porBanda.get(key).push({
                    titulo: a.titulo,
                    anio: a.anio,
                    linkAcortado: a.link_acortado,
                    linkOriginal: a.link_original,
                    coverUrl: a.cover_url,
                    esFront: a.es_front
                });
            });

            return (bandas || []).map(b => ({
                idBanda: b.id_banda,
                slug: b.slug,
                nombre: b.nombre,
                pais: b.pais,
                localizacion: b.localizacion,
                anioFormacion: b.anio_formacion,
                genero: b.genero,
                supportUrl: b.support_url,
                logoUrl: b.logo_url,
                descripcion: b.descripcion,
                bloggerPostId: b.blogger_post_id,
                textoSeo: b.texto_seo,
                albumes: porBanda.get(String(b.id_banda)) || []
            }));
        }
    };

    // ==========================================================
    //  API pública
    // ==========================================================
    const activo = SB_OK
        ? {
            auth: authSupabase,
            foro: foroSupabase,
            comentarios: comentariosSupabase,
            catalogo: catalogoSupabase,
            admin: adminSupabase
        }
        : {
            auth: authDemo,
            foro: foroDemo,
            comentarios: comentariosDemo,
            catalogo: null,
            admin: adminDemo
        };

    if (MODO === 'supabase' && !SB_OK) {
        console.warn('[OMC] modo "supabase" sin url/anonKey: se usará el modo demo.');
    }

    window.OMC_BACKEND = {
        modo: SB_OK ? 'supabase' : 'demo',
        onCambio,
        auth: {
            registrar: (d) => activo.auth.registrar(d),
            login: (d) => activo.auth.login(d),
            // Comprueba/renueva la sesión guardada. Devuelve true si hay sesión válida.
            revalidar: () => activo.auth.revalidar(),
            logout: () => activo.auth.logout(),
            usuarioActual: () => activo.auth.usuarioActual()
        },
        foro: {
            listarHilos: () => activo.foro.listarHilos(),
            obtenerHilo: (id) => activo.foro.obtenerHilo(id),
            crearHilo: (d) => activo.foro.crearHilo(d),
            responder: (d) => activo.foro.responder(d),
            eliminarHilo: (id) => activo.foro.eliminarHilo(id),
            eliminarRespuesta: (id) => activo.foro.eliminarRespuesta(id)
        },
        // Comentarios de la ficha de banda (por banda o por álbum concreto).
        comentarios: {
            listar: (slug) => activo.comentarios.listar(slug),
            crear: (d) => activo.comentarios.crear(d),
            eliminar: (id) => activo.comentarios.eliminar(id)
        },
        // Gestión de usuarios (solo moderadores/admins según la RLS de la BD).
        admin: {
            listarUsuarios: () => activo.admin.listarUsuarios(),
            asignarRol: (id, rol) => activo.admin.asignarRol(id, rol),
            bloquearUsuario: (id, bloqueado) => activo.admin.bloquearUsuario(id, bloqueado)
        },
        // null en modo demo -> el catálogo se lee del JSON estático
        catalogo: activo.catalogo
            ? { listarBandas: () => activo.catalogo.listarBandas() }
            : null,
        // El contenido (catálogo, entradas y descargas) es solo para registrados.
        puedeDescargar: () => !!activo.auth.usuarioActual(),
        // ---- roles ----
        ROLES: ROLES,
        rolActual: () => rolActual(),
        esAdmin: () => esAdmin(),
        esModerador: () => esModerador(),
        puedeModerar: () => puedeModerar()
    };
})();
