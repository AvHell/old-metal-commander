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
| Comentarios (`comentarios`) | PostgreSQL + RLS | solo `authenticated` (autor borra lo suyo, moderación todo) |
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
├─ index.html          Portada: hero, carrusel, buscador banda↔álbum, índice A-Z, grid por tandas
├─ banda.html          Detalle de banda (discografía agrupada, descargas)
├─ login.html          Acceder / Registrarse (única página pública)
├─ foro.html           Foro: listado de hilos y respuestas
├─ admin.html          Panel de administración (solo moderadores/admins)
├─ 404.html            Página no encontrada
├─ css/estilos.css     Tema metal (negro + rojo) derivado de la plantilla
├─ js/
│  ├─ config.js        Configuración (modo, catalogoFuente, bovedaBase, supabase)
│  ├─ ui.js            Utilidades UI (escapeHtml, toast, normalizeText…)
│  ├─ backend.js       Auth + catálogo + foro + comentarios + roles/admin (Supabase REST / demo)
│  ├─ datos.js         Catálogo normalizado, agruparAlbumes() y búsqueda banda↔álbum
│  ├─ layout.js        Header/footer + guarda de sesión (data-auth) + badge de rol
│  ├─ inicio.js        Lógica de la portada
│  ├─ banda.js         Lógica del detalle de banda + comentarios de discografía
│  ├─ auth.js          Lógica de login/registro
│  ├─ foro.js          Lógica del foro (incluye borrado para moderación)
│  └─ admin.js         Lógica del panel de administración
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

## 1.b Roles y moderación (una sola vez)

Los roles viven en `perfiles.rol` (`usuario` | `moderador` | `admin`) y se gestionan
desde `admin.html`. **Aplica la migración antes de usar el panel**:

1. **SQL Editor** → pega el contenido de `supabase/migracion-roles.sql` → **Run**.
   (En instalaciones nuevas ya viene incluido en `supabase/schema.sql`.)
2. Regístrate en el sitio con tu correo (o créalo en Authentication → Users) y ejecuta
   el `update` de la sección 9 del archivo para quedar como **admin**:

```sql
update public.perfiles
   set rol = 'admin'
 where id = (select id from auth.users where email = 'TU@CORREO.COM');
```

Después de eso, al iniciar sesión verás el badge **ADMIN** en la cabecera y el enlace
**Administración** en el menú.

| Acción | Quién puede |
|---|---|
| Ver el catálogo, descargar, escribir en el foro | cualquier usuario registrado |
| Borrar hilos/respuestas de otros | moderador y admin (el autor también borra lo suyo) |
| Ver la lista de usuarios (`admin.html`) | moderador y admin |
| Cambiar rol / bloquear cuentas | **solo admin** |

La autorización real está en la base de datos: las RPC `asignar_rol`,
`bloquear_usuario` y `listar_usuarios` son `SECURITY DEFINER`, comprueban
`es_admin()` / `es_moderador()` y se lanzan con excepción si el usuario no tiene
permiso. Además `insert/update/delete` sobre `perfiles` está revocado para
`authenticated` (solo se permite editar `nombre`), así que **nadie puede auto-promoverse**
con un `PATCH` desde el navegador. Un usuario con `bloqueado = true` puede leer pero
la RLS le impide crear hilos y respuestas.

> Si todavía no aplicaste la migración, el sitio sigue funcionando: `backend.js` lee
> `perfiles` y, si la consulta falla, trata a todos como `usuario` (sin panel).

## 1.c Comentarios de discografía (una sola vez)

Cada ficha de banda tiene una sección **Comentarios** al final. Un comentario cuelga de la
banda (`banda_slug`) y, opcionalmente, de un álbum concreto (`album` = título base; vacío =
comentario general). Hay chips para filtrar por *Todos / General / cada álbum*.

1. **SQL Editor** → pega el contenido de `supabase/migracion-comentarios.sql` → **Run**.
   (En instalaciones nuevas ya viene incluido en `supabase/schema.sql`.)
2. Listo. Los usuarios registrados ya pueden comentar; el autor borra lo suyo y
   moderadores/admins borran cualquier comentario (RLS: `auth.uid() = autor_id or es_moderador()`).

> Si la migración no está aplicada, la ficha muestra un aviso discreto en lugar de la lista
> y el resto del sitio sigue funcionando igual.

## 1.d Redes del pie de página

El footer (marca + lema *«Síguenos en las sombras»* + iconos + `© … THE ANCIENT CULT`) se
alimenta de `CONFIG.redes` en `site/js/config.js`. Cada entrada es
`{ id, etiqueta, url }`; los `id` disponibles son
`blogger | youtube | instagram | facebook | x | telegram | apoyo`. **Las que tengan `url: ''`
simplemente no se pintan** (no hay que tocar el HTML ni el JS).

## 1.e Catálogo completo: paginación de PostgREST

PostgREST (la API REST de Supabase) **corta toda respuesta en 1000 filas**. El catálogo real
tiene ~940 bandas y ~8200 álbumes, así que una sola petición perdía el 87 % de los discos
(en cada banda solo aparecían los que caían en las primeras 1000 filas globales).

`js/backend.js` lo resuelve con `sbRestRango()` / `sbTodo()`: pide la tabla por tandas de
1000 (`Range: 0-999`, `1000-1999`…) con `Prefer: count=exact`, lee `Content-Range` y sigue
hasta agotar las filas (con tope de seguridad de 500 páginas). Se usa para `bandas` y
`albumes` en `catalogoSupabase.listarBandas()`, con un `order` estable
(`nombre.asc,id_banda.asc` y `orden.asc,id.asc`) para que las tandas no se solapen.

> Si algún día vuelves a ver "faltan discos", lo primero es comprobar el total con
> `Prefer: count=exact` y revisar que la consulta pase por `sbTodo()`.

## 1.f Buscador (banda ↔ álbum) e índice alfabético

`js/datos.js` expone un motor de búsqueda en **los dos sentidos**:

- Escribes un **nombre de banda** → sale la banda con sus discos coincidentes.
- Escribes un **título de álbum** → sale la banda dueña del disco, con el disco resaltado.
- Escribes **ambas cosas** (`burzum filosofem`) → reparte las palabras y encuentra Burzum · *Filosofem*.

Detalles: comparación sin acentos, mayúsculas ni signos (`claveBusqueda()`); los títulos de
álbum se guardan decodificados (`decodeHtml`) para que `&amp;` no rompa la coincidencia; los
nombres no latinos (`怨 = Enemite`) van al cajón `#`. El índice vive en memoria
(`WeakMap` por catálogo): se construye una vez y cada tecleo cuesta 1–3 ms. Además
`conteoPorLetra()` apaga las letras vacías del índice A–Z según el filtro activo.

En `index.html` el grid se pinta **por tandas de 60** con `IntersectionObserver` más un botón
*Cargar más bandas* de respaldo, así las ~940 bandas no bloquean el navegador. Las tarjetas
con coincidencias de álbum muestran chips dorados que llevan a `banda.html?b=slug#album-N`;
`js/banda.js` resalta el disco de destino con `.is-target`.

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
5. Los **roles** (moderación/administración) también se validan en la BD, no en el
   navegador: ocultar el enlace del menú es solo cosmético (ver *1.b Roles y moderación*).

Prueba rápida de RLS: con la anon key y sin sesión,
`GET /rest/v1/albumes?select=*` debe devolver `[]`.

## Relación con el panel Electron

El panel sigue administrando SQL Server, Discogs, MediaFire y Blogger. Este sitio es una
**capa de publicación estática** adicional: puedes seguir sincronizando con Blogger y, además,
ejecutar `npm run site:push` para actualizar GitHub Pages.
