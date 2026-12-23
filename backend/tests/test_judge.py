"""Tests del control de utilidad (las notas de los modelos son simuladas)."""

import re

import pytest

import judge as control
from judge import BATCH, MODELS, PROMPT, VOTES, judge
from llm import RateLimitExceeded

FIRST, SECOND = MODELS


def _item(name: str, resumen: str = "Lo cuenta un medio.") -> dict:
    return {"id": name, "titulo": name, "resumen": resumen}


class FakeModels:
    """Cada modelo da 95 a todo, salvo la nota que pida el test por noticia:
    None la deja sin contestar. Una excepción tumba todas sus peticiones."""

    def __init__(self):
        self.scores: dict[str, dict] = {model: {} for model in MODELS}
        self.errors: dict[str, Exception] = {}
        self.asked: list[tuple[str, list[str]]] = []

    def __call__(self, model: str, system: str, user: str, *, max_tokens: int) -> dict:
        names = re.findall(r"### \d+\n(.+?) —", user)
        self.asked.append((model, names))
        if model in self.errors:
            raise self.errors[model]
        given = [(n, self.scores[model].get(name, 95)) for n, name in enumerate(names, 1)]
        return {"noticias": [{"n": n, "sirve": s} for n, s in given if s is not None]}


@pytest.fixture
def models(monkeypatch):
    fake = FakeModels()
    monkeypatch.setattr(control, "ask_json", fake)
    return fake


def _labels(*names: str) -> dict[str, str]:
    return {i: v["utilidad"] for i, v in judge([_item(name) for name in names])}


class TestVerdict:
    @pytest.mark.parametrize(
        "first,second,expected",
        [
            (95, 85, "util"),
            (95, 84, "contexto"),
            (70, 30, "contexto"),
            (60, 39, "ruido"),
            ("95", "90", "util"),
        ],
    )
    def test_the_average_decides(self, models, first, second, expected):
        models.scores = {FIRST: {"A": first}, SECOND: {"A": second}}
        assert _labels("A") == {"A": expected}

    def test_keeps_the_scores(self, models):
        models.scores[SECOND]["A"] = 90
        assert dict(judge([_item("A")])) == {
            "A": {
                "utilidad": "util",
                "juicio": {"nota": 92.5, "modelos": {FIRST: 95.0, SECOND: 90.0}},
            }
        }


class TestOneModelIsEnough:
    @pytest.mark.parametrize("score", [None, 950, -1])
    def test_without_a_valid_score(self, models, score):
        models.scores[FIRST] = {"A": score, "B": 10}
        assert _labels("A", "B") == {"A": "util", "B": "contexto"}

    def test_broken_answer(self, models):
        models.errors[FIRST] = ValueError("JSON a medias")
        assert _labels("A") == {"A": "util"}

    def test_without_quota_is_not_asked_again(self, models, monkeypatch):
        monkeypatch.setattr(control, "BATCH", 1)
        models.errors[FIRST] = RateLimitExceeded(3000)
        assert _labels("A", "B") == {"A": "util", "B": "util"}
        assert models.asked == [(FIRST, ["A"]), (SECOND, ["A"]), (SECOND, ["B"])]


class TestPending:
    """Lo que se queda sin nota se juzga en la siguiente ejecución."""

    def test_unanswered_by_both(self, models):
        models.scores = {model: {"A": None} for model in MODELS}
        assert _labels("A", "B") == {"B": "util"}

    def test_without_quota_in_any_model(self, models, monkeypatch):
        monkeypatch.setattr(control, "BATCH", 1)
        models.errors = {model: RateLimitExceeded(3000) for model in MODELS}
        assert _labels("A", "B") == {}
        assert models.asked == [(FIRST, ["A"]), (SECOND, ["A"])]


class TestRequest:
    def test_votes_are_the_examples(self):
        examples = re.findall(r"^(SI|NO): (.+) — ", PROMPT, flags=re.M)
        assert examples == [
            ("SI" if v["voto"] == "util" else "NO", v["titulo"]) for v in VOTES
        ]
        assert {v["voto"] for v in VOTES} <= {"util", "contexto", "ruido"}

    def test_only_sends_the_opening(self, models, monkeypatch):
        sent = []
        monkeypatch.setattr(
            control, "ask_json", lambda model, system, user, **_: sent.append(user) or {}
        )
        list(judge([_item("Título\ncon salto", "palabra " * 150)]))
        assert sent[0] == "### 1\nTítulo con salto — " + " ".join(["palabra"] * 25)

    def test_batches(self, models):
        names = [f"N{i}" for i in range(BATCH + 1)]
        assert list(_labels(*names)) == names
        assert [len(asked) for _, asked in models.asked] == [BATCH, BATCH, 1, 1]
