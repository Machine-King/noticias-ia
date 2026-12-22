"""Extracción de texto desde URLs y vídeos. Usa trafilatura para artículos
(más mantenido y robusto que newspaper3k) y youtube-transcript-api para vídeos.

Si YouTube bloquea las transcripciones por IP (IpBlocked/RequestBlocked,
habitual con VPN o según el ISP), se reintenta con yt-dlp, que usa la API
interna del reproductor.

Además de texto, extrae la mejor imagen disponible del HTML (og:image,
twitter:image, primer <img> grande del cuerpo) — los feeds RSS no siempre
traen imagen y muchas noticias quedan sin portada.
"""

from __future__ import annotations

import io
import json
import logging
import os
import re
from http.cookiejar import MozillaCookieJar
from typing import Optional
from urllib.parse import urljoin

import feedparser
import requests
import trafilatura
from bs4 import BeautifulSoup
from youtube_transcript_api import (
    IpBlocked,
    NoTranscriptFound,
    PoTokenRequired,
    RequestBlocked,
    TranscriptsDisabled,
    VideoUnavailable,
    YouTubeTranscriptApi,
)

log = logging.getLogger(__name__)

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)
REQUEST_TIMEOUT = 15

TRANSCRIPT_LANGS = ["es", "es-ES", "es-419", "en", "en-US", "en-GB"]
# yt-dlp marca la pista original como "*-orig"; youtube-transcript-api no.
YTDLP_LANGS = [
    "es-orig", "es", "es-ES", "es-419",
    "en-orig", "en", "en-US", "en-GB",
]

# Patrones a evitar al buscar imagen del cuerpo: logos, sprites, píxeles
# de tracking, GIFs animados que no son foto, etc.
_BAD_IMG_PATTERNS = (
    "logo", "sprite", "1x1", "pixel", "spacer",
    "blank.gif", "transparent",
)

_yt_api = YouTubeTranscriptApi()


def fetch_feed(url: str) -> feedparser.FeedParserDict:
    """Descarga y parsea un feed RSS. Lanza una excepción si no trae entradas.

    No usamos feedparser.parse(url) porque descarga sin límite de tiempo: un
    servidor que no responde dejaría colgada la ejecución entera.
    """
    r = requests.get(
        url,
        headers={"User-Agent": feedparser.USER_AGENT},
        timeout=REQUEST_TIMEOUT,
    )
    r.raise_for_status()
    parsed = feedparser.parse(
        io.BytesIO(r.content),
        # De aquí saca la codificación y la base de los enlaces relativos.
        response_headers={
            "content-type": r.headers.get("Content-Type", ""),
            "content-location": r.url,
        },
    )
    if not parsed.entries:
        motivo = parsed.get("bozo_exception") or "sin entradas"
        raise ValueError(f"feed vacío o inválido ({motivo})")
    return parsed


def fetch_article(url: str) -> tuple[str, Optional[str]]:
    """Descarga un artículo y devuelve (texto, og_image).

    Si falla la descarga o trafilatura no extrae nada, devuelve ("", None).
    Si la descarga va pero no encuentra imagen, devuelve (texto, None).
    """
    try:
        r = requests.get(url, headers={"User-Agent": UA}, timeout=REQUEST_TIMEOUT)
        if r.status_code != 200 or not r.text:
            log.warning("HTTP %s en %s", r.status_code, url)
            return "", None

        text = trafilatura.extract(
            r.text,
            include_comments=False,
            include_tables=False,
            no_fallback=False,
            url=url,
        ) or ""

        og_image = _extract_og_image(r.text, url)
        return text, og_image
    except Exception:
        log.exception("Error descargando %s", url)
        return "", None


def fetch_article_text(url: str) -> str:
    """Wrapper retrocompatible que solo devuelve el texto."""
    text, _ = fetch_article(url)
    return text


def _extract_og_image(html: str, base_url: str) -> Optional[str]:
    """Busca la mejor imagen disponible en el HTML.

    Orden de preferencia:
    1. <meta property="og:image"> (estándar Open Graph)
    2. <meta property="og:image:secure_url">
    3. <meta name="twitter:image"> (Twitter Cards)
    4. Primera <img> del cuerpo que no sea claramente un logo/pixel
    """
    try:
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return None

    # 1-3: meta tags de social previews
    candidates = [
        ("meta", {"property": "og:image"}),
        ("meta", {"property": "og:image:secure_url"}),
        ("meta", {"name": "twitter:image"}),
        ("meta", {"name": "twitter:image:src"}),
    ]
    for tag, attrs in candidates:
        meta = soup.find(tag, attrs=attrs)
        if meta:
            content = meta.get("content", "").strip()
            if content:
                return urljoin(base_url, content)

    # 4: primera imagen "razonable" del cuerpo
    for img in soup.find_all("img"):
        src = (img.get("src") or img.get("data-src") or "").strip()
        if not src:
            continue
        src_lower = src.lower()
        if any(p in src_lower for p in _BAD_IMG_PATTERNS):
            continue
        absolute = urljoin(base_url, src)
        if absolute.startswith("http"):
            return absolute

    return None


def _get_transcript_api() -> YouTubeTranscriptApi:
    """Cliente de youtube-transcript-api, con cookies si están configuradas.

    YT_COOKIES_FILE debe apuntar a un cookies.txt en formato Netscape
    (exportado del navegador). Ayuda cuando YouTube pide iniciar sesión
    o bloquea la página del vídeo.
    """
    cookie_file = os.environ.get("YT_COOKIES_FILE")
    if not cookie_file:
        return _yt_api
    try:
        jar = MozillaCookieJar(cookie_file)
        jar.load(ignore_discard=True, ignore_expires=True)
    except Exception:
        log.warning(
            "No se pudo leer YT_COOKIES_FILE=%s; se usará sin cookies",
            cookie_file, exc_info=True,
        )
        return _yt_api

    session = requests.Session()
    session.cookies.update(jar)
    return YouTubeTranscriptApi(http_client=session)


def fetch_transcript(video_id: str) -> str:
    """Devuelve la transcripción concatenada del vídeo, o '' si no hay.

    Orden: youtube-transcript-api (rápido) → yt-dlp (evita bloqueos de
    IP y tokens PO). Si ambos fallan, el caller usa la descripción del
    feed RSS como último recurso.
    """
    if not video_id:
        return ""

    try:
        fetched = _get_transcript_api().fetch(
            video_id, languages=TRANSCRIPT_LANGS
        )
        text = " ".join(s.text for s in fetched.snippets).strip()
        if text:
            return text
        log.warning("Transcript vacío para %s; probando yt-dlp", video_id)
    except (TranscriptsDisabled, VideoUnavailable):
        # Sin subtítulos o vídeo caído: yt-dlp tampoco los va a tener.
        return ""
    except (IpBlocked, RequestBlocked, PoTokenRequired) as exc:
        log.warning(
            "YouTube bloqueó la transcripción de %s (%s); probando yt-dlp",
            video_id, type(exc).__name__,
        )
    except NoTranscriptFound:
        log.warning("Sin transcript en %s; probando yt-dlp", video_id)
    except Exception as exc:
        log.warning(
            "youtube-transcript-api falló en %s (%s); probando yt-dlp",
            video_id, type(exc).__name__,
        )

    return _fetch_transcript_ytdlp(video_id)


def _fetch_transcript_ytdlp(video_id: str) -> str:
    """Fallback con yt-dlp, que usa la API interna del reproductor.

    Opcionalmente acepta cookies para evitar el "Sign in to confirm
    you're not a bot":
    - YT_COOKIES_FROM_BROWSER=chrome|edge|firefox[:perfil]
    - YT_COOKIES_FILE=C:\\ruta\\a\\cookies.txt (formato Netscape)
    """
    try:
        import yt_dlp
    except ImportError:
        log.warning("yt-dlp no instalado; no hay fallback de transcripción")
        return ""

    opts = {
        "skip_download": True,
        "quiet": True,
        "no_warnings": True,
        "socket_timeout": REQUEST_TIMEOUT,
        "subtitleslangs": YTDLP_LANGS,
        "writesubtitles": True,
        "writeautomaticsub": True,
    }
    cookie_file = os.environ.get("YT_COOKIES_FILE")
    if cookie_file:
        opts["cookiefile"] = cookie_file
    browser = os.environ.get("YT_COOKIES_FROM_BROWSER")
    if browser:
        opts["cookiesfrombrowser"] = tuple(browser.split(":", 1))

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(
                f"https://www.youtube.com/watch?v={video_id}",
                download=False,
            )

            # Preferimos subtítulos manuales; si no hay, los automáticos.
            # Probamos todas las pistas candidatas por si alguna URL falla.
            tracks: list[dict] = []
            seen_urls: set[str] = set()
            for tracks_by_lang in (
                info.get("subtitles"),
                info.get("automatic_captions"),
            ):
                for track in _iter_caption_tracks(tracks_by_lang or {}):
                    if track["url"] not in seen_urls:
                        seen_urls.add(track["url"])
                        tracks.append(track)

            for track in tracks[:3]:
                try:
                    # ydl.urlopen usa las cookies/impersonation de
                    # yt-dlp; requests directo suele recibir 429.
                    with ydl.urlopen(track["url"]) as resp:
                        payload = resp.read().decode("utf-8", "replace")
                    text = _caption_payload_to_text(
                        payload, track.get("ext", "")
                    )
                    if text:
                        return text
                except Exception as exc:
                    if getattr(exc, "code", None) == 429:
                        log.warning(
                            "YouTube limitó la descarga de subtítulos de %s "
                            "(429); se usará la descripción del feed",
                            video_id,
                        )
                        break
                    log.warning(
                        "Error descargando subtítulos de %s (%s): %s",
                        video_id, type(exc).__name__, str(exc)[:150],
                    )
    except Exception as exc:
        log.warning(
            "yt-dlp no pudo extraer %s (%s): %s",
            video_id, type(exc).__name__, str(exc)[:200],
        )
        return ""

    if tracks:
        log.warning(
            "Había subtítulos para %s pero no se pudieron descargar. "
            "Si persiste, configura YT_COOKIES_FROM_BROWSER o YT_COOKIES_FILE",
            video_id,
        )
    return ""


def _iter_caption_tracks(tracks_by_lang: dict):
    """Genera pistas en orden de preferencia (json3 antes que vtt)."""
    for lang in YTDLP_LANGS:
        tracks = tracks_by_lang.get(lang) or []
        for track in tracks:
            if track.get("ext") == "json3" and track.get("url"):
                yield track
        for track in tracks:
            if track.get("ext") == "vtt" and track.get("url"):
                yield track


def _pick_caption_track(tracks_by_lang: dict) -> dict | None:
    """Elige la primera pista en el idioma preferido, priorizando json3."""
    return next(_iter_caption_tracks(tracks_by_lang), None)


def _caption_payload_to_text(payload: str, ext: str) -> str:
    """Convierte una pista de subtítulos (json3 o vtt) en texto plano."""
    if ext == "json3":
        try:
            data = json.loads(payload)
        except json.JSONDecodeError:
            return ""
        parts: list[str] = []
        for event in data.get("events") or []:
            for seg in event.get("segs") or []:
                parts.append(seg.get("utf8", ""))
        return " ".join("".join(parts).split())

    if ext == "vtt":
        lines: list[str] = []
        for line in payload.splitlines():
            line = line.strip()
            if (
                not line
                or line.startswith(("WEBVTT", "NOTE", "Kind:", "Language:"))
                or "-->" in line
                or line.isdigit()
            ):
                continue
            lines.append(re.sub(r"<[^>]+>", "", line))
        return " ".join(" ".join(lines).split())

    return ""


def detect_language(text: str) -> Optional[str]:
    """Devuelve el código ISO de idioma (en, es, ...) o None si no se puede."""
    from langdetect import DetectorFactory, LangDetectException, detect

    DetectorFactory.seed = 0
    try:
        sample = text[:2000].strip()
        if len(sample.split()) < 10:
            return None
        return detect(sample)
    except LangDetectException:
        return None
