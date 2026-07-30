# Hidrozono · Monitoreo de agua con IA (UAM)

Prototipo del **Programa Hidrozono** — equipo **Redes Aneuronales**, Rally de IA.
PWA (instalable en el celular) que:

- **Detecta anomalías** de agua por zona del campus (flujo continuo nocturno, tendencia ascendente, picos) con análisis sobre los datos de los sensores IoT.
- **Entrena a los estudiantes**: ante cada anomalía, el estudiante propone un plan de acción y un **tutor de IA (Groq)** lo evalúa — si es bueno lo refina, si no lo corrige y lo guía.
- **Agenda mantenimiento preventivo** a partir de datos históricos (tendencia, tiempo desde la última revisión, fallas previas).
- Genera el **reporte semanal** para Mantenimiento y una **vista de evaluación** para el profesor a cargo.

Cambia de vista (Estudiante / Mantenimiento / Profesor) con el selector de arriba.

## Publicar en GitHub Pages
1. Sube **todos** estos archivos a la raíz del repo.
2. Settings → Pages → Deploy from a branch → `main` / `/(root)` → Save.
3. Tu sitio: `https://<usuario>.github.io/<repo>/`

## Tutor de IA en vivo (Groq) — importante
La app **funciona sin key** (modo demo con evaluación local). Para el tutor en vivo:
1. Crea una key en **https://console.groq.com/keys**.
2. En la vista *Estudiante*, pégala en el campo y toca **Usar key**.
3. La key se guarda **solo en tu navegador** (sessionStorage) durante la sesión.

⚠️ **Nunca escribas la key dentro del código ni la subas a GitHub.** El repo es público: cualquiera la vería y sería usada a tu nombre. Si alguna vez se te expone una key, **regenérala** en la consola de Groq.

Para producción (key oculta del lado del servidor), usa un pequeño proxy gratis (Vercel/Netlify Functions) que llame a Groq; la app apuntaría a ese endpoint en vez de a Groq directo.

## Archivos
- `index.html` — interfaz y vistas
- `css/styles.css` — diseño (paleta agua)
- `js/data.js` — datos simulados de los sensores
- `js/app.js` — detección de anomalías, tutor, mantenimiento, reporte, evaluación
- `manifest.json`, `sw.js`, `icons/` — soporte PWA (instalable/offline)

Datos simulados con fines de demostración.
