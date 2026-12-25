/* ============================================================
   Utilidades de UI compartidas (sin dependencias)
   ============================================================ */
(function () {
    'use strict';

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function normalizeText(str) {
        if (!str) return '';
        return String(str)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9 ]/g, '');
    }

    function getQueryParam(name) {
        const params = new URLSearchParams(window.location.search);
        return params.get(name);
    }

    // ---- Toast ----
    function ensureToastContainer() {
        let c = document.getElementById('toast');
        if (!c) {
            c = document.createElement('div');
            c.id = 'toast';
            document.body.appendChild(c);
        }
        return c;
    }
    function toast(msg, tipo) {
        const c = ensureToastContainer();
        const el = document.createElement('div');
        el.className = 'toast-item ' + (tipo === 'ok' ? 'ok' : tipo === 'err' ? 'err' : '');
        el.textContent = msg;
        c.appendChild(el);
        setTimeout(() => {
            el.style.transition = 'opacity .3s, transform .3s';
            el.style.opacity = '0';
            el.style.transform = 'translateX(20px)';
            setTimeout(() => el.remove(), 320);
        }, 2800);
    }

    // ---- Menú móvil ----
    function initBurger() {
        const burger = document.querySelector('.burger');
        const nav = document.querySelector('.topnav');
        if (!burger || !nav) return;
        burger.addEventListener('click', () => nav.classList.toggle('open'));
    }

    // ---- Formato ----
    function fmtAnio(v) {
        const y = String(v || '').trim();
        return y || '—';
    }

    function initials(name) {
        return String(name || '?').trim().charAt(0).toUpperCase() || '?';
    }

    window.OMC_UI = {
        escapeHtml,
        normalizeText,
        getQueryParam,
        toast,
        initBurger,
        fmtAnio,
        initials
    };

    // Auto-init burger al cargar el DOM
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initBurger);
    } else {
        initBurger();
    }
})();
