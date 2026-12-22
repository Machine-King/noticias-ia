"""Tests de la agrupación por historia, con un cliente de Supabase falso."""

from types import SimpleNamespace

import pytest

import dedup

PUBLISHED = "2026-12-18T10:00:00+00:00"


class FakeClient:
    """Imita rpc().execute() y table().update().eq().execute()."""

    def __init__(self, rows: list[dict]):
        self.rows = rows
        self.updates: list[tuple[int, dict]] = []

    def rpc(self, _name: str, params: dict) -> "FakeClient":
        self.found = self.rows[: params["match_count"]]
        return self

    def table(self, _name: str) -> "FakeClient":
        return self

    def update(self, values: dict) -> "FakeClient":
        self.values = values
        return self

    def eq(self, _column: str, value: int) -> "FakeClient":
        self.updates.append((value, self.values))
        self.found = []
        return self

    def execute(self) -> SimpleNamespace:
        return SimpleNamespace(data=self.found)


@pytest.fixture
def client(monkeypatch):
    fake = FakeClient([])
    monkeypatch.setattr(dedup, "get_client", lambda: fake)
    return fake


def row(id: int, published_at: str | None, cluster_id: int | None = None) -> dict:
    return {"id": id, "published_at": published_at, "cluster_id": cluster_id}


def test_joins_the_group_of_a_recent_match(client):
    client.rows = [row(5, "2026-12-16T08:00:00+00:00", cluster_id=3)]
    assert dedup.find_cluster_id([0.1], PUBLISHED) == 3
    assert client.updates == []


def test_starts_a_group_when_the_match_has_none(client):
    client.rows = [row(5, "2026-12-16T08:00:00+00:00")]
    assert dedup.find_cluster_id([0.1], PUBLISHED) == 5
    assert client.updates == [(5, {"cluster_id": 5})]


def test_ignores_a_match_from_other_months(client):
    client.rows = [row(5, "2026-10-21T08:00:00+00:00", cluster_id=3)]
    assert dedup.find_cluster_id([0.1], PUBLISHED) is None
    assert client.updates == []


def test_prefers_a_recent_match_over_a_closer_old_one(client):
    client.rows = [
        row(1, "2026-10-21T08:00:00+00:00", cluster_id=1),
        row(9, "2026-12-17T08:00:00+00:00", cluster_id=8),
    ]
    assert dedup.find_cluster_id([0.1], PUBLISHED) == 8


@pytest.mark.parametrize(
    ("published_at", "expected"),
    [
        ("2026-12-11T10:00:00Z", 3),
        ("2026-12-11T09:59:59Z", None),
        ("2026-12-25T10:00:00Z", 3),
        (None, None),
    ],
)
def test_limit_is_seven_days_each_way(client, published_at, expected):
    client.rows = [row(5, published_at, cluster_id=3)]
    assert dedup.find_cluster_id([0.1], PUBLISHED) == expected


def test_without_a_date_counts_from_today(client):
    client.rows = [row(5, "2020-01-01T00:00:00+00:00", cluster_id=3)]
    assert dedup.find_cluster_id([0.1]) is None
