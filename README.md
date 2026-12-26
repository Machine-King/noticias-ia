# Noticias IA

Web que scrapea, resume, **categoriza** y **agrupa por historia** noticias y videos sobre IA generativa. Newsletter semanal por email opcional.

## Stack

| Capa | Tecnología |
|------|-----------|
| Scraping | `feedparser` (RSS), `trafilatura` (artículos), `youtube-transcript-api` |
| Idioma | `langdetect` |
| Tema + resumen + categoría + calidad | **Groq** (GPT-OSS 120B), una sola llamada por item |
| Embeddings | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (dim 384, local) |
| BD | Supabase Postgres + **pgvector** |
| Frontend | Next.js 14 (App Router, RSC) + Tailwind + `@xenova/transformers` (búsqueda semántica) |
| Email | Buttondown: lista, confirmación, envío y baja (digest semanal vía Vercel Cron) |
| Scheduler | Tarea programada de Windows o GitHub Actions |
| CI | GitHub Actions (healthcheck semanal) |

## Estructura

```
noticias-ia/
├── backend/                 # Pipeline Python
│   ├── scraper.py           # Orquestador
│   ├── extract.py           # trafilatura + transcript + langdetect
│   ├── llm.py               # Groq: resumen + categoría + calidad (1 call)
│   ├── judge.py             # Groq: ¿le sirve a quien trabaja con IA?
│   ├── votos.json           # 100 noticias marcadas a mano: el criterio de judge.py
│   ├── embeddings.py        # sentence-transformers (local, ligero)
│   ├── dedup.py             # junta las noticias que cuentan lo mismo
│   ├── db.py                # cliente Supabase + scraper_runs + descartados
│   ├── sources.py           # RSS + canales YouTube
│   ├── healthcheck.py       # valida que todas las fuentes responden
│   ├── tests/               # tests unitarios
│   └── run_scraper.bat
├── frontend/                # Next.js
│   ├── app/
│   │   ├── page.tsx         # home con filtros + clusters + búsqueda híbrida
│   │   ├── noticia/[id]/    # detalle, OG, "otras fuentes" del cluster
│   │   ├── como-funciona/   # fuentes, resúmenes, agrupación y atajos
│   │   ├── suscribirse/     # form newsletter
│   │   ├── privacidad/      # qué datos se guardan y para qué
│   │   ├── api/
│   │   │   ├── subscribe/   # POST suscripción
│   │   │   ├── digest/      # cron semanal de la newsletter
│   │   │   └── cleanup/     # cron diario que borra las bajas y las altas sin confirmar
│   │   ├── feed.xml/        # RSS propio
│   │   ├── sitemap.ts
│   │   └── robots.ts
│   ├── components/
│   ├── lib/
│   │   ├── queries.ts       # consultas a Supabase
│   │   ├── noticias.ts      # tipos y nombres, sin cargar Supabase
│   │   ├── busqueda.ts      # marca lo buscado en los textos
│   │   ├── semantic.ts      # @xenova/transformers server-side
│   │   ├── readState.ts     # localStorage "ya leído"
│   │   ├── format.ts        # fechas relativas
│   │   ├── buttondown.ts    # API de la newsletter
│   │   ├── site.ts          # responsable y contacto para /privacidad
│   │   └── supabase.ts
│   └── vercel.json          # horario de los dos crons
├── supabase/schema.sql      # tablas, índices, pgvector, RPC, RLS
└── .github/workflows/       # healthcheck diario
```

## Pipeline

```
[Scheduler]
   └─> scraper.py
        ├─ feedparser                 # 17 RSS + 4 canales YT, para quien trabaja con IA
        ├─ Supabase: filter id_url ya en BD o en `descartados`
        ├─ for cada nuevo:
        │   ├─ trafilatura / transcript
        │   ├─ skip si no menciona la IA (sin gastar LLM)
        │   ├─ langdetect             → metadata
        │   ├─ Groq (GPT-OSS 120B)  → relevante + resumen + categoria + quality + needs_review
        │   │                            (en una sola llamada con JSON estructurado)
        │   ├─ skip si relevante=false o quality=baja
        │   │                            (los skips definitivos van a `descartados`)
        │   ├─ MiniLM local           → embedding (384)
        │   └─ insert
        ├─ agrupar la última semana   # mismo tema y mismos nombres → cluster_id
        ├─ Groq: ¿es útil?            # lo que aún no tiene nota, hasta 40 por ejecución
        │   └─ votos + titular y arranque → nota de dos modelos → utilidad
        └─ Supabase: scraper_runs (stats)

[Web] lee Supabase en cada visita; sitemap cada hora, /como-funciona cada día
[Vercel Cron lunes 09:00 UTC] /api/digest → Buttondown → suscriptores
[Vercel Cron diario 04:00 UTC] /api/cleanup → borra de Buttondown a quien lleva un mes sin confirmar o de baja
[GitHub Actions lunes 08:00 UTC] healthcheck → issue si falla
```

---

## Setup

### 1. Supabase

1. Crear proyecto en https://supabase.com.
2. SQL Editor → pegar [`supabase/schema.sql`](supabase/schema.sql) y ejecutar. Es idempotente: vuelve a ejecutarlo cuando el esquema cambie.
3. Project Settings → API:
   - **Project URL** y **anon key** → `frontend/.env.local`
   - **service_role key** → `backend/.env` y los secretos de GitHub Actions

### 2. Backend

> **Importante**: usar **Python 3.11 o 3.12**. Python 3.14 (lanzado oct-2025)
> aún no tiene wheels precompiladas para `torch`/`youtube-transcript-api`/etc.
> Si tienes 3.14, instala 3.11 desde https://www.python.org/downloads/release/python-31110/
> y crea el venv apuntando a ese binario explícitamente.

```bash
cd backend
# Crear venv con Python 3.11 (NO uses python.exe sin más si tu default es 3.14):
"C:\Python311\python.exe" -m venv ../.venv         # Windows con 3.11 instalado en C:\Python311
# o
py -3.11 -m venv ../.venv                          # con el launcher py
../.venv/Scripts/activate                           # Windows
pip install -r requirements.txt
cp .env.example .env                                # rellenar SUPABASE_URL, SUPABASE_SERVICE_KEY y GROQ_API_KEY
python healthcheck.py                               # valida fuentes (no necesita BD)
python scraper.py --limit 1                         # prueba en seco
```

**Asegúrate de activar el venv** antes de cada `pip install` o `python`.
Si abres una terminal nueva, el venv NO se activa solo. En Windows:
```
.venv\Scripts\activate
```
El prompt cambiará a `(.venv) C:\...>`. Si no aparece `(.venv)`, estás usando el Python global.

**Modelos descargados** (primera vez, ~470 MB en `~/.cache/huggingface`):
- `paraphrase-multilingual-MiniLM-L12-v2` (embeddings, local)

El resumen y la categorización se hacen vía **API de Groq** (free tier
suficiente para volumen normal — GPT-OSS 120B: 30 reqs/min, 1.000
requests/día y 200.000 tokens/día).

**Tiempos**:
- Por artículo: **3-5 s** (1 llamada API + 0.1 s embedding local)
- Total para 30-60 items nuevos: **3-5 min**

**Flags útiles**:
```bash
python scraper.py --limit 2                        # 2 items por fuente (pruebas)
python scraper.py --lang en,es                     # solo inglés y español
python scraper.py --lang all                       # cualquier idioma (default)
python scraper.py --no-embed                       # sin búsqueda semántica ni agrupación
```

**Free tier de Groq**: 30 reqs/min, 1.000 reqs/día, 8.000 tokens/min y
200.000 tokens/día **por modelo** en `openai/gpt-oss-120b`. Si un modelo
agota su cuota o falla, la cascada prueba el bucket independiente de
`openai/gpt-oss-20b` y `qwen/qwen3.8-27b`. También puedes cambiar el
modelo principal vía `GROQ_MODEL=openai/gpt-oss-20b` en el `.env` (más
rápido y barato) o pasar al plan de pago de Groq (GPT-OSS 120B cuesta
~$0,15/M tokens de entrada y ~$0,60/M de salida).

### 3. Scheduling — setup híbrido recomendado

**YouTube bloquea las IPs de cloud providers** (Azure, AWS, GCP). GitHub
Actions corre en Azure, así que las transcripciones de videos fallan ahí.
Workaround: **noticias en Actions, videos en local**.

#### A) GitHub Actions → solo noticias (cron 3h)

1. GitHub → repo → **Settings** → **Secrets and variables** → **Actions**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `GROQ_API_KEY`
   - `SITE_URL` (para enviar el digest a mano si falla el cron de Vercel)
   - `CRON_SECRET` (idem)
2. El workflow [`scraper.yml`](.github/workflows/scraper.yml) corre `python scraper.py --only=news` cada 3h, aunque GitHub puede retrasarlo o saltarse alguna.
3. Lanzar a mano la primera vez: Actions → "Scraper de noticias" → Run workflow.

#### B) Tarea programada Windows → solo videos

`backend/run_scraper.bat` corre `python scraper.py --only=videos`. Tu IP residencial suele funcionar mejor que las de cloud; si YouTube la bloquea, el scraper reintenta con yt-dlp y, si hace falta, cookies del navegador.

Programador de tareas → Crear tarea básica:
- Desencadenador: cada 12-24 h (los canales de YouTube no suben más rápido).
- Acción: `backend\run_scraper.bat`, "Iniciar en" `backend\`.
- Logs rotativos en `backend/logs/scraper.log` (5 MB × 5 backups).

Si tu PC está apagado, los videos no entran ese día. Aceptable para un proyecto personal: el día siguiente al encender entran todos los pendientes.

#### Si la transcripción falla en local también

El scraper tiene dos fallbacks: si `youtube-transcript-api` falla (`IpBlocked`, `RequestBlocked`, token PO o vídeo sin subs), reintenta con **yt-dlp**; si tampoco hay subtítulos, usa la **descripción del feed RSS** del video. Información más superficial pero el item se guarda igualmente.

Si ves `403 Access denied` o `IpBlocked` (algunos ISPs y casi todas las VPN están bloqueados por YouTube), prueba **sin VPN** y, si persiste, exporta las cookies de tu navegador en `backend/.env`:

```bash
YT_COOKIES_FROM_BROWSER=chrome   # o edge, firefox, "firefox:perfil"
# Alternativa: cookies exportadas en formato Netscape
# YT_COOKIES_FILE=C:\ruta\a\cookies.txt
```

Cierra Chrome/Edge antes de lanzar el scraper si yt-dlp no puede leer su base de cookies en Windows. Tras actualizar el repo, ejecuta `pip install -r requirements.txt` para instalar `yt-dlp`.

### 4. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev     # http://localhost:3000
```

### 5. Deploy en Vercel

1. Sube el repo a GitHub.
2. Vercel → New Project → importar repo, Root Directory `frontend`.
3. Environment Variables (todas):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (tu dominio)
   - `BUTTONDOWN_API_KEY` (newsletter: crea una cuenta en https://buttondown.com, pon el idioma en español en los ajustes y copia la clave de API → Keys)
   - `CRON_SECRET` (cualquier string aleatorio largo)
4. Deploy. Vercel detecta `vercel.json` y arma los dos crons.

---

## Funcionalidades

- **Filtro de tema**: solo se publica lo que trata de IA. Lo que ni la menciona se descarta sin coste; en el resto decide el LLM (`relevante`, criterio en `SYSTEM_PROMPT` de `llm.py`). Los descartes se cuentan en `scraper_runs.notas`, no como errores.
- **Memoria de descartados**: lo rechazado tras leer el texto completo se guarda en la tabla `descartados` y no se vuelve a evaluar. Los fallos de Groq, los videos sin transcripción y las páginas casi vacías no se guardan: se reintentan. Si cambias el criterio del filtro, vacía la tabla con `delete from public.descartados;`.
- **Control de utilidad**: cada noticia queda como `util`, `contexto` o `ruido` para quien trabaja con IA. El criterio son las 100 noticias marcadas a mano de `backend/votos.json`: dos modelos las leen como ejemplo y predicen si la nueva serviría (`judge.py`). Medido con votos que no habían visto, eran útiles 24 de las 25 con 90 o más de nota, pero también 5 de las 17 con menos de 50: vale para elegir lo que va arriba, no para esconder el resto. Si cambias los votos, vuelve a juzgar la última semana con `update public.resumenes set juicio = null where created_at > now() - interval '7 days';`.
- **Categorización automática**: producto, investigación, regulación, negocios, tutorial, opinión.
- **Titulares en español**: los de otros idiomas se traducen, y los de los videos los escribe el modelo a partir de lo que cuentan, porque en YouTube suelen ser ganchos o publicidad. Van en la misma llamada que el resumen (`SPANISH_TITLE` y `VIDEO_TITLE` en `llm.py`).
- **Agrupación por historia**: cuando varios medios cuentan la misma noticia, la home muestra solo la más reciente, con el nombre de los demás, y el detalle enlaza a cada uno. Al final de cada ejecución se comparan los textos de la última semana por tema (embeddings) y por las palabras que comparten (`dedup.py`). En dos semanas agrupadas a mano, junta 150 de las 166 parejas que cuentan lo mismo y se equivoca en 8.
- **Portada**: abre con hasta cinco historias útiles de las últimas 48 h, una por tema y sin opinión. La primera, en grande, es la que más medios han contado, si no viene de días atrás; si no hay ninguna así, la más reciente. Si no hay ninguna útil, abre la más contada de todas.
- **Lo útil**: en la lista llevan la marca «Útil» las historias con algún texto `util` que no sea de opinión, y el filtro «Lo útil» (`?util=1`) deja solo esas. Lo anterior a mediados de diciembre de 2026 no está juzgado, así que no la lleva. La regla está en `SOLO_UTILES` (`queries.ts`) y en `p_util` (`schema.sql`).
- **Fotos**: las reduce Vercel, gratis hasta 5.000 copias al mes. Para no pasarse, cada foto se pide como mucho en dos tamaños, la copia dura 31 días y las noticias de más de 30 días salen sin foto. Si aun así se acaban, el navegador pide la original al medio (`CoverImage.tsx`).
- **Búsqueda híbrida**: primero, los textos con todas las palabras, en cualquier orden y sin mirar tildes; si no hay ninguno, los más parecidos por tema vía pgvector.
- **Estado "ya leído"**: localStorage; en la lista, los titulares leídos salen en gris y con «Leído». A quien vuelve en menos de cuatro días le dice cuántas historias son nuevas desde su última visita, con un enlace a la línea donde acaban.
- **Atajos de teclado**: `/` busca y `j`/`k` pasan de noticia. Se apagan en `/como-funciona`.
- **Validación**: detecta resúmenes con entidades inventadas (`needs_review`).
- **Newsletter semanal**: hasta diez historias útiles de la semana, primero las que más medios han contado. Si hay menos de tres útiles, entran también las demás. Form de suscripción + cron de Vercel + envío con Buttondown, que no exige un dominio propio y es gratis hasta 100 suscriptores. La lista se ve allí.
- **Privacidad**: `/privacidad` explica qué se guarda de los suscriptores y de las visitas. El responsable y su correo están en `frontend/lib/site.ts`. El contador de visitas no recibe lo que se busca (`VisitCounter.tsx`). A quien lleva un mes sin confirmar el alta o dado de baja se le borra del todo (`/api/cleanup`); si alguien lo pide antes, sigue [estos pasos](#borrar-a-un-suscriptor). Para que funcione, la limpieza automática de Buttondown (Settings → Subscribing) tiene que seguir apagada: quita a la gente de la lista, pero guarda sus datos en una ficha oculta.
- **RSS propio**: `/feed.xml`, con las 40 últimas historias.
- **Sitemap dinámico**: SEO automático.
- **Open Graph por noticia**: cuando compartes un link, se ve bonito.
- **Healthcheck en CI**: GitHub Actions abre issue si una fuente cae.
- **Observabilidad**: tabla `scraper_runs` con candidatos / nuevos / insertados / errores por corrida.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest tests/
```

## Editar fuentes

Editas [`backend/sources.py`](backend/sources.py). Una fuente puede estar en otro idioma: el título y el resumen se publican en español. Si solo interesa una parte del feed, `tags` deja pasar las noticias con alguna de esas etiquetas.

Para añadir un canal de YouTube:
1. Abre el canal en el navegador.
2. Ctrl+U → Ctrl+F → buscar `"channelId":"UC...` o `"externalId"`.
3. Pega ese `UC...` en `channel_id`.
4. `python healthcheck.py` para validar.

## Borrar a un suscriptor

Es para quien escribe pidiendo que se le borre ya. No lo quites en el panel de Buttondown: desaparece de la lista, pero [queda una ficha oculta](https://docs.buttondown.com/deleting-and-recovering-data) con sus datos. Para borrarlo del todo, como promete `/privacidad`, hay que usar su API. En PowerShell, con la clave de Buttondown (API → Keys):

```powershell
& {
  $ErrorActionPreference = "Stop"
  $clave = Read-Host "Clave de Buttondown"
  $correo = (Read-Host "Correo que hay que borrar").Trim()
  $cabeceras = @{ Authorization = "Token $clave"; "X-API-Version" = "2026-11-10" }
  $url = "https://api.buttondown.com/v1/subscribers"
  do {
    $pagina = Invoke-RestMethod $url -Headers $cabeceras
    $ficha = $pagina.results | Where-Object email_address -eq $correo
    $url = $pagina.next
  } while ($url -and -not $ficha)
  if (-not $ficha) { return "Ese correo no está en la lista." }
  Invoke-RestMethod "https://api.buttondown.com/v1/subscribers/$($ficha.id)" -Method Delete -Headers $cabeceras
  "Borrado."
}
```

Cuando pone «Borrado.», ya no está en la lista y no se puede deshacer. En las copias de seguridad de Buttondown sigue hasta dos días más.

Buttondown también [guarda un mes cada petición](https://docs.buttondown.com/api-api-requests-retrieve) que recibe su API, con lo que se le manda. Por eso el comando busca a la persona en la lista en vez de dar su correo, que quedaría apuntado otra vez. El registro de su alta, con el correo y la IP, desaparece al mes de apuntarse.
