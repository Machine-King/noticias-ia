"""Detección de duplicados cross-fuente vía cosine similarity en pgvector.

Cuando un nuevo resumen se va a insertar:
1. Calculamos su embedding.
2. Buscamos en Supabase los items recientes con similitud > THRESHOLD.
3. Si hay match, asignamos el mismo cluster_id.
4. Si no, asignamos un nuevo cluster_id (max+1) o dejamos NULL.

Items en el mismo cluster representan la misma "historia" cubierta por
varias fuentes. El frontend agrupa la card principal y muestra "+N fuentes".
"""

from __future__ import annotations

import logging
from typing import Optional

from db import get_client

log = logging.getLogger(__name__)

SIMILARITY_THRESHOLD = 0.85
LOOKBACK_DAYS = 7  # solo agrupamos historias recientes


def find_cluster_id(embedding: list[float]) -> Optional[int]:
    """Devuelve el cluster_id de un item ya existente similar, o None."""
    client = get_client()
    try:
        res = client.rpc(
            "match_resumenes",
            {
                "query_embedding": embedding,
                "match_count": 1,
                "similarity_min": SIMILARITY_THRESHOLD,
            },
        ).execute()
        rows = res.data or []
        if not rows:
            return None
        top = rows[0]
        if top.get("cluster_id"):
            return top["cluster_id"]
        # No tiene cluster aún: lo creamos con su propio ID.
        new_id = top["id"]
        client.table("resumenes").update({"cluster_id": new_id}).eq("id", new_id).execute()
        return new_id
    except Exception:
        log.exception("Error buscando cluster")
        return None
