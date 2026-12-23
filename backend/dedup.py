"""Junta las noticias que cuentan lo mismo.

Al final de cada ejecución se comparan entre sí los textos de la última semana, y
los de la misma historia pasan a compartir `cluster_id` (NULL si va sola). La web
enseña el más reciente de cada grupo, con los demás medios que la cuentan.

El parecido entre dos textos suma dos medidas:
- El coseno de sus embeddings: hablan del mismo tema, aunque cambien las palabras.
- Las palabras que comparten, que cuentan más cuanto menos salen esa semana
  (TF-IDF): hablan de los mismos nombres. Sin ella, dos lanzamientos de la misma
  empresa parecen la misma noticia.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from db import join_cluster, recent_items

log = logging.getLogger(__name__)

WINDOW = timedelta(days=7)
# Elegido con dos semanas de noticias agrupadas a mano (diciembre de 2026).
THRESHOLD = 0.98
# Un medio no suele contar dos veces lo mismo: lo segundo será otra novedad.
SAME_OUTLET = 0.1
# Palabras y versiones: sin el punto, «Opus 5.6» y «Opus 5.5» serían lo mismo.
WORD = r"\w+(?:\.\w+)*"


def _similarity(rows: list[dict]) -> np.ndarray:
    """Parecido de cada texto con cada uno de los demás."""
    vectors = np.array([json.loads(r["embedding"]) for r in rows])
    words = TfidfVectorizer(
        token_pattern=WORD, strip_accents="unicode", sublinear_tf=True
    ).fit_transform([f"{r['titulo']}. {r['resumen']}" for r in rows])
    outlets = np.array([r["fuente"] for r in rows])
    return (
        vectors @ vectors.T
        + (words @ words.T).toarray()
        - SAME_OUTLET * (outlets[:, None] == outlets)
    )


def _merge(groups: list[list[int]], similarity: np.ndarray) -> list[list[int]]:
    """Une los dos grupos que más se parecen de media, y repite mientras se
    parezcan bastante. Al contar la media, un texto a medio camino entre dos
    historias no las convierte en una sola."""
    groups = list(groups)
    while len(groups) > 1:
        share = np.zeros((len(groups), len(similarity)))
        for row, group in zip(share, groups):
            row[group] = 1 / len(group)
        means = share @ similarity @ share.T
        np.fill_diagonal(means, 0)
        a, b = sorted(np.unravel_index(means.argmax(), means.shape))
        if means[a, b] < THRESHOLD:
            break
        groups[a] = groups[a] + groups.pop(b)
    return groups


def group_recent() -> None:
    """Junta las noticias de la última semana que cuentan lo mismo. Los grupos
    que ya hay pueden crecer y unirse, pero no se deshacen."""
    rows = recent_items((datetime.now(timezone.utc) - WINDOW).isoformat())
    if len(rows) < 2:
        return

    known: dict[int, list[int]] = {}
    for i, row in enumerate(rows):
        known.setdefault(row["cluster_id"] or -row["id"], []).append(i)

    changed = 0
    for group in _merge(list(known.values()), _similarity(rows)):
        members = [rows[i] for i in group]
        loose = [m["id"] for m in members if m["cluster_id"] is None]
        clusters = sorted({m["cluster_id"] for m in members} - {None})
        if len(members) == 1 or (not loose and len(clusters) == 1):
            continue
        cluster_id, *absorbed = clusters or [min(loose)]
        join_cluster(cluster_id, loose, absorbed)
        changed += 1
    log.info("Agrupación: %d historias con textos nuevos", changed)
