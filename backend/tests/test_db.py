"""Tests de las consultas por id_url, con un cliente de Supabase falso."""

from types import SimpleNamespace

import pytest

import db


class FakeClient:
    """Imita la cadena table().select().in_().execute() y el upsert."""

    def __init__(self, tables: dict[str, set[str]]):
        self.tables = tables
        self.batches: list[int] = []

    def table(self, name: str) -> "FakeClient":
        self.name = name
        return self

    def select(self, _columns: str) -> "FakeClient":
        return self

    def in_(self, _column: str, values: list[str]) -> "FakeClient":
        self.batches.append(len(values))
        self.found = [v for v in values if v in self._rows()]
        return self

    def upsert(self, row: dict, **_options) -> "FakeClient":
        self._rows().add(row["id_url"])
        self.found = []
        return self

    def execute(self) -> SimpleNamespace:
        return SimpleNamespace(data=[{"id_url": u} for u in self.found])

    def _rows(self) -> set[str]:
        if self.name not in self.tables:
            raise RuntimeError(f"Could not find the table '{self.name}'")
        return self.tables[self.name]


@pytest.fixture
def client(monkeypatch):
    fake = FakeClient({"resumenes": {"a"}, "descartados": {"b"}})
    monkeypatch.setattr(db, "get_client", lambda: fake)
    return fake


def test_each_function_reads_its_own_table(client):
    assert db.existing_ids(["a", "b", "c"]) == {"a"}
    assert db.discarded_ids(["a", "b", "c"]) == {"b"}


def test_large_lists_are_split_in_batches(client):
    urls = [str(n) for n in range(db.EXISTING_IDS_BATCH + 1)]
    db.existing_ids(urls)
    assert client.batches == [db.EXISTING_IDS_BATCH, 1]


def test_discarded_item_is_found_later(client):
    db.insert_descartado("nuevo", "tema")
    assert db.discarded_ids(["nuevo"]) == {"nuevo"}


def test_missing_table_does_not_break_the_scraper(client):
    del client.tables["descartados"]
    assert db.discarded_ids(["a"]) is None
    db.insert_descartado("a", "tema")  # no debe lanzar


def test_existing_ids_does_not_hide_errors(client):
    # Devolver un conjunto vacío reprocesaría todo lo ya publicado.
    del client.tables["resumenes"]
    with pytest.raises(RuntimeError):
        db.existing_ids(["a"])


def test_usefulness_waits_for_its_columns(monkeypatch):
    # Entre actualizar el código y ejecutar schema.sql, el scraper debe seguir.
    def no_columns():
        raise RuntimeError("column resumenes.utilidad does not exist")

    monkeypatch.setattr(db, "get_client", no_columns)
    assert db.unjudged_items("2026-12-16", 10) is None
    assert db.save_judgement(1, {"utilidad": "util"}) is False


class TestJoinCluster:
    @pytest.fixture
    def updates(self, monkeypatch):
        """Imita table().update().in_().execute() y apunta lo que se ejecuta."""
        done = []

        class Query:
            def table(self, name):
                return self

            def update(self, values):
                self.values = values
                return self

            def in_(self, column, ids):
                self.where = (column, ids)
                return self

            def execute(self):
                done.append((self.values, *self.where))

        monkeypatch.setattr(db, "get_client", Query)
        return done

    def test_moves_the_texts_and_the_absorbed_groups(self, updates):
        db.join_cluster(2, [7, 8], [5])
        assert updates == [
            ({"cluster_id": 2}, "id", [7, 8]),
            ({"cluster_id": 2}, "cluster_id", [5]),
        ]

    def test_asks_nothing_when_a_list_is_empty(self, updates):
        db.join_cluster(2, [7], [])
        db.join_cluster(3, [], [5])
        assert [where for _, *where in updates] == [["id", [7]], ["cluster_id", [5]]]
