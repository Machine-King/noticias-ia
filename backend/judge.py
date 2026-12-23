"""Control de utilidad: ¿le sirve esta noticia a quien trabaja con IA?

`votos.json` guarda 100 noticias que marcó a mano quien lleva la web. Dos
modelos las leen como ejemplo y dan a cada noticia nueva la probabilidad de que
la marque como útil. Cuenta la media.

Vale para elegir lo que va arriba, no para esconder el resto: al medirlo con
votos que los modelos no habían visto, eran útiles 24 de las 25 noticias con
90 o más, pero también 5 de las 17 con menos de 50.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Iterator

from llm import RateLimitExceeded, ask_json

log = logging.getLogger(__name__)

# Los dos de reserva, para no gastar la cuota del que resume.
MODELS = ("qwen/qwen3.8-27b", "openai/gpt-oss-20b")

# Notas medias que separan lo útil, el contexto y el ruido.
USEFUL = 90
NOISE = 50

# Noticias por petición. Groq admite 8.000 tokens por minuto y los votos ocupan
# más de la mitad.
BATCH = 20

# Palabras del resumen que acompañan al titular: los votos se dieron leyendo
# poco más que eso.
WORDS = 25

VOTES = json.loads(Path(__file__).with_name("votos.json").read_text(encoding="utf-8"))

PROMPT = """Filtras las noticias de una web sobre inteligencia artificial. Un lector que trabaja con IA ha marcado una a una si le sirven (SI) o no (NO). Deduce su criterio de los ejemplos y predice qué marcaría en las noticias nuevas.

Ejemplos ya marcados:
{votes}

Para cada noticia nueva da "sirve", la probabilidad de 0 a 100 de que marque SI. Usa toda la escala. Devuelve un único objeto JSON, una entrada por noticia y en el mismo orden: {{"noticias": [{{"n": 1, "sirve": 0}}]}}""".format(
    votes="\n".join(
        f"{'SI' if v['voto'] == 'util' else 'NO'}: {v['titulo']} — {v['texto']}"
        for v in VOTES
    )
)


def judge(items: list[dict]) -> Iterator[tuple[int, dict]]:
    """Juzga filas de `resumenes` y va dando (id, columnas que guardar).

    Si un modelo falla o se queda sin cuota, vale la nota del otro. Las noticias
    que no contesta ninguno no salen: siguen pendientes.
    """
    models = list(MODELS)
    for start in range(0, len(items), BATCH):
        batch = items[start : start + BATCH]
        answers = []
        for model in list(models):
            try:
                answers.append((model, _ask(model, batch)))
            except RateLimitExceeded as e:
                log.warning("%s, sin cuota para juzgar (sugiere %.0fs)", model, e.wait_secs)
                models.remove(model)
        for n, item in enumerate(batch, 1):
            scores = {model: given[n] for model, given in answers if n in given}
            if scores:
                yield item["id"], _verdict(scores)


def _ask(model: str, items: list[dict]) -> dict[int, float]:
    """La nota que da un modelo a cada noticia, por su número en la lista."""
    user = "\n\n".join(f"### {n}\n{_opening(item)}" for n, item in enumerate(items, 1))
    try:
        answers = ask_json(model, PROMPT, user, max_tokens=900)["noticias"]
        scores = {int(a["n"]): float(a["sirve"]) for a in answers}
    except RateLimitExceeded:
        raise
    except Exception:
        log.exception("%s no ha juzgado bien %d noticias", model, len(items))
        return {}
    return {n: score for n, score in scores.items() if 0 <= score <= 100}


def _opening(item: dict) -> str:
    """El titular y las primeras palabras, en una línea."""
    return " ".join([*item["titulo"].split(), "—", *item["resumen"].split()[:WORDS]])


def _verdict(scores: dict[str, float]) -> dict:
    score = sum(scores.values()) / len(scores)
    utilidad = "util" if score >= USEFUL else "contexto" if score >= NOISE else "ruido"
    return {"utilidad": utilidad, "juicio": {"nota": score, "modelos": scores}}
