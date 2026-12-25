/* ============================================================
   Configuración global del sitio estático (Old Metal Commander)
   Cambia `modo` a 'supabase' y rellena las credenciales para
   tener usuarios, catálogo y foro reales.

   Motor elegido: Supabase (PostgreSQL + Auth + RLS).
   - La `anonKey` es pública por diseño; la seguridad la dan las
     políticas RLS del archivo `supabase/schema.sql`.
   ============================================================ */
window.OMC_CONFIG = {
    // 'demo'     -> todo en localStorage del navegador (para probar el flujo)
    // 'supabase' -> usuarios/catálogo/foro reales en Supabase (requiere url + anonKey)
    modo: 'supabase',

    sitioNombre: 'Old Metal Commander',

    // Dominio base de la bóveda para resolver rutas /boveda/...
    // (mismo valor que usa generadorPlantillas.js)
    bovedaBase: 'https://avhell.bsite.net',

    // De dónde se lee el catálogo de bandas:
    //   'auto'     -> Supabase si modo === 'supabase', si no el JSON
    //   'json'     -> site/data/bandas.json (público: solo para demo)
    //   'supabase' -> tablas `bandas` + `albumes` (solo usuarios autenticados)
    catalogoFuente: 'auto',

    // Ruta del JSON de catálogo (tools/build-data.js)
    catalogoUrl: 'data/bandas.json',

    // Rellena esto si pones modo: 'supabase'
    // `anonKey` acepta tanto la publishable key (sb_publishable_...) como la
    // anon key clásica (JWT). Es pública por diseño: la seguridad la dan las RLS.
    supabase: {
        url: 'https://fxrlxwgfoemazzmcrbxf.supabase.co',
        anonKey: 'sb_publishable_b1203TyKz4BMGGuXgAk_0A_XzTeQGwe'
    },

    // Redes y enlaces del pie de página (el orden es el que se pinta).
    // Rellena las `url` que quieras y borra/pon en '' las que no uses:
    // las que queden vacías simplemente no se muestran.
    // `id` elige el icono: blogger | youtube | instagram | facebook | x | telegram | apoyo
    redes: [
        { id: 'blogger',   etiqueta: 'Blogger',        url: 'https://black-metalcommander.blogspot.com/' },
        { id: 'youtube',   etiqueta: 'YouTube',        url: '' },
        { id: 'instagram', etiqueta: 'Instagram',      url: '' },
        { id: 'facebook',  etiqueta: 'Facebook',       url: '' },
        { id: 'x',         etiqueta: 'X',              url: '' },
        { id: 'telegram',  etiqueta: 'Telegram',       url: '' },
        { id: 'apoyo',     etiqueta: 'Apoya al culto', url: 'https://black-metalcommander.blogspot.com/p/apoya-al-culto.html' }
    ],

    // Widgets flotantes (portados del blog viejo): chat y reproductor.
    // Pon la url en '' para ocultar el widget correspondiente.
    widgets: {
        chat: 'https://avhell.bsite.net/Chat/chathtml.ashx',
        playlist: 'https://avhell.bsite.net/Reproductor/PlaylistApi.ashx'
    }
};
