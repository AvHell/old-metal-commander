# Old Metal Commander — Sitio estático (GitHub Pages)

Sitio estático generado a partir del catálogo del panel Electron. **No necesita servidor**:
GitHub Pages sirve los archivos de esta carpeta (`site/`). El diseño está basado en la
plantilla de Blogger (`generadorPlantillas.js` / `construirHtmlBlogger`) pero mejorado:
navegación, carrusel, buscador, filtros, página de banda, usuarios y foro.

> **Acceso:** el contenido (catálogo, entradas de bandas, descargas y foro) es **solo para
> usuarios registrados**. Las páginas llevan `data-auth="required"` en el `<body>` y
> `js/layout.js` redirige a `login.html` si no hay sesión.

## Motor de datos: Supabase

GitHub Pages no ejecuta backend, así que la única forma de que "solo registrados" sea real
(y no un simple ocultar botones) es un servicio externo con control de acceso por fila.
Se eligió **Supabase (PostgreSQL + Auth + RLS)**:

| Pieza | Dónde vive | Quién puede leerla |
|---|---|---|
| Usuarios | Supabase Auth (correo + contraseña, JWT) | cada usuario su propia sesión |
| Catálogo (`bandas`, `albumes`) | PostgreSQL + RLS | solo `authenticated` |
| Foro (`foro_hilos`, `foro_respuestas`) | PostgreSQL + RLS | lectura/escritura solo `authenticated` |
| Enlaces MediaFire | columnas de `albumes` | solo `authenticated` (RLS) |

Sin sesión, la `anon key` devuelve **0 filas**: la RLS es la que cierra la puerta, no el
JavaScript del navegador. El esquema completo está en **`supabase/schema.sql`**.

### Modo `demo` (por defecto)

`modo: 'demo'` guarda usuarios, hilos y respuestas en `localStorage` y lee el catálogo de
`site/data/bandas.json`. Sirve para **ver y probar todo el flujo** sin configurar nada
(incluida la redirección a login). ⚠️ No es multi-dispositivo ni seguro: es solo una demo.

## Estructura

```
site/
├─ index.html          Portada: hero, carrusel de destacadas, buscador, filtros, grid
├─ banda.html          Detalle de banda (discografía agrupada, descargas)
├─ login.html          Acceder / Registrarse (única página pública)
├─ foro.html           Foro: listado de hilos y respuestas
├─ 404.html            Página no encontrada
├─ css/estilos.css     Tema metal (negro + rojo) derivado de la plantilla
├─ js/
│  ├─ config.js        Configuración (modo, catalogoFuente, bovedaBase, supabase)
│  ├─ ui.js            Utilidades UI (escapeHtml, toast, normalizeText…)
│  ├─ backend.js       Auth + catálogo + foro (Supabase REST / demo localStorage)
│  ├─ datos.js         Catálogo normalizado + agruparAlbumes() (port de construirHtmlBlogger)
│  ├─ layout.js        Header/footer + guarda de sesión (data-auth)
│  ├─ inicio.js        Lógica de la portada
│  ├─ banda.js         Lógica del detalle de banda
│  ├─ auth.js          Lógica de login/registro
│  └─ foro.js          Lógica del foro
├─ data/bandas.json    Catálogo de EJEMPLO (solo para el modo demo)
└─ img/                Logo y portada placeholder (SVG)
```

## 1. Configurar Supabase (una sola vez)

1. Crea un proyecto en <https://supabase.com> (plan gratis).
2. **SQL Editor** → pega el contenido de `supabase/schema.sql` → **Run**.
3. **Authentication → Providers → Email**: activado. Recomendado: *Confirm email* activado.
4. **Authentication → URL Configuration**:
   - *Site URL*: `https://TU-USUARIO.github.io/TU-REPO/`
   - *Redirect URLs*: `https://TU-USUARIO.github.io/TU-REPO/login.html`
5. Copia **Project URL** y **anon public key** (Project Settings → API) a `site/js/config.js`:

```js
modo: 'supabase',
catalogoFuente: 'auto',   // 'auto' usa Supabase en modo supabase
supabase: {
    url: 'https://TU-PROYECTO.supabase.co',
    anonKey: 'TU_ANON_KEY'
}
```

La *anon key* es pública por diseño: la seguridad la dan las políticas RLS.

> Al confirmar el correo, Supabase vuelve a `login.html` con la sesión en el hash de la URL;
> `backend.js` la captura, la guarda y limpia la URL automáticamente.

## 2. Subir el catálogo desde SQL Server

Dos destinos según el modo:

```bash
npm run site:data        # escribe site/data/bandas.json  (modo demo)
npm run site:push        # sube bandas + albumes a Supabase (modo producción)
npm run site:push -- --prune   # además borra bandas que ya no existen
```

- `tools/build-data.js` reutiliza `src/main/db/dbHelper.js` y los mismos SP del panel:
  `ListarBandasSinc`, `ObtenerDatosCompletosSinc`, `GenerarPlantillaAlbums`.
- `tools/push-supabase.js` reutiliza ese mismo `generarCatalogo()` y hace el upsert por REST.
- Necesita el `.env` de la raíz: `DB_USER`, `DB_PASS`, `DB_SERVER`, `DB_NAME` y, para el push,
  `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (la *service_role* salta RLS: **nunca** va en
  `site/` ni en el navegador, solo en tu máquina).

> ⚠️ En modo `supabase` el catálogo real vive en la BD. `site/data/bandas.json` es público
> (lo sirve GitHub Pages) así que **no debe contener el catálogo real**: déjalo con los datos
> de ejemplo o vacíalo (`{"bandas":[]}`).

## 3. Previsualizar en local

Cualquier servidor estático sirve (no abras `index.html` con `file://` porque `fetch` falla):

```bash
npx serve site
# o
python -m http.server 8080 --directory site
```

## 4. Desplegar en GitHub Pages

Ya está incluido `.github/workflows/pages.yml`, que publica la carpeta `site/`.

1. Sube el proyecto a GitHub.
2. En el repo: **Settings → Pages → Source: GitHub Actions**.
3. Haz push a `main` (o ejecuta el workflow manualmente). Listo.

> Alternativa sin Actions: renombra `site/` a `docs/` y elige
> **Settings → Pages → Deploy from a branch → /docs**.

## ⚠️ Seguridad importante

GitHub Pages solo funciona gratis en repos públicos (o con plan pago). Si publicas el repo,
**todo su contenido queda visible**. Por eso:

- `.gitignore` ya bloquea `credentials.json`, `folderId.txt`, `.env`, tokens y llaves.
- **Verifica** que `credentials.json` y la `.env` nunca hayan sido commiteados antes. Si lo
  estuvieron, **rota esas credenciales** (Google Cloud / contraseña de la BD).
- La `SUPABASE_SERVICE_ROLE_KEY` solo vive en tu `.env` local, jamás en `site/`.
- Recomendación: mantén el panel Electron en un repo **privado** y publica el sitio como
  repo separado (o al menos confirma que este repo puede ser público).

## 5. Cómo se protege el contenido

1. `js/layout.js` lee `data-auth="required"` del `<body>`. Sin sesión guardada redirige al
   instante a `login.html?next=<página>` **antes** de que el script de la página pida datos.
2. Con sesión guardada, `OMC_BACKEND.auth.revalidar()` renueva el JWT si caducó (refresh
   token); si falla, se borra la sesión y se redirige a login.
3. Los scripts de página esperan `OMC_LAYOUT.listo` antes de cargar nada.
4. En Supabase, **las políticas RLS** son la última línea de defensa: un usuario sin sesión
   no puede leer `bandas`, `albumes`, `foro_hilos` ni `foro_respuestas` aunque conozca la
   URL del proyecto y la anon key.

Prueba rápida de RLS: con la anon key y sin sesión,
`GET /rest/v1/albumes?select=*` debe devolver `[]`.

## Relación con el panel Electron

El panel sigue administrando SQL Server, Discogs, MediaFire y Blogger. Este sitio es una
**capa de publicación estática** adicional: puedes seguir sincronizando con Blogger y, además,
ejecutar `npm run site:push` para actualizar GitHub Pages.
