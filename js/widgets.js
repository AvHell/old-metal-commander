/* ============================================================
   Widgets flotantes — portados del blog viejo (omc-scripts.js)

   - CHAT:    https://avhell.bsite.net/Chat/chathtml.ashx  (iframe)
   - MÚSICA:  https://avhell.bsite.net/Reproductor/PlaylistApi.ashx

   Los endpoints se pueden sobreescribir desde config.js:
       widgets: { chat: '...', playlist: '...' }

   Solo se montan con sesión iniciada (el sitio es privado) y el
   iframe del chat se carga de forma diferida la primera vez que se
   abre el panel, para no penalizar la carga del catálogo.
   Requiere: config.js, ui.js, layout.js
   ============================================================ */
(function () {
    'use strict';

    const CONFIG = window.OMC_CONFIG || {};
    const WID = Object.assign({
        chat: 'https://avhell.bsite.net/Chat/chathtml.ashx',
        playlist: 'https://avhell.bsite.net/Reproductor/PlaylistApi.ashx'
    }, CONFIG.widgets || {});

    const UI = window.OMC_UI || {};
    const esc = typeof UI.escapeHtml === 'function'
        ? UI.escapeHtml
        : (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // Portada de reserva propia (nunca una imagen externa).
    const PLACEHOLDER = 'img/portada-placeholder.svg';

    const ICONO = {
        chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        nota: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>',
        play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
        pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>',
        prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>',
        next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>',
        lista: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15h14v-2H3v2zm0 4h14v-2H3v2zm0-8h14V9H3v2zm16-6v9.37c-.6-.35-1.28-.54-2-.54-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V5h4V3h-6z"/></svg>',
        cerrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
        volumen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>',
        volumen2: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>'
    };

    let montado = false;

    /* ------------------------------------------------------------
       CHAT — botón flotante abajo a la izquierda
       ------------------------------------------------------------ */
    function montarChat() {
        if (document.getElementById('omcChat')) return;

        const cont = document.createElement('div');
        cont.id = 'omcChat';
        cont.className = 'omc-chat';
        cont.innerHTML = `
            <div class="omc-chat-popup hidden" id="omcChatPopup" role="dialog" aria-label="Chat del culto">
                <div class="omc-chat-head">
                    <span class="omc-chat-title">
                        <span class="omc-dot" aria-hidden="true"></span>
                        <span>Peticiones o problemas</span>
                    </span>
                    <button class="omc-chat-close" type="button" id="omcChatClose" aria-label="Cerrar chat">&#10006;</button>
                </div>
                <div class="omc-chat-frame" id="omcChatFrame"></div>
            </div>
            <button class="omc-fab" type="button" id="omcChatBtn" aria-label="Abrir chat" aria-expanded="false">
                ${ICONO.chat}
                <span class="omc-fab-dot" aria-hidden="true"></span>
            </button>`;
        document.body.appendChild(cont);

        const popup = cont.querySelector('#omcChatPopup');
        const btn = cont.querySelector('#omcChatBtn');
        const marco = cont.querySelector('#omcChatFrame');
        const cerrar = cont.querySelector('#omcChatClose');
        let iframeListo = false;

        function abrir(abierto) {
            popup.classList.toggle('hidden', !abierto);
            btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
            if (abierto && !iframeListo) {
                // Carga diferida: el iframe solo se crea al abrir por primera vez.
                const iframe = document.createElement('iframe');
                iframe.src = WID.chat;
                iframe.title = 'Chat del culto';
                iframe.setAttribute('loading', 'lazy');
                iframe.setAttribute('allowtransparency', 'true');
                marco.appendChild(iframe);
                iframeListo = true;
            }
        }

        btn.addEventListener('click', () => {
            abrir(popup.classList.contains('hidden'));
        });
        cerrar.addEventListener('click', () => abrir(false));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !popup.classList.contains('hidden')) abrir(false);
        });
    }

    /* ------------------------------------------------------------
       REPRODUCTOR — botón flotante abajo a la derecha
       PlaylistApi.ashx devuelve [{ title, band, url, cover }]
       ------------------------------------------------------------ */
    function montarReproductor() {
        if (document.getElementById('omcPlayer')) return;

        const cont = document.createElement('div');
        cont.id = 'omcPlayer';
        cont.className = 'omc-player minimized';
        cont.innerHTML = `
            <button class="omc-player-fab" type="button" id="omcFab" aria-label="Abrir reproductor">
                ${ICONO.nota}
            </button>

            <div class="omc-player-body" id="omcPlayerBody">
                <div class="omc-top-bar">
                    <button class="omc-ico-btn" type="button" id="omcListBtn" title="Ver lista" aria-label="Ver lista">${ICONO.lista}</button>
                    <button class="omc-ico-btn" type="button" id="omcMinBtn" title="Minimizar" aria-label="Minimizar">${ICONO.cerrar}</button>
                </div>

                <div class="omc-cover-wrap">
                    <img id="omcCover" class="omc-cover" src="${PLACEHOLDER}" alt="Portada de la pista">
                    <div class="omc-playlist" id="omcPlaylist"><ul id="omcPlaylistList"></ul></div>
                </div>

                <div class="omc-track">
                    <div class="omc-track-num" id="omcTrackNum">Cargando…</div>
                    <div class="omc-title-wrap"><span id="omcTrackTitle">Cargando abismo…</span></div>
                    <div class="omc-band-name" id="omcBandName">Conectando</div>
                </div>

                <div class="omc-bars">
                    <span id="omcCur">0:00</span>
                    <input type="range" id="omcProgress" min="0" max="100" step="0.1" value="0" aria-label="Progreso">
                    <span id="omcDur">0:00</span>
                </div>

                <div class="omc-controls">
                    <button class="omc-btn" type="button" id="omcPrev" title="Anterior" aria-label="Anterior">${ICONO.prev}</button>
                    <button class="omc-play" type="button" id="omcPlay" title="Reproducir / Pausar" aria-label="Reproducir o pausar">${ICONO.play}</button>
                    <button class="omc-btn" type="button" id="omcNext" title="Siguiente" aria-label="Siguiente">${ICONO.next}</button>
                </div>

                <div class="omc-vol">
                    <span class="omc-vol-ico">${ICONO.volumen}</span>
                    <input type="range" id="omcVolume" min="0" max="1" step="0.01" value="0.8" aria-label="Volumen">
                    <span class="omc-vol-ico">${ICONO.volumen2}</span>
                </div>

                <audio id="omcAudio" preload="metadata"></audio>
            </div>`;
        document.body.appendChild(cont);

        const raiz = cont;
        const audio = cont.querySelector('#omcAudio');
        const btnPlay = cont.querySelector('#omcPlay');
        const btnPrev = cont.querySelector('#omcPrev');
        const btnNext = cont.querySelector('#omcNext');
        const cover = cont.querySelector('#omcCover');
        const titulo = cont.querySelector('#omcTrackTitle');
        const banda = cont.querySelector('#omcBandName');
        const numPista = cont.querySelector('#omcTrackNum');
        const barra = cont.querySelector('#omcProgress');
        const cur = cont.querySelector('#omcCur');
        const dur = cont.querySelector('#omcDur');
        const vol = cont.querySelector('#omcVolume');
        const lista = cont.querySelector('#omcPlaylistList');
        const overlay = cont.querySelector('#omcPlaylist');
        const btnLista = cont.querySelector('#omcListBtn');
        const btnMin = cont.querySelector('#omcMinBtn');
        const fab = cont.querySelector('#omcFab');

        let pistas = [];
        let idx = 0;

        function fmtTime(seg) {
            if (!isFinite(seg) || seg < 0) return '0:00';
            const m = Math.floor(seg / 60);
            const s = Math.floor(seg % 60);
            return m + ':' + (s < 10 ? '0' : '') + s;
        }

        function pintarPista() {
            const t = pistas[idx];
            if (!t) return;
            audio.src = t.url;
            titulo.textContent = t.title || 'Sin título';
            banda.textContent = t.band || 'Old Metal Commander';
            cover.src = t.cover || PLACEHOLDER;
            cover.alt = 'Portada de ' + (t.title || 'la pista');
            numPista.textContent = 'Pista ' + (idx + 1) + ' de ' + pistas.length;
            barra.value = 0;
            barra.style.setProperty('--progress', '0%');
            cur.textContent = '0:00';
            dur.textContent = '0:00';
            marcarLista();
            sesionMedia();
            ajustarTitulo();
        }

        // Solo se anima el título si no cabe en el ancho del panel
        // (si cabe, se muestra quieto para no marear).
        function ajustarTitulo() {
            titulo.classList.add('estatico');
            requestAnimationFrame(() => {
                const ancho = titulo.parentElement ? titulo.parentElement.clientWidth : 0;
                if (ancho && titulo.scrollWidth > ancho) titulo.classList.remove('estatico');
            });
        }

        function marcarLista() {
            const items = lista.querySelectorAll('[data-track]');
            for (let i = 0; i < items.length; i++) {
                items[i].classList.toggle('playing', Number(items[i].getAttribute('data-track')) === idx);
            }
        }

        function reproducir() {
            if (!pistas.length) return;
            const p = audio.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    btnPlay.innerHTML = ICONO.pausa;
                    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
                }).catch(() => {
                    // El navegador exige un clic del usuario antes de sonar.
                    btnPlay.innerHTML = ICONO.play;
                });
            }
        }

        function pausar() {
            audio.pause();
            btnPlay.innerHTML = ICONO.play;
        }

        function salta(delta) {
            if (!pistas.length) return;
            idx = (idx + delta + pistas.length) % pistas.length;
            pintarPista();
            reproducir();
        }

        function irA(i) {
            if (i < 0 || i >= pistas.length) return;
            idx = i;
            pintarPista();
            overlay.classList.remove('active');
            reproducir();
        }

        function grupoPorBanda(tracks) {
            const mapa = {};
            tracks.forEach((t) => {
                const b = t.band || 'Old Metal Commander';
                if (!mapa[b]) mapa[b] = [];
                mapa[b].push(t);
            });
            return Object.keys(mapa).sort().map((b) => ({ band: b, tracks: mapa[b] }));
        }

        function pintarLista() {
            lista.innerHTML = '';

            const todas = document.createElement('li');
            todas.className = 'omc-todas';
            todas.textContent = '▶ Todas las canciones';
            todas.addEventListener('click', () => irA(0));
            lista.appendChild(todas);

            grupoPorBanda(pistas).forEach((g) => {
                const cab = document.createElement('li');
                cab.className = 'omc-grupo';
                cab.innerHTML = `<span>${esc(g.band)}</span><span class="omc-grupo-n">${g.tracks.length}</span>`;
                lista.appendChild(cab);

                g.tracks.forEach((t) => {
                    const i = pistas.indexOf(t);
                    const li = document.createElement('li');
                    li.className = 'omc-item';
                    li.setAttribute('data-track', String(i));
                    li.innerHTML = `
                        <img src="${esc(t.cover || PLACEHOLDER)}" alt="" loading="lazy">
                        <span class="omc-item-info">
                            <span class="omc-item-title">${esc(t.title || 'Sin título')}</span>
                            <span class="omc-item-band">${esc(t.band || '')}</span>
                        </span>`;
                    li.addEventListener('click', () => irA(i));
                    lista.appendChild(li);
                });
            });
            marcarLista();
        }

        function sesionMedia() {
            const t = pistas[idx];
            if (!t || !('mediaSession' in navigator)) return;
            try {
                navigator.mediaSession.metadata = new window.MediaMetadata({
                    title: t.title || 'Sin título',
                    artist: t.band || 'Old Metal Commander',
                    album: 'OMC Playlist',
                    artwork: [{ src: t.cover || PLACEHOLDER, sizes: '512x512' }]
                });
            } catch (e) { /* metadatos opcionales */ }
        }

        // ---- eventos ----
        fab.addEventListener('click', () => raiz.classList.remove('minimized'));
        raiz.addEventListener('click', () => {
            if (raiz.classList.contains('minimized')) raiz.classList.remove('minimized');
        });
        btnMin.addEventListener('click', (e) => {
            e.stopPropagation();
            overlay.classList.remove('active');
            raiz.classList.add('minimized');
        });
        btnLista.addEventListener('click', () => overlay.classList.toggle('active'));
        btnPlay.addEventListener('click', () => {
            if (!pistas.length) return;
            if (audio.paused) reproducir(); else pausar();
        });
        btnNext.addEventListener('click', () => salta(1));
        btnPrev.addEventListener('click', () => salta(-1));

        audio.addEventListener('timeupdate', () => {
            if (!audio.duration) return;
            const pct = (audio.currentTime / audio.duration) * 100;
            barra.value = pct;
            barra.style.setProperty('--progress', pct + '%');
            cur.textContent = fmtTime(audio.currentTime);
            dur.textContent = fmtTime(audio.duration);
        });
        barra.addEventListener('input', (e) => {
            if (!audio.duration) return;
            const pct = Number(e.target.value);
            audio.currentTime = (pct / 100) * audio.duration;
            barra.style.setProperty('--progress', pct + '%');
        });
        audio.addEventListener('loadedmetadata', () => {
            dur.textContent = fmtTime(audio.duration);
        });
        audio.addEventListener('play', () => { btnPlay.innerHTML = ICONO.pausa; });
        audio.addEventListener('pause', () => { btnPlay.innerHTML = ICONO.play; });
        audio.addEventListener('ended', () => salta(1));

        vol.addEventListener('input', (e) => {
            audio.volume = Number(e.target.value);
            vol.style.setProperty('--progress', (e.target.value * 100) + '%');
            try { localStorage.setItem('omc_volume', e.target.value); } catch (err) { /* modo privado */ }
        });
        let volumen = '0.8';
        try { volumen = localStorage.getItem('omc_volume') || '0.8'; } catch (err) { /* modo privado */ }
        vol.value = volumen;
        vol.style.setProperty('--progress', (Number(volumen) * 100) + '%');
        audio.volume = Number(volumen) || 0.8;

        if ('mediaSession' in navigator) {
            try {
                navigator.mediaSession.setActionHandler('play', reproducir);
                navigator.mediaSession.setActionHandler('pause', pausar);
                navigator.mediaSession.setActionHandler('nexttrack', () => salta(1));
                navigator.mediaSession.setActionHandler('previoustrack', () => salta(-1));
            } catch (e) { /* acciones opcionales */ }
        }

        // ---- carga de la lista ----
        fetch(WID.playlist)
            .then((r) => r.json())
            .then((data) => {
                if (!Array.isArray(data) || !data.length) {
                    titulo.textContent = 'Sin pistas activas';
                    banda.textContent = 'Old Metal Commander';
                    return;
                }
                pistas = data;
                idx = 0;
                pintarPista();
                pintarLista();
            })
            .catch(() => {
                titulo.textContent = 'Servidor de música no disponible';
                banda.textContent = '';
            });
    }

    /* ------------------------------------------------------------
       Arranque: solo con sesión válida
       ------------------------------------------------------------ */
    async function init() {
        if (montado) return;
        if (window.OMC_LAYOUT && window.OMC_LAYOUT.listo) {
            const autorizado = await window.OMC_LAYOUT.listo;
            if (!autorizado) return;
        }
        montado = true;
        if (WID.chat) montarChat();
        if (WID.playlist) montarReproductor();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
