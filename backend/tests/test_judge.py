"""Tests del control de utilidad (las respuestas del modelo son simuladas)."""

import re

import pytest

import judge as control
from judge import _groups, _is_quoted, judge
from llm import MAX_INPUT_CHARS, RateLimitExceeded

RESUMEN = "OpenAI lanza hoy Nube, un asistente para todos los planes de pago."
ARTICULO = "Nube ya está disponible para todos los suscriptores de Plus en España."

# Lo que contesta el modelo sobre una noticia que pasa los dos controles.
FACTS = {
    "tipo": "lanzamiento",
    "acceso": "cualquiera",
    "trabajo": True,
    "alcance": "muchos",
    "prueba": "un asistente para todos los planes de pago",
    "para_que": "resumir informes",
}
CHECK = {
    "ya": "si",
    "trabajo": True,
    "frase": "disponible para todos los suscriptores de Plus",
    "para_ti": "resumir informes con Nube",
    "condicion": "Plan Plus",
}


def _item(name: str, article: str = ARTICULO) -> dict:
    return {
        "id": name,
        "titulo": name,
        "fuente": "X",
        "resumen": RESUMEN,
        "texto_original": article,
    }


class FakeModel:
    """Contesta FACTS y CHECK, con los cambios que pida cada test por noticia:
    None la deja sin contestar y una excepción tumba la petición."""

    def __init__(self):
        self.facts: dict = {}
        self.checks: dict = {}
        self.asked: list[tuple[str, list[str]]] = []

    def __call__(self, system: str, user: str, *, max_tokens: int) -> dict:
        names = re.findall(r"### \d+\nTítulo: (.+)", user)
        if system == control.FACTS_PROMPT:
            step, base, changes = "hechos", FACTS, self.facts
        else:
            step, base, changes = "artículo", CHECK, self.checks
        self.asked.append((step, names))
        answers = []
        for n, name in enumerate(names, 1):
            change = changes.get(name, {})
            if isinstance(change, Exception):
                raise change
            if change is not None:
                answers.append({"n": n, **base, **change})
        return {"noticias": answers}


@pytest.fixture
def model(monkeypatch):
    fake = FakeModel()
    monkeypatch.setattr(control, "ask_json", fake)
    return fake


def _labels(*names: str) -> dict[str, str]:
    return {i: v["utilidad"] for i, v in judge([_item(name) for name in names])}


class TestVerdict:
    def test_useful_item(self, model):
        assert dict(judge([_item("A")])) == {
            "A": {
                "utilidad": "util",
                "para_que": "Resumir informes con Nube",
                "juicio": {**FACTS, **CHECK},
            }
        }

    @pytest.mark.parametrize(
        "tipo,acceso,trabajo,expected",
        [
            ("lanzamiento", "cualquiera", True, "util"),
            ("lanzamiento", "cualquiera", "true", "util"),
            ("lanzamiento", "cualquiera", False, "contexto"),
            ("lanzamiento", "algunos", True, "contexto"),
            ("lanzamiento", "nadie", True, "contexto"),
            ("cambio", "cualquiera", True, "util"),
            ("guía", "no aplica", True, "util"),
            ("comparativa", "cualquiera", True, "util"),
            ("norma", "algunos", True, "util"),
            ("norma", "nadie", True, "contexto"),
            ("estudio", "cualquiera", True, "contexto"),
            ("empresa", "no aplica", False, "contexto"),
            ("opinión", "no aplica", False, "ruido"),
            ("suceso", "no aplica", False, "ruido"),
            (None, None, None, "contexto"),
        ],
    )
    def test_the_rule_decides(self, model, tipo, acceso, trabajo, expected):
        model.facts["A"] = {"tipo": tipo, "acceso": acceso, "trabajo": trabajo}
        assert _labels("A") == {"A": expected}

    @pytest.mark.parametrize(
        "change", [{"prueba": "es gratis para todo el mundo desde ayer"}, {"para_que": ""}]
    )
    def test_no_proof_no_article(self, model, change):
        # Lo que no pasa el primer control no gasta otra petición.
        model.facts["A"] = change
        assert _labels("A") == {"A": "contexto"}
        assert model.asked == [("hechos", ["A"])]

    @pytest.mark.parametrize(
        "change",
        [
            {"ya": "no"},
            {"trabajo": False},
            {"frase": "es gratis para todo el mundo desde ayer"},
            {"para_ti": ""},
        ],
    )
    def test_the_article_can_disprove_it(self, model, change):
        model.checks["A"] = change
        ((_, verdict),) = judge([_item("A")])
        assert verdict["utilidad"] == "contexto"
        assert verdict["para_que"] is None


class TestQuote:
    @pytest.mark.parametrize(
        "quote,expected",
        [
            ("cuesta 20 euros al mes y llega hoy a España", True),
            ("CUESTA 20 euros al mes; y llega hoy a Espana", True),
            ("cuesta 20 euros al mes y llega a España", True),  # se salta un inciso
            ("cuesta 25 euros al mes y llega hoy a España", False),  # otra cifra
            ("se puede usar gratis en cualquier país del mundo", False),
            ("20 euros", False),
            ("", False),
            (None, False),
        ],
    )
    def test_must_come_from_the_text(self, quote, expected):
        text = "La herramienta cuesta 20 euros al mes y llega hoy a España con Plus."
        assert _is_quoted(quote, text) is expected


class TestPending:
    """Lo que se queda sin veredicto se juzga en la siguiente ejecución."""

    def test_unanswered_items(self, model):
        model.facts["A"] = None
        model.checks["B"] = None
        assert _labels("A", "B", "C") == {"C": "util"}

    def test_a_broken_answer_only_affects_its_batch(self, model, monkeypatch):
        monkeypatch.setattr(control, "BATCH", 2)
        model.facts["A"] = ValueError("JSON a medias")
        assert _labels("A", "B", "C") == {"C": "util"}

    def test_quota_exhausted_keeps_what_was_decided(self, model):
        model.facts["A"] = {"tipo": "estudio"}
        model.checks["B"] = RateLimitExceeded(3000)
        verdicts = judge([_item("A"), _item("B")])
        assert next(verdicts)[0] == "A"
        with pytest.raises(RateLimitExceeded):
            next(verdicts)


class TestRequests:
    def test_only_candidates_send_their_article(self, model):
        model.facts["B"] = {"tipo": "empresa"}
        _labels("A", "B", "C")
        assert model.asked == [("hechos", ["A", "B", "C"]), ("artículo", ["A", "C"])]

    def test_articles_fit_in_the_limit(self):
        long, short = "a" * 2 * MAX_INPUT_CHARS, "a" * 5_000
        items = [_item("A", long), _item("B", short), _item("C", short), _item("D", short)]
        assert [[i["id"] for i in g] for g in _groups(items)] == [["A", "B"], ["C", "D"]]

    def test_without_article_uses_the_summary(self, model):
        model.checks["A"] = {"frase": FACTS["prueba"]}
        ((_, verdict),) = judge([_item("A", None)])
        assert verdict["utilidad"] == "util"
