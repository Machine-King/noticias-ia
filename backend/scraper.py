"""Pipeline completo: descubrir → extraer → LLM (tema+resumen+categoría+calidad)
→ embedder → guardar → agrupar por historia → juzgar si es útil.

Idempotente por id_url. Pensado para tarea programada de Windows
(`run_scraper.bat`) o GitHub Actions cron.

Uso:
    python scraper.py [--limit N] [--lang en,es] [--no-embed]
"""

from __future__ import annotations

import argparse
import logging
import re
import sys
from calendar import timegm
from datetime import datetime, timedelta, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Iterable

from bs4 import BeautifulSoup

from db import (
    discarded_ids,
    existing_ids,
    finish_run,
    insert_descartado,
    insert_resumen,
    save_judgement,
    start_run,
    unjudged_items,
)
from dedup import group_recent
from embeddings import embed
from extract import detect_language, fetch_article, fetch_feed, fetch_transcript
from judge import judge
from llm import RateLimitExceeded
from llm import process as llm_process
from sources import RSS_FEEDS, YOUTUBE_CHANNELS, youtube_feed_url

# No procesamos noticias más viejas que esto. Filtra archivos antiguos
# y mantiene la home / digest enfocados en lo reciente.
MAX_ITEM_AGE = timedelta(days=7)

# Con menos palabras, lo descargado puede ser un aviso de cookies o un muro
# antibot en vez del artículo: no basta para descartarlo para siempre.
MIN_WORDS_FINAL = 100

# Con menos palabras, lo que trae un feed es un avance y no el artículo entero.
MIN_WORDS_FEED = 300

# Noticias que se juzgan como mucho en cada ejecución, para dejar cuota a los
# resúmenes. Las que no caben esperan a la siguiente.
MAX_JUDGED = 40


def _setup_logging() -> None:
    """Logging a consola y a fichero rotatorio (5 MB × 5 backups).
    Solo se invoca desde main() — no al importar — para que los tests no
    creen archivos de log."""
    logs_dir = Path(__file__).resolve().parent / "logs"
    logs_dir.mkdir(exist_ok=True)

    fmt = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
    )
    # delay=True difiere la apertura del fichero hasta el primer log,
    # evitando crear scraper.log vacío.
    file_h = RotatingFileHandler(
        logs_dir / "scraper.log",
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
        delay=True,
    )
    file_h.setFormatter(fmt)

    console_h = logging.StreamHandler()
    console_h.setFormatter(fmt)

    root = logging.getLogger()
    root.setLevel(logging.INFO)
    # Idempotente: limpia handlers previos.
    root.handlers.clear()
    root.addHandler(file_h)
    root.addHandler(console_h)


log = logging.getLogger("scraper")

YOUTUBE_VIDEO_ID_RE = re.compile(r"(?:v=|/shorts/|/watch\?v=|youtu\.be/)([\w-]{11})")

AI_MENTION_RE = re.compile(
    r"\b(?:ias?|ai|inteligencias? artificial(?:es)?|artificial intelligence"
    r"|machine learning|deep learning|aprendizaje (?:automático|profundo)"
    r"|redes neuronales|llms?|gpt|chatgpt|chatbots?|openai|anthropic|claude"
    r"|gemini|copilot|deepmind|deepseek|mistral|midjourney|hugging face)\b",
    re.IGNORECASE,
)


# ---------- Limpieza ----------

def clean_text(text: str) -> str:
    if not text:
        return ""
    text = BeautifulSoup(text, "html.parser").get_text(" ")
    text = re.sub(r"http\S+", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def mentions_ai(title: str, text: str) -> bool:
    """Primer filtro de tema, sin coste: si ni el título ni el texto nombran
    la IA, no va de IA y nos ahorramos la llamada al LLM.

    Solo descarta lo evidente. Que la mencione no basta para publicarlo:
    eso lo decide el LLM con el campo `relevante`.
    """
    return bool(AI_MENTION_RE.search(f"{title} {text}"))


# ---------- Descubrimiento ----------

def parse_published(entry) -> str | None:
    now = datetime.now(tz=timezone.utc)
    for field in ("published_parsed", "updated_parsed"):
        value = getattr(entry, field, None) or entry.get(field)
        if not value:
            continue
        try:
            dt = datetime.fromtimestamp(timegm(value), tz=timezone.utc)
        except Exception:
            continue
        if dt > now + timedelta(days=7) or dt < now - timedelta(days=365 * 10):
            continue
        return dt.isoformat()
    return None


def is_recent(published_iso: str | None) -> bool:
    """True si el item es de los últimos MAX_ITEM_AGE días.

    Si no hay fecha (algunos feeds RSS no la traen), incluimos por
    defecto: el feed solo expone novedades, así que asumimos reciente.
    """
    if not published_iso:
        return True
    try:
        dt = datetime.fromisoformat(published_iso.replace("Z", "+00:00"))
    except Exception:
        return True
    return datetime.now(tz=timezone.utc) - dt <= MAX_ITEM_AGE


def find_image(entry) -> str | None:
    media = entry.get("media_content") or entry.get("media_thumbnail")
    if media and isinstance(media, list) and media[0].get("url"):
        return media[0]["url"]
    if entry.get("links"):
        for link in entry["links"]:
            if link.get("type", "").startswith("image/") and link.get("href"):
                return link["href"]
    return None


def feed_article(entry) -> str:
    """Texto del artículo, si el feed lo trae entero."""
    text = clean_text((entry.get("content") or [{}])[0].get("value"))
    return text if len(text.split()) >= MIN_WORDS_FEED else ""


def discover_news(feed: dict) -> Iterable[dict]:
    tags = set(feed.get("tags", ()))
    for entry in fetch_feed(feed["url"]).entries:
        url = entry.get("link")
        title = entry.get("title")
        if not url or not title:
            continue
        if tags and tags.isdisjoint(t.get("term") for t in entry.get("tags", [])):
            continue
        published_at = parse_published(entry)
        if not is_recent(published_at):
            continue
        yield {
            "tipo": "noticia",
            "id_url": url,
            "url_canonica": url,
            "titulo": title.strip(),
            "fuente": feed["name"],
            "autor": entry.get("author"),
            "imagen_url": find_image(entry),
            "published_at": published_at,
            "_feed_text": feed_article(entry),
        }


def discover_videos(channel: dict) -> Iterable[dict]:
    for entry in fetch_feed(youtube_feed_url(channel["channel_id"])).entries:
        link = entry.get("link") or ""
        match = YOUTUBE_VIDEO_ID_RE.search(link)
        if not match:
            continue
        video_id = match.group(1)
        published_at = parse_published(entry)
        if not is_recent(published_at):
            continue
        thumb = None
        if entry.get("media_thumbnail"):
            thumb = entry["media_thumbnail"][0].get("url")
        # entry.summary trae la descripción que el creador escribe en YouTube.
        # La usamos como fallback cuando la transcripción no se puede
        # extraer (típicamente por bloqueo de IP en cloud providers).
        description = (entry.get("summary") or entry.get("description") or "").strip()
        yield {
            "tipo": "video",
            "id_url": f"https://www.youtube.com/watch?v={video_id}",
            "url_canonica": link,
            "titulo": entry.get("title", "").strip(),
            "fuente": channel["name"],
            "autor": entry.get("author"),
            "imagen_url": thumb or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
            "published_at": published_at,
            "_video_id": video_id,
            "_description": description,
        }


# ---------- Pipeline ----------

DISCARD_LABELS = {"tema": "No va de IA", "calidad": "Calidad baja"}


class Pipeline:
    """Encapsula los pasos del pipeline y el lazy-loading de modelos."""

    def __init__(
        self,
        allowed_langs: set[str] | None,
        do_embed: bool,
        remember: bool = True,
    ):
        self.allowed_langs = allowed_langs
        self.do_embed = do_embed
        self.remember = remember  # False si la tabla `descartados` no responde
        self.off_topic = 0  # descartados por no ir de IA
        self.failures = 0  # sin publicar por un fallo, no por su contenido

    def _discard(self, item: dict, motivo: str, final: bool) -> bool:
        """Descarta un item. Si el veredicto es definitivo, lo recuerda para
        no repetir la evaluación, y su coste, en cada ejecución."""
        if motivo == "tema":
            self.off_topic += 1
        log.info("%s, skip: %s", DISCARD_LABELS[motivo], item["id_url"])
        if final and self.remember:
            insert_descartado(item["id_url"], motivo)
        return False

    def process(self, item: dict) -> bool:
        video_id = item.pop("_video_id", None)
        description = item.pop("_description", "") or ""
        feed_text = item.pop("_feed_text", "")
        only_description = False
        try:
            if item["tipo"] == "noticia":
                raw, og_image = fetch_article(item["id_url"])
                # Hay medios que cierran su web a los robots, pero publican el
                # artículo entero en el feed.
                raw = raw or feed_text
                if not item.get("imagen_url") and og_image:
                    item["imagen_url"] = og_image
            else:
                raw = fetch_transcript(video_id) if video_id else ""
                # Si la transcripción falla (ej. YouTube bloquea la IP del
                # runner cloud), caemos a la descripción del feed RSS.
                # Información más superficial pero mejor que skipear.
                if not raw and description:
                    log.info("Sin transcript, usando descripción del feed: %s",
                             item["id_url"])
                    raw = description
                    only_description = True

            cleaned = clean_text(raw)
            words = len(cleaned.split())
            if words < 30:
                log.info("Texto demasiado corto, skip: %s", item["id_url"])
                return False

            # Un descarte solo es definitivo si se juzgó el texto completo. Con
            # la descripción de un video no basta: la transcripción que YouTube
            # bloquea hoy puede estar disponible en la próxima ejecución.
            final = not only_description and words >= MIN_WORDS_FINAL

            if not mentions_ai(item["titulo"], cleaned):
                return self._discard(item, "tema", final)

            lang = detect_language(cleaned)
            item["lang"] = lang
            if self.allowed_langs and lang and lang not in self.allowed_langs:
                log.info("Idioma no permitido (%s), skip: %s", lang, item["id_url"])
                return False

            # Una sola llamada a Groq: tema + resumen + categoría + calidad
            llm_out = llm_process(
                item["titulo"], item["fuente"], cleaned, lang,
                item.get("published_at"), es_video=item["tipo"] == "video",
            )
            if llm_out["fallo"]:
                log.warning("Fallo del LLM, se reintentará: %s", item["id_url"])
                self.failures += 1
                return False
            if not llm_out["relevante"]:
                return self._discard(item, "tema", final)
            if llm_out["quality"] == "baja" or not llm_out["resumen"]:
                return self._discard(item, "calidad", final)

            item["titulo"] = llm_out["titulo"] or item["titulo"]
            item["resumen"] = llm_out["resumen"]
            item["categoria"] = llm_out["categoria"]
            item["needs_review"] = llm_out["needs_review"]
            item["texto_original"] = cleaned[:50_000]

            if self.do_embed:
                seed = f"{item['titulo']}. {llm_out['resumen']}"
                vec = embed(seed)
                if vec is not None:
                    item["embedding"] = vec

            ok = insert_resumen(item)
            if ok:
                badge = " [⚠ review]" if item.get("needs_review") else ""
                log.info("✓ %s [%s] | %s%s",
                         item["fuente"], item["categoria"], item["titulo"][:60], badge)
            else:
                self.failures += 1
            return ok
        except RateLimitExceeded:
            # Propagamos: el run debe abortar. NO log.exception porque ya
            # lo loguea llm.py al detectarlo, y el caller lo registra.
            raise
        except Exception:
            log.exception("Fallo procesando %s", item.get("id_url"))
            self.failures += 1
            return False


def group_stories() -> str | None:
    """Junta las noticias recientes que cuentan lo mismo. Devuelve una nota si no
    puede: ya están publicadas y se reintenta en la siguiente ejecución."""
    try:
        group_recent()
    except Exception:
        log.exception("Agrupación interrumpida")
        return "sin agrupar"
    return None


def judge_pending() -> str | None:
    """Juzga si son útiles las noticias recientes sin veredicto: las de esta
    ejecución y las que quedaron pendientes. Devuelve una nota si falta alguna.

    Eso no es un fallo: ya están publicadas y se reintenta en la siguiente.
    """
    since = datetime.now(tz=timezone.utc) - MAX_ITEM_AGE
    items = unjudged_items(since.isoformat(), MAX_JUDGED)
    if items is None:
        return "sin control de utilidad"

    judged, useful = 0, 0
    try:
        for item_id, verdict in judge(items):
            if save_judgement(item_id, verdict):
                judged += 1
                useful += verdict["utilidad"] == "util"
    except Exception:
        log.exception("Control de utilidad interrumpido")

    pending = len(items) - judged
    log.info("Utilidad: %d juzgadas, %d útiles, %d pendientes", judged, useful, pending)
    return f"sin juzgar: {pending}" if pending else None


def run(
    limit_per_source: int | None = None,
    allowed_langs: set[str] | None = None,
    do_embed: bool = True,
    only: str = "all",
) -> dict:
    """Ejecuta el pipeline. Devuelve las estadísticas y `ok`, que es False si
    la ejecución ha fallado."""
    run_id = start_run()

    sources = []
    if only in ("all", "news"):
        sources += [(discover_news, feed) for feed in RSS_FEEDS]
    if only in ("all", "videos"):
        sources += [(discover_videos, channel) for channel in YOUTUBE_CHANNELS]

    candidates: list[dict] = []
    unread: list[str] = []
    for discover, source in sources:
        log.info("Leyendo fuente: %s", source["name"])
        try:
            items = list(discover(source))
        except Exception as e:
            # Una fuente caída no impide publicar las demás.
            log.warning("No se pudo leer %s: %s", source["name"], e)
            unread.append(source["name"])
            continue
        if limit_per_source:
            items = items[:limit_per_source]
        candidates.extend(items)

    log.info("Candidatos descubiertos: %d", len(candidates))

    ids = [c["id_url"] for c in candidates]
    already = existing_ids(ids)
    discarded = discarded_ids(ids)
    remember = discarded is not None
    skip = already | (discarded or set())
    nuevos = [c for c in candidates if c["id_url"] not in skip]
    log.info(
        "Ya en BD: %d | Descartados antes: %d | Nuevos a procesar: %d",
        len(already), len(discarded or ()), len(nuevos),
    )

    pipe = Pipeline(
        allowed_langs=allowed_langs, do_embed=do_embed, remember=remember
    )

    insertados, errores = 0, 0
    aborted_note: str | None = None
    for item in nuevos:
        try:
            if pipe.process(item):
                insertados += 1
            else:
                errores += 1
        except RateLimitExceeded as e:
            log.warning(
                "Todos los modelos de Groq saturados (sugiere %.0fs). "
                "Abortando el run; el siguiente cron retomará.",
                e.wait_secs,
            )
            aborted_note = (
                f"abortado por rate limit Groq (sugiere {e.wait_secs:.0f}s)"
            )
            break

    group_note = group_stories() if do_embed else None
    judge_note = judge_pending()

    stats = {
        "candidates": len(candidates),
        "nuevos": len(nuevos),
        "insertados": insertados,
        # Descartar por tema es lo esperado, no un error: va en `notas`.
        "errores": errores - pipe.off_topic,
    }
    log.info("=== %s | fuera de tema: %d ===", stats, pipe.off_topic)
    notas = [f"fuera de tema: {pipe.off_topic}"] if pipe.off_topic else []
    if pipe.failures:
        notas.append(f"fallos: {pipe.failures}")
    if unread:
        notas.append(f"sin leer: {', '.join(unread)}")
    if not remember:
        notas.append("sin memoria de descartados")
    for note in (group_note, judge_note):
        if note:
            notas.append(note)
    if aborted_note:
        notas.append(aborted_note)
    if notas:
        stats["notas"] = "; ".join(notas)
    if run_id:
        finish_run(run_id, **stats)

    # Un fallo suelto es normal: queda en `notas` y se reintenta en la próxima
    # ejecución. Esta solo falla si se corta o si no publica nada por los fallos.
    ok = not aborted_note and (
        insertados > 0 or not (pipe.failures or len(unread) == len(sources))
    )
    if not ok:
        log.error("Ejecución fallida: %s", stats.get("notas"))
    return {**stats, "ok": ok}


def main() -> int:
    """Devuelve el código de salida: con un 1, GitHub Actions y la tarea de
    Windows marcan la ejecución como fallida."""
    _setup_logging()
    parser = argparse.ArgumentParser(description="Scraper de noticias IA generativa")
    parser.add_argument("--limit", type=int, default=None,
                        help="Máximo de items por fuente (útil para pruebas).")
    parser.add_argument("--lang", default="all",
                        help='Idiomas permitidos separados por coma. '
                             '"all" para no filtrar (default).')
    parser.add_argument("--no-embed", action="store_true",
                        help="Desactivar embeddings y dedup (más rápido).")
    parser.add_argument("--only", choices=["all", "news", "videos"], default="all",
                        help="Procesar solo noticias o solo videos. "
                             "Útil porque YouTube bloquea las IPs de "
                             "GitHub Actions: usa --only=news ahí y "
                             "--only=videos en local.")
    args = parser.parse_args()

    if args.lang.strip().lower() == "all":
        langs = None
    else:
        langs = {x.strip() for x in args.lang.split(",") if x.strip()}

    try:
        stats = run(
            limit_per_source=args.limit,
            allowed_langs=langs,
            do_embed=not args.no_embed,
            only=args.only,
        )
    except Exception:
        # Sin esto, el motivo no llegaría a scraper.log.
        log.exception("Ejecución interrumpida")
        return 1
    return 0 if stats["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
