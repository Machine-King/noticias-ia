"""Detección de duplicados cross-fuente vía cosine similarity en pgvector.

Cuando un nuevo resumen se va a insertar:
1. Calculamos su embedding.
2. Buscamos en Supabase los items con similitud >= SIMILARITY_THRESHOLD.
3. Nos quedamos con el más parecido de los publicados con LOOKBACK_DAYS de
   margen: sin ese límite, un tema del que se habla todo el año acaba en un
   solo grupo que no deja de crecer.
4. Si hay match, asignamos el mismo cluster_id. Si no, lo dejamos NULL.

Items en el mismo cluster representan la misma "historia" cubierta por
varias fuentes. El frontend agrupa la card principal y muestra "+N fuentes".
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from db import get_client

log = logging.getLogger(__name__)

SIMILARITY_THRESHOLD = 0.85
LOOKBACK_DAYS = 7  # margen entre dos textos de la misma historia
# La RPC ordena por parecido, no por fecha: pedimos de sobra para que los textos
# antiguos no dejen fuera a los recientes.
MAX_CANDIDATES = 200


def _parse_date(value: Optional[str]) -> Optional[datetime]:
    """Fecha ISO con zona horaria (UTC si no la trae), o None si no se entiende."""
    if not value:
        return None
    try:
        date = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)


def _same_days(row: dict, published: datetime) -> bool:
    date = _parse_date(row.get("published_at"))
    return date is not None and abs(date - published) <= timedelta(days=LOOKBACK_DAYS)


def find_cluster_id(
    embedding: list[float], published_at: Optional[str] = None
) -> Optional[int]:
    """Devuelve el cluster_id de un item similar publicado en los mismos días,
    o None. Sin `published_at`, cuenta desde hoy."""
    published = _parse_date(published_at) or datetime.now(timezone.utc)
    client = get_client()
    try:
        res = client.rpc(
            "match_resumenes",
            {
                "query_embedding": embedding,
                "match_count": MAX_CANDIDATES,
                "similarity_min": SIMILARITY_THRESHOLD,
            },
        ).execute()
        # Vienen ordenados por parecido: el primero que cumple es el mejor.
        top = next((r for r in res.data or [] if _same_days(r, published)), None)
        if top is None:
            return None
        if top.get("cluster_id"):
            return top["cluster_id"]
        # No tiene cluster aún: lo creamos con su propio ID.
        new_id = top["id"]
        client.table("resumenes").update({"cluster_id": new_id}).eq("id", new_id).execute()
        return new_id
    except Exception:
        log.exception("Error buscando cluster")
        return None
