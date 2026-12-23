"""Tests de la agrupación por historia, con una base de datos en memoria."""

import json

import numpy as np
import pytest

import dedup


class FakeDb:
    """Las filas de `resumenes` y los cambios que pide la agrupación."""

    def __init__(self):
        self.rows: list[dict] = []
        self.calls: list[tuple[int, list[int], list[int]]] = []

    def recent_items(self, _since: str) -> list[dict]:
        return self.rows

    def join_cluster(self, cluster_id: int, ids: list[int], absorbed: list[int]):
        self.calls.append((cluster_id, sorted(ids), absorbed))

    def add(self, id, cosine, text, outlet=None, cluster_id=None):
        """Añade una noticia. `cosine` es el parecido de su embedding con los de
        las demás que lo tengan igual; con 0, va de otro tema."""
        vector = np.zeros(20)
        vector[0] = cosine**0.5
        vector[len(self.rows) + 1] = (1 - cosine) ** 0.5
        self.rows.append(
            {
                "id": id,
                "titulo": text,
                "resumen": text,
                "fuente": outlet or f"Medio {id}",
                "embedding": json.dumps(vector.tolist()),
                "cluster_id": cluster_id,
            }
        )


@pytest.fixture
def db(monkeypatch):
    fake = FakeDb()
    monkeypatch.setattr(dedup, "recent_items", fake.recent_items)
    monkeypatch.setattr(dedup, "join_cluster", fake.join_cluster)
    # Otras noticias de la semana: con ellas hay palabras corrientes y raras.
    fake.add(901, 0, "Google cambia el buscador de su móvil para los menores")
    fake.add(902, 0, "Meta abre un centro de datos en Texas con energía solar")
    fake.add(903, 0, "Nvidia presenta el chip de la próxima generación de coches")
    return fake


PROTON = "Proton lanza Translate, el traductor privado"


def test_joins_the_same_story_from_two_outlets(db):
    db.add(7, 0.8, PROTON)
    db.add(5, 0.8, "Translate de Proton, un traductor privado para el navegador")
    dedup.group_recent()
    assert db.calls == [(5, [5, 7], [])]


def test_same_topic_with_other_names_is_another_story(db):
    db.add(5, 0.8, "Roban los datos de Renfe con un correo falso")
    db.add(7, 0.8, "Un fallo de Booking expone las reservas de sus clientes")
    dedup.group_recent()
    assert db.calls == []


def test_same_names_in_another_topic_is_another_story(db):
    db.add(5, 0.2, "OpenAI lanza Voyager para las empresas")
    db.add(7, 0.2, "Voyager, la sonda de la NASA, cumple medio siglo")
    dedup.group_recent()
    assert db.calls == []


def test_a_new_text_joins_the_existing_group(db):
    db.add(5, 0.8, PROTON, cluster_id=3)
    db.add(6, 0.8, "Proton lanza Translate, su traductor privado", cluster_id=3)
    db.add(8, 0.8, "Translate es el traductor privado que lanza Proton")
    dedup.group_recent()
    assert db.calls == [(3, [8], [])]


def test_two_groups_of_the_same_story_become_one(db):
    db.add(5, 0.8, PROTON, cluster_id=5)
    db.add(6, 0.8, "Proton lanza Translate, su traductor privado", cluster_id=2)
    dedup.group_recent()
    assert db.calls == [(2, [], [5])]


def test_writes_nothing_when_groups_are_up_to_date(db):
    db.add(5, 0.8, PROTON, cluster_id=5)
    db.add(6, 0.8, "Proton lanza Translate, su traductor privado", cluster_id=5)
    dedup.group_recent()
    assert db.calls == []


def test_groups_are_never_undone(db):
    db.add(5, 0, "Roban los datos de Renfe con un correo falso", cluster_id=5)
    db.add(7, 0, "Un fallo de Booking expone las reservas", cluster_id=5)
    dedup.group_recent()
    assert db.calls == []


def test_one_outlet_needs_more_likeness_with_itself(db):
    db.add(5, 0.8, "Meta lleva Muse a las gafas", outlet="TechCrunch")
    db.add(7, 0.8, "Muse ya crea imágenes, anuncia Meta", outlet="TechCrunch")
    same = dedup._similarity(db.rows)[3, 4]
    db.rows[-1]["fuente"] = "The Verge"
    assert dedup._similarity(db.rows)[3, 4] == pytest.approx(same + dedup.SAME_OUTLET)


def test_versions_count_as_words(db):
    db.add(5, 0.8, "Anthropic lanza Opus 5.6")
    db.add(7, 0.8, "Anthropic estrena Opus 5.6")
    db.add(8, 0.8, "Anthropic retira Opus 5.5")
    similarity = dedup._similarity(db.rows)
    assert similarity[3, 4] > similarity[3, 5]


def test_a_text_between_two_stories_does_not_join_them():
    # 0 y 1 cuentan una historia; 2 y 3, otra; 4 se parece a las dos.
    similarity = np.full((5, 5), 0.5)
    similarity[0, 1] = similarity[1, 0] = 1.4
    similarity[2, 3] = similarity[3, 2] = 1.3
    similarity[4, :2] = similarity[:2, 4] = 1.2
    similarity[4, 2:4] = similarity[2:4, 4] = 1.1
    assert dedup._merge([[0], [1], [2], [3], [4]], similarity) == [[0, 1, 4], [2, 3]]


@pytest.mark.parametrize("kept", [0, 1])
def test_a_week_with_almost_no_news(db, kept):
    db.rows = db.rows[:kept]
    dedup.group_recent()
    assert db.calls == []
