"""Control de utilidad: ¿le sirve esta noticia a quien trabaja con IA?

Preguntar al modelo si algo es útil da peor resultado que preguntarle hechos y
decidir con una regla. Por eso hay dos controles:

1. Con el título y el resumen, varias noticias a la vez: qué es cada una,
   quién puede usarlo y si sirve para trabajar. La mayoría no pasa de aquí.
2. Con el artículo de las que pasan: si se puede usar ya y para qué.

En los dos, el modelo copia la parte del texto que lo demuestra y el código
comprueba que está. Lo que no pasa sigue publicado, como contexto o ruido.
"""

from __future__ import annotations

import logging
import re
import unicodedata
from typing import Callable, Iterator

from llm import MAX_INPUT_CHARS, RateLimitExceeded, ask_json

log = logging.getLogger(__name__)

# Noticias por petición en el primer control.
BATCH = 12

# Artículos por petición en el segundo, en caracteres. Groq admite 8.000 tokens
# por minuto, contando los de la respuesta.
MAX_ARTICLES_CHARS = 18_000

# Quién tiene que poder usarlo, según el tipo de noticia, para que el lector
# haga algo con ella. Los tipos que faltan informan, pero no dan para más.
USEFUL_ACCESS = {
    "lanzamiento": ("cualquiera",),
    "cambio": ("cualquiera",),
    "guia": ("cualquiera", "no aplica"),
    "comparativa": ("cualquiera", "no aplica"),
    "norma": ("cualquiera", "algunos", "no aplica"),
}
NOISE = ("opinion", "suceso")

FACTS_PROMPT = """Clasificas noticias para una web dirigida a quien trabaja con IA: personas que usan ChatGPT, Claude, Gemini o Copilot en su empleo, programen o no. No tienes que decidir si la noticia es interesante, solo contestar a estas preguntas con lo que dice su texto.

1. "tipo": de qué trata. Si encajan varios, elige el que salga antes en esta lista:
- "lanzamiento": sale o se actualiza un modelo, una herramienta o una función.
- "cambio": cambian el precio, los límites, las condiciones, la privacidad o la seguridad de una herramienta que la gente ya usa.
- "guia": enseña a hacer algo, con pasos o consejos que se pueden copiar.
- "comparativa": prueba una o varias herramientas y dice cómo funcionan o cuál va mejor.
- "norma": una ley, una sentencia o un contrato ya en vigor que obliga a quien usa IA en su empresa. No cuentan las que solo afectan a gobiernos, fabricantes o exportadores.
- "estudio": una investigación, unos datos o un logro científico.
- "empresa": dinero, acuerdos, chips, política, pleitos o planes de las empresas.
- "opinion": lo que alguien dice, opina, predice o teme.
- "suceso": un incidente o una anécdota.
2. "acceso": quién puede usarlo hoy. "cualquiera" si está abierto a todos, gratis o pagando, aunque pida un plan o un sistema concretos; "algunos" si el texto habla de invitación, lista de espera, clientes, socios o equipos seleccionados, o de otro país; "nadie" si aún no ha salido o se anuncia para más adelante, por ejemplo para el próximo modelo; "no aplica" si la noticia no trata de algo que se use.
3. "trabajo": true solo si el texto habla de algo que sirve para hacer tareas de un empleo, como escribir, programar, analizar datos, diseñar, vender o investigar. false si sirve para hacer compras, entretenerse o la vida personal, o si solo informa.
4. "alcance": "muchos" si le sirve a casi cualquiera que use IA en el trabajo; "pocos" si hace falta una profesión o una herramienta concreta.
5. "prueba": la parte del texto que mejor demuestra tus respuestas, copiada tal cual, entre 6 y 20 palabras seguidas.
6. "para_que": una frase de 20 palabras como mucho que empiece por un verbo en infinitivo y diga qué puede hacer el lector en su trabajo con esto. Sin exagerar. Vacío si no puede hacer nada.

Devuelve un único objeto JSON con esta forma, una entrada por noticia y en el mismo orden:
{"noticias": [{"n": 1, "tipo": "", "acceso": "", "trabajo": true, "alcance": "", "prueba": "", "para_que": ""}]}"""

# «trabajo» se pregunta en los dos controles porque es lo que peor contesta: al
# repetir el primero con las mismas noticias, cambió una de cada cinco veces.
ARTICLE_PROMPT = """Eres el último control antes de destacar una noticia en una web para quien usa IA en su trabajo. Recibes el texto de cada artículo. Contesta solo con lo que dice ese texto; si no lo dice, no lo supongas.

1. "ya": "si" si cualquier lector puede usarlo hoy, gratis o pagando; si puede aplicar hoy lo que explica el artículo; o si es una norma o unas condiciones en vigor que le obligan. "no" si es una promesa o un compromiso, si llegará más adelante, si es una herramienta interna de una empresa, si solo es para clientes elegidos o si no hay nada que el lector pueda hacer.
2. "trabajo": true si el artículo habla de algo que sirve para hacer tareas de un empleo, como escribir, programar, analizar datos, diseñar, vender o investigar. false si sirve para hacer compras, para la familia o para entretenerse, o si solo informa.
3. "frase": la frase del artículo que lo demuestra, copiada tal cual en su idioma, entre 6 y 25 palabras seguidas.
4. "para_ti": qué puede hacer el lector con esto. Una frase de 22 palabras como mucho, en español, que empiece por un verbo en infinitivo. Concreta, con el nombre de la herramienta. Si el artículo compara varias, di entre cuáles ayuda a elegir y según qué. No añadas usos que el artículo no mencione ni digas "en el trabajo" o "laboral".
5. "condicion": lo que hace falta para usarlo, si el artículo lo dice: precio, plan, sistema, país o fecha. En 12 palabras como mucho. Vacío si no lo dice.

Devuelve un único objeto JSON con esta forma, una entrada por artículo y en el mismo orden:
{"noticias": [{"n": 1, "ya": "", "trabajo": true, "frase": "", "para_ti": "", "condicion": ""}]}"""


def judge(items: list[dict]) -> Iterator[tuple[int, dict]]:
    """Juzga filas de `resumenes` y va dando (id, columnas que guardar).

    Las que el modelo deja sin contestar no salen: siguen pendientes. Propaga
    `RateLimitExceeded` si no queda cuota; lo que ya ha dado es válido.
    """
    for start in range(0, len(items), BATCH):
        facts: dict[int, dict] = {}
        candidates: list[dict] = []
        batch = items[start : start + BATCH]
        for item, answer in _ask(FACTS_PROMPT, batch, _summary, max_tokens=2600):
            if _seems_useful(answer) and _is_quoted(answer.get("prueba"), _summary(item)):
                facts[item["id"]] = answer
                candidates.append(item)
            else:
                noise = _plain(answer.get("tipo")) in NOISE
                yield item["id"], _verdict("ruido" if noise else "contexto", answer)

        for group in _groups(candidates):
            for item, answer in _ask(ARTICLE_PROMPT, group, _article, max_tokens=2400):
                use = str(answer.get("para_ti") or "").strip()
                useful = (
                    bool(use)
                    and _plain(answer.get("ya")) == "si"
                    and _plain(answer.get("trabajo")) == "true"
                    and _is_quoted(answer.get("frase"), _article(item))
                )
                yield item["id"], _verdict(
                    "util" if useful else "contexto",
                    {**facts[item["id"]], **answer},
                    use[:1].upper() + use[1:] if useful else None,
                )


def _verdict(utilidad: str, juicio: dict, para_que: str | None = None) -> dict:
    return {"utilidad": utilidad, "para_que": para_que, "juicio": juicio}


def _ask(
    prompt: str, items: list[dict], text: Callable[[dict], str], max_tokens: int
) -> list[tuple[dict, dict]]:
    """Hace las mismas preguntas sobre varias noticias. Devuelve cada noticia
    contestada con su respuesta."""
    user = "\n\n".join(f"### {n}\n{text(item)}" for n, item in enumerate(items, 1))
    try:
        data = ask_json(prompt, user, max_tokens=max_tokens)
        answers = {int(answer.pop("n")): answer for answer in data["noticias"]}
    except RateLimitExceeded:
        raise
    except Exception:
        log.exception("Sin respuesta válida sobre la utilidad de %d noticias", len(items))
        return []
    return [(item, answers[n]) for n, item in enumerate(items, 1) if n in answers]


def _summary(item: dict) -> str:
    return f"Título: {item['titulo']}\nMedio: {item['fuente']}\nTexto: {item['resumen']}"


def _article(item: dict) -> str:
    text = item.get("texto_original") or item["resumen"]
    return f"Título: {item['titulo']}\nTexto: {text[:MAX_INPUT_CHARS]}"


def _groups(items: list[dict]) -> Iterator[list[dict]]:
    """Reparte los artículos para que cada petición quepa en el límite."""
    group: list[dict] = []
    size = 0
    for item in items:
        chars = len(_article(item))
        if group and size + chars > MAX_ARTICLES_CHARS:
            yield group
            group, size = [], 0
        group.append(item)
        size += chars
    if group:
        yield group


def _seems_useful(facts: dict) -> bool:
    access = USEFUL_ACCESS.get(_plain(facts.get("tipo")), ())
    return (
        _plain(facts.get("acceso")) in access
        and _plain(facts.get("trabajo")) == "true"
        and bool(facts.get("para_que"))
    )


def _is_quoted(quote: str | None, text: str) -> bool:
    """¿Sale la cita del texto? El modelo a veces se salta un inciso: basta con
    que estén casi todas las parejas de palabras seguidas y todas las cifras."""
    quoted, source = _plain(quote).split(), _plain(text).split()
    pairs = list(zip(quoted, quoted[1:]))
    known = set(zip(source, source[1:]))
    figures = {word for word in quoted if any(c.isdigit() for c in word)}
    return (
        len(pairs) >= 3
        and sum(pair in known for pair in pairs) >= 0.6 * len(pairs)
        and figures <= set(source)
    )


def _plain(value: object) -> str:
    """El texto en minúsculas, sin tildes ni signos, para compararlo."""
    text = unicodedata.normalize("NFKD", str(value or "").lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(re.findall(r"\w+", text))
