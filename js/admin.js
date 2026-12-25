/* ============================================================
   Panel de administración.

   - Solo moderadores y administradores tienen acceso (el propio
     enlace del menú se oculta al resto y, si alguien entra a mano
     a admin.html, aquí se le muestra un aviso).
   - Ver el listado de usuarios: moderador y admin.
   - Cambiar rol y bloquear/desbloquear: SOLO admin. La autorización
     real está en la BD (las RPC son SECURITY DEFINER y validan
     es_admin()), así que aquí solo se deshabilita la UI.

   Requiere: config.js, ui.js, backend.js, layout.js
   ============================================================ */
(function () {
    'use strict';

    const UI = window.OMC_UI;
    const BACKEND = window.OMC_BACKEND;
    const esc = UI.escapeHtml;
    const root = () => document.getElementById('adminRoot');

    const ETIQUETA_ROL = {
        usuario: 'Usuario',
        moderador: 'Moderador',
        admin: 'Administrador'
    };

    function fmtFecha(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function sinAcceso(mensaje) {
        root().innerHTML = `
            <div class="empty">
                <h3>Acceso restringido</h3>
                <p>${esc(mensaje)}</p>
                <p><a class="btn btn-ghost btn-sm" href="index.html">&larr; Volver al catálogo</a></p>
            </div>`;
    }

    // ---------- render ----------
    function filaHtml(u, admin, yoId) {
        const esYo = String(u.id) === String(yoId);
        const editable = admin && !esYo;

        const opciones = (BACKEND.ROLES || ['usuario', 'moderador', 'admin'])
            .map(r => `<option value="${esc(r)}" ${r === u.rol ? 'selected' : ''}>${esc(ETIQUETA_ROL[r] || r)}</option>`)
            .join('');

        const selectorRol = editable
            ? `<select class="rol-select" data-rol-de="${esc(u.id)}">${opciones}</select>`
            : `<span class="rol-badge ${u.rol === 'admin' ? 'rol-admin' : (u.rol === 'moderador' ? 'rol-mod' : 'rol-user')}">${esc(ETIQUETA_ROL[u.rol] || u.rol)}</span>`;

        const botonBloqueo = editable
            ? `<button class="btn btn-sm ${u.bloqueado ? 'btn-ghost' : 'btn-danger'}"
                       type="button"
                       data-bloqueo-de="${esc(u.id)}"
                       data-bloqueado="${u.bloqueado ? '1' : '0'}">
                   ${u.bloqueado ? 'Desbloquear' : 'Bloquear'}
               </button>`
            : '';

        return `
            <tr data-usuario="${esc(u.id)}">
                <td>
                    <strong>${esc(u.nombre || '(sin nombre)')}</strong>
                    ${esYo ? '<span class="tag">Tú</span>' : ''}
                </td>
                <td class="muted">${esc(u.email || '—')}</td>
                <td>${selectorRol}</td>
                <td>${u.bloqueado ? '<span class="estado-bloqueado">Bloqueado</span>' : '<span class="muted">Activo</span>'}</td>
                <td class="muted">${esc(fmtFecha(u.creado))}</td>
                <td class="admin-acciones">${botonBloqueo}</td>
            </tr>`;
    }

    async function render() {
        const admin = !!(BACKEND.esAdmin && BACKEND.esAdmin());
        let usuarios = [];
        try {
            usuarios = await BACKEND.admin.listarUsuarios();
        } catch (err) {
            sinAcceso(err.message || 'No se pudo cargar la lista de usuarios.');
            return;
        }

        const yo = BACKEND.auth.usuarioActual();
        const yoId = yo ? yo.id : '';

        const filas = usuarios.length
            ? usuarios.map(u => filaHtml(u, admin, yoId)).join('')
            : `<tr><td colspan="6" class="muted" style="text-align:center;padding:26px;">Todavía no hay usuarios registrados.</td></tr>`;

        root().innerHTML = `
            <div class="admin-toolbar">
                <p class="muted" style="margin:0;">
                    ${usuarios.length} usuario${usuarios.length === 1 ? '' : 's'} registrado${usuarios.length === 1 ? '' : 's'}.
                    ${admin
                        ? 'Puedes cambiar roles y bloquear cuentas.'
                        : 'Tu rol es moderador: puedes revisar la lista, pero solo un administrador cambia roles o bloquea cuentas.'}
                </p>
                <a class="btn btn-ghost btn-sm" href="foro.html">Ir al foro</a>
            </div>
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Nombre</th>
                            <th>Correo</th>
                            <th>Rol</th>
                            <th>Estado</th>
                            <th>Registro</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>`;

        // ---- cambio de rol ----
        document.querySelectorAll('[data-rol-de]').forEach(sel => {
            sel.addEventListener('change', async () => {
                const id = sel.dataset.rolDe;
                const rol = sel.value;
                sel.disabled = true;
                try {
                    await BACKEND.admin.asignarRol(id, rol);
                    UI.toast('Rol actualizado', 'ok');
                    await render();
                } catch (err) {
                    UI.toast(err.message || 'No se pudo cambiar el rol.', 'err');
                    await render();
                }
            });
        });

        // ---- bloquear / desbloquear ----
        document.querySelectorAll('[data-bloqueo-de]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.bloqueoDe;
                const yaBloqueado = btn.dataset.bloqueado === '1';
                const accion = yaBloqueado ? 'desbloquear' : 'bloquear';
                if (!window.confirm(`¿Seguro que quieres ${accion} a este usuario?`)) return;
                btn.disabled = true;
                try {
                    await BACKEND.admin.bloquearUsuario(id, !yaBloqueado);
                    UI.toast(yaBloqueado ? 'Usuario desbloqueado' : 'Usuario bloqueado', 'ok');
                    await render();
                } catch (err) {
                    UI.toast(err.message || 'No se pudo actualizar el usuario.', 'err');
                    await render();
                }
            });
        });
    }

    async function init() {
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            const autorizado = await window.OMC_LAYOUT.listo;
            if (!autorizado) return;
        }
        if (!(BACKEND.esModerador && BACKEND.esModerador())) {
            sinAcceso('Este panel es solo para moderadores y administradores.');
            return;
        }
        render();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
