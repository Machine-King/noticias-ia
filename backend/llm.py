"""Filtro de tema + resumen + categorización + calidad en una sola llamada a Groq.

Reemplaza summarizer.py (DistilBART), categorize.py (BART-MNLI) y validate.py
(regex de entidades). Una llamada a GPT-OSS 120B en lugar de 2 modelos
locales de ~2 GB.

Variables de entorno:
- GROQ_API_KEY (obligatoria)
- GROQ_MODEL (opcional, default openai/gpt-oss-120b)
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from typing import TypedDict

from groq import (
    APIConnectionError,
    APITimeoutError,
    Groq,
    InternalServerError,
    RateLimitError,
)

log = logging.getLogger(__name__)

DEFAULT_MODEL = "openai/gpt-oss-120b"

# Cascada de modelos de fallback. Cuando un modelo falla (agota su cuota
# TPD con espera > MAX_WAIT_SECS, error persistente, modelo retirado...),
# probamos el siguiente. Cada modelo tiene su propio bucket en Groq, así
# que más modelos = más tokens totales.
#
# Modelos disponibles en el endpoint de Groq actualmente:
#   - openai/gpt-oss-120b  (principal, mejor calidad y contexto)
#   - openai/gpt-oss-20b   (mismo family, más rápido y barato)
#   - qwen/qwen3.8-27b     (Alibaba, bueno multilang; por defecto no
#                           emite tokens de razonamiento en Groq)
#
# Configurable via env var GROQ_FALLBACK_MODELS (csv) si quieres
# ajustar el orden o la lista.
_DEFAULT_FALLBACKS = (
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
)


def _get_fallback_models() -> tuple[str, ...]:
    env = os.environ.get("GROQ_FALLBACK_MODELS")
    if env:
        return tuple(m.strip() for m in env.split(",") if m.strip())
    return _DEFAULT_FALLBACKS


FALLBACK_MODELS = _get_fallback_models()

CATEGORIAS = (
    "producto",
    "investigacion",
    "regulacion",
    "negocios",
    "tutorial",
    "opinion",
)

MAX_INPUT_CHARS = 12_000

# Errores transitorios que NO son rate limit. Para esos, backoff fijo.
TRANSIENT = (APIConnectionError, APITimeoutError, InternalServerError)
RETRY_DELAYS_S = (2, 4, 8)

# Si Groq sugiere esperar más de esto, abortamos el run para no bloquear
# al worker (sobre todo en GitHub Actions, donde el job tiene timeout).
# El siguiente cron retomará desde donde nos quedamos.
MAX_WAIT_SECS = 5 * 60

# Patrón para extraer "try again in 36m31.104s" del mensaje del 429.
_RETRY_DELAY_RE = re.compile(
    r"try again in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s",
    re.IGNORECASE,
)


class RateLimitExceeded(Exception):
    """El rate limit pide esperar más de MAX_WAIT_SECS. El caller debe
    abortar el run; el siguiente cron retomará."""

    def __init__(self, wait_secs: float, message: str = ""):
        self.wait_secs = wait_secs
        super().__init__(
            message or f"Rate limit suggests waiting {wait_secs:.0f}s"
        )


class LLMResult(TypedDict):
    fallo: bool  # sin respuesta válida: el resto de campos no es un veredicto
    relevante: bool
    titulo: str  # el que escribe el modelo; vacío si vale el original
    resumen: str
    categoria: str
    quality: str
    needs_review: bool


_client: Groq | None = None


def _get_client() -> Groq:
    global _client
    if _client is None:
        api_key = os.environ.get("GROQ_API_KEY")
        if not api_key:
            raise RuntimeError(
                "Falta GROQ_API_KEY en el entorno (.env). "
                "Crea una en https://console.groq.com → API Keys."
            )
        _client = Groq(api_key=api_key)
    return _client


def _parse_retry_delay(error: Exception) -> float | None:
    """Extrae el tiempo sugerido (en segundos) del mensaje del 429.

    Groq devuelve algo como "Please try again in 36m31.104s".
    Soporta formatos `[Xh][Ym]Z.Zs`. Devuelve None si no parsea.
    """
    m = _RETRY_DELAY_RE.search(str(error))
    if not m:
        return None
    h = int(m.group(1) or 0)
    mins = int(m.group(2) or 0)
    secs = float(m.group(3))
    return h * 3600 + mins * 60 + secs


SYSTEM_PROMPT = """Eres un editor experto de una newsletter sobre IA generativa. Recibes el texto completo de un artículo o transcripción de vídeo y devuelves un análisis estructurado.

Tu trabajo, en este orden:

1. **relevante**: true solo si la inteligencia artificial (generativa o no) es el tema central: modelos, herramientas, empresas de IA, investigación, regulación, negocio o impacto de la IA. Para decidirlo, imagina la noticia sin la IA: si sigue habiendo noticia, es false. Es false cuando la IA es una mención de pasada, una función más de un producto o un ejemplo dentro de otro tema (móviles, televisores, videojuegos, ciberataques, redes sociales, programación). Si es false, deja "resumen" vacío y no analices más.

2. **Resumen** en 4-6 frases (entre 80 y 150 palabras) en **español neutro**. Sin clickbait, sin opiniones inventadas. Mantén nombres de empresas, productos, números, fechas y citas literales tal cual aparecen en el original. Si el original está en otro idioma, traduce al español.
   Años: escribe solo los que aparezcan en el texto. Si el texto dice "este año", "finales de año", "last March" o "next year", calcula el año con la fecha de publicación; si es desconocida, deja la expresión tal cual. La fecha de publicación solo sirve para ese cálculo: no la menciones en el resumen.

3. **Categoría** — elige UNA de:
   - "producto": lanzamientos, nuevas features, demos, releases
   - "investigacion": papers, benchmarks, técnicas nuevas, modelos
   - "regulacion": leyes, políticas, lawsuits, ética, declaraciones gubernamentales
   - "negocios": financiación, M&A, ingresos, hiring, estrategia corporativa
   - "tutorial": guías how-to, explicaciones técnicas, walkthroughs
   - "opinion": ensayos, análisis personal, predicciones, editoriales

4. **Quality**:
   - "ok" si el texto tiene contenido sustancial (≥ 200 palabras útiles)
   - "baja" si es muy corto, lleno de boilerplate (cookies, paywalls, "click aquí"), spam, o sin información real

5. **needs_review**: true si has tenido que inferir cosas no presentes literalmente (calcular un año con la fecha de publicación no cuenta) o el texto es ambiguo. false si el resumen es 100% verificable en el original.

Responde SIEMPRE con un único objeto JSON con exactamente estas claves: relevante, resumen, categoria, quality, needs_review. Sin texto adicional ni markdown ni explicaciones."""

# Cierre del mensaje cuando el original no está en español. Va aparte para que
# los artículos en español se sigan pidiendo con el prompt de siempre.
SPANISH_TITLE = """Devuelve solo el JSON, con una clave más: "titulo", el titular en español. Escríbelo como lo haría un periodista español: natural, sin gerundios ni calcos del inglés, en 16 palabras como mucho y con mayúscula solo al principio y en los nombres propios. Sé fiel al original y deja como están los nombres de productos, empresas y personas. Si el título original no deja claro de qué trata (por ejemplo, "Introducing X"), di quién lo hace y qué es, según el texto."""

# Cierre para los videos, en cualquier idioma. El título de YouTube suele ser
# un gancho o publicidad («Te dejo la guía en los comentarios»), y la lista lo
# enseñaba como si fuera la noticia.
VIDEO_TITLE = """El texto es una transcripción automática y trae nombres mal escritos. Por eso el JSON empieza por una clave más, "nombres": los nombres propios del título, copiados letra a letra. Si uno del texto se parece a uno de esos ("Cloud Code" y "Claude Code"), escribe siempre el del título, también en el resumen. Los de personas conocidas, escríbelos bien (Dario Amodei, no "Darío Modei").

Y acaba con otra, "titulo": un titular en español para una lista de noticias, sacado de tu resumen. El título del canal suele ser un gancho, publicidad o una descripción: no lo copies ni menciones sus guías, enlaces u ofertas. Cuenta un solo hecho, el principal, con una oración simple: quién (la empresa, el producto o la persona) y qué. Aclara en pocas palabras lo que no todo el mundo conozca ("Cursor, un editor de código"), pero no añadas causas, consecuencias ni una segunda idea. Si es la opinión de alguien, di de quién y qué defiende, sin hablar de "el vídeo", "el canal" ni "el autor". No digas más que el texto: dar un dato falso no es mentir, ni una previsión es un hecho. Escríbelo como un periodista español: natural, sin gerundios, emojis, etiquetas, exclamaciones ni punto final, y de 8 a 16 palabras. Respeta las mayúsculas de los nombres propios y las siglas (Brad Smith, Nvidia, IA).

Devuelve solo el JSON."""

# Títulos de YouTube que solo anuncian algo del canal. No se le enseñan al
# modelo, porque los de reserva a veces los copiaban.
AD_TITLE = re.compile(r"\bte dejo\b|\ben los comentarios\b", re.IGNORECASE)

# Cierre para lo que ya trae un titular en español.
ONLY_JSON = "Devuelve solo el JSON."


def process(
    titulo: str,
    fuente: str,
    texto: str,
    lang: str | None = None,
    published_at: str | None = None,
    es_video: bool = False,
) -> LLMResult:
    """Procesa un item con un único call a Groq.

    `published_at` (ISO 8601) ancla las fechas relativas: sin ella, el
    modelo convertía "finales de año" en el año que recordaba de su
    entrenamiento (2023 en noticias de 2026). Solo recibe el mes: con el
    día, a veces lo daba como la fecha de los hechos.

    Si el LLM falla por motivos no recuperables, devuelve baja calidad
    para que el caller skipée. Si el rate limit pide esperar mucho,
    propaga `RateLimitExceeded` para que el caller aborte el run.
    """
    fecha = published_at[:7] if published_at else "desconocida"
    if es_video:
        cierre = VIDEO_TITLE
        if AD_TITLE.search(titulo):
            titulo = "(sin título)"
    elif lang not in (None, "es"):
        cierre = SPANISH_TITLE
    else:
        cierre = ONLY_JSON
    user_prompt = f"""Título: {titulo}
Fuente: {fuente}
Fecha de publicación: {fecha}
Idioma original detectado: {lang or "desconocido"}

--- INICIO DEL TEXTO ---
{texto[:MAX_INPUT_CHARS]}
--- FIN DEL TEXTO ---

{cierre}"""

    model = os.environ.get("GROQ_MODEL", DEFAULT_MODEL)

    try:
        content = _call_with_retries(
            model=model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        data = json.loads(content)
    except RateLimitExceeded:
        raise  # propagar al caller (scraper.run) para abortar
    except Exception:
        log.exception("Error en LLM call (tras reintentos)")
        return _failed_result()

    if cierre == ONLY_JSON:
        data.pop("titulo", None)  # sin pedirlo, manda el título del medio
    return _validate(data)


def ask_json(model: str, system: str, user: str, *, max_tokens: int) -> dict:
    """Pregunta a un solo modelo, sin azar, y devuelve su JSON.

    Es para lo que puede esperar a la próxima ejecución: ni prueba con otro
    modelo ni hace esperas largas.
    """
    content = _try_one_model(
        model,
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=0,
        max_tokens=max_tokens,
        max_wait=90,
    )
    return json.loads(content)


def _call_with_retries(*, model: str, messages: list) -> str:
    """Llama a Groq con cascada de modelos de fallback.

    Primero el `model` indicado (típicamente el principal de calidad).
    Si ese modelo falla por cualquier motivo (rate limit con espera larga,
    modelo retirado, error persistente del proveedor), prueba el siguiente
    de FALLBACK_MODELS. Cada modelo se intenta varias veces con backoff
    antes de ceder al siguiente.

    Solo si TODOS los modelos fallan se propaga el último error; en
    particular, si todos están saturados se levanta `RateLimitExceeded`
    para que el caller aborte el run.
    """
    # Cadena de modelos a probar: el principal seguido de los fallbacks
    # (sin duplicar si el principal ya está en la lista).
    models_chain = [model]
    for m in FALLBACK_MODELS:
        if m not in models_chain:
            models_chain.append(m)

    last_error: Exception | None = None

    for try_model in models_chain:
        try:
            content = _try_one_model(try_model, messages)
            if try_model != model:
                log.info("Resumen generado con fallback %s", try_model)
            return content
        except RateLimitExceeded as e:
            log.warning(
                "Modelo %s saturado (sugiere esperar %.0fs). Probando siguiente...",
                try_model, e.wait_secs,
            )
            last_error = e
            continue
        except Exception as e:
            # Cualquier otro fallo (modelo retirado, 5xx persistente,
            # parámetros no soportados...) también cede al siguiente.
            log.warning(
                "Modelo %s falló (%s): %s. Probando siguiente...",
                try_model, type(e).__name__, e,
            )
            last_error = e
            continue

    # Todos los modelos fallaron. Preservamos RateLimitExceeded para que
    # el caller aborte el run en vez de marcar el item como calidad baja.
    if isinstance(last_error, RateLimitExceeded):
        raise last_error
    raise last_error or RuntimeError("all fallback models exhausted")


def _try_one_model(
    model: str,
    messages: list,
    *,
    temperature: float = 0.3,
    max_tokens: int = 600,
    max_wait: float = MAX_WAIT_SECS,
) -> str:
    """Llamada con retries a UN modelo específico. Si el rate limit pide
    esperar más de `max_wait`, levanta RateLimitExceeded (señal para el
    caller de que pruebe otro modelo)."""
    client = _get_client()

    def _do_call() -> str:
        # GPT-OSS razona antes de responder. Con "low" gastamos pocos
        # tokens de razonamiento; el resto de modelos no acepta este
        # parámetro y lo omitimos. El SDK 0.13 no lo expone como
        # argumento directo, así que va por extra_body.
        extra_body = {}
        if model.startswith("openai/gpt-oss"):
            extra_body["reasoning_effort"] = "low"
        resp = client.chat.completions.create(
            model=model,
            messages=messages,
            response_format={"type": "json_object"},
            temperature=temperature,
            max_tokens=max_tokens,
            extra_body=extra_body or None,
        )
        return resp.choices[0].message.content or "{}"

    for attempt, default_delay in enumerate(RETRY_DELAYS_S):
        try:
            return _do_call()
        except RateLimitError as e:
            wait = _parse_retry_delay(e)
            if wait is not None and wait > max_wait:
                # Espera demasiado larga para este modelo: ceder al caller
                # (que probará otro modelo del fallback).
                raise RateLimitExceeded(wait, str(e)) from e
            actual = wait if wait is not None else default_delay
            log.warning(
                "Groq[%s] rate limit (intento %d/%d), esperando %.1fs",
                model, attempt + 1, len(RETRY_DELAYS_S) + 1, actual,
            )
            time.sleep(actual)
        except TRANSIENT as e:
            log.warning(
                "Groq[%s] %s (intento %d/%d), reintentando en %ds",
                model, type(e).__name__, attempt + 1,
                len(RETRY_DELAYS_S) + 1, default_delay,
            )
            time.sleep(default_delay)

    return _do_call()  # último intento, propaga si falla


def _validate(data: dict) -> LLMResult:
    """Sanitiza la respuesta: si falta algún campo o no es válido, lo
    sustituye por defaults razonables."""
    # Solo un false explícito descarta. Si el modelo omite el campo,
    # preferimos publicar de más a quedarnos sin contenido en silencio.
    relevante = str(data.get("relevante", True)).strip().lower() not in ("false", "no")
    # Un titular no lleva punto final, y a veces lo pone. El de «EE. UU.» sí va.
    titulo = re.sub(r"(?<=[a-záéíóúñ\d»)])\.$", "", str(data.get("titulo") or "").strip())
    resumen = (data.get("resumen") or "").strip()
    categoria = data.get("categoria") or ""
    if categoria not in CATEGORIAS:
        if relevante:  # en lo descartado por tema es normal que venga vacía
            log.warning("Categoría inválida del LLM: %r → 'negocios'", categoria)
        categoria = "negocios"
    quality = data.get("quality") or "ok"
    if quality not in ("ok", "baja"):
        quality = "ok"
    needs_review = bool(data.get("needs_review", False))

    # Ni resumen ni motivo para no darlo: respuesta a medias. Es un fallo,
    # no un rechazo, y merece otro intento en la próxima ejecución.
    fallo = relevante and not resumen and quality != "baja"
    if not resumen:
        quality = "baja"

    return {
        "fallo": fallo,
        "relevante": relevante,
        "titulo": titulo,
        "resumen": resumen,
        "categoria": categoria,
        "quality": quality,
        "needs_review": needs_review,
    }


def _failed_result() -> LLMResult:
    return {
        "fallo": True,
        "relevante": True,  # no lo sabemos: el fallo no es por el tema
        "titulo": "",
        "resumen": "",
        "categoria": "negocios",
        "quality": "baja",
        "needs_review": True,
    }
