"""Cliente Supabase y operaciones sobre las tablas del proyecto."""

from __future__ import annotations

import logging
import os
from typing import Optional

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

log = logging.getLogger(__name__)

_client: Optional[Client] = None


def get_client() -> Client:
    """Crea el cliente Supabase la primera vez que se necesita."""
    global _client
    if _client is None:
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_KEY")
        if not url or not key:
            raise RuntimeError(
                "Faltan SUPABASE_URL y/o SUPABASE_SERVICE_KEY en el entorno (.env)."
            )
        _client = create_client(url, key)
    return _client


EXISTING_IDS_BATCH = 50


def _ids_in(table: str, id_urls: list[str]) -> set[str]:
    """Devuelve el subconjunto de id_urls que ya están en `table`.

    Trocea en batches porque PostgREST construye un query string con todos
    los URLs separados por coma; con muchas URLs largas (~200) se pasa de
    los ~2 KB que algunos proxies rechazan o trunca.
    """
    found: set[str] = set()
    for i in range(0, len(id_urls), EXISTING_IDS_BATCH):
        chunk = id_urls[i : i + EXISTING_IDS_BATCH]
        res = get_client().table(table).select("id_url").in_("id_url", chunk).execute()
        found.update(row["id_url"] for row in res.data or [])
    return found


def existing_ids(id_urls: list[str]) -> set[str]:
    """Devuelve el subconjunto de id_urls que ya están publicadas."""
    return _ids_in("resumenes", id_urls)


def insert_resumen(row: dict) -> bool:
    """Inserta un resumen. Usa upsert con `id_url` como conflict target
    para que sea idempotente: si por una race condition o un retry vemos
    el mismo id_url dos veces, no fallamos ni duplicamos.
    """
    try:
        (
            get_client()
            .table("resumenes")
            .upsert(row, on_conflict="id_url", ignore_duplicates=True)
            .execute()
        )
        return True
    except Exception:
        log.exception("Error insertando %s", row.get("id_url"))
        return False


# ---------- descartados ----------

def discarded_ids(id_urls: list[str]) -> Optional[set[str]]:
    """Devuelve el subconjunto de id_urls descartadas en otra ejecución.

    None si no se puede consultar (por ejemplo, falta crear la tabla). El
    scraper puede seguir sin esta memoria: solo gastará más cuota.
    """
    try:
        return _ids_in("descartados", id_urls)
    except Exception as e:
        log.warning("No se pudo leer `descartados` (¿falta ejecutar schema.sql?): %s", e)
        return None


def insert_descartado(id_url: str, motivo: str) -> None:
    """Recuerda un descarte. Si falla, el item se evaluará otra vez."""
    try:
        (
            get_client()
            .table("descartados")
            .upsert(
                {"id_url": id_url, "motivo": motivo},
                on_conflict="id_url",
                ignore_duplicates=True,
            )
            .execute()
        )
    except Exception as e:
        log.warning("No se pudo recordar el descarte de %s: %s", id_url, e)


# ---------- historias ----------

def recent_items(since: str) -> list[dict]:
    """Devuelve lo publicado desde `since` que tiene embedding, para agruparlo."""
    res = (
        get_client()
        .table("resumenes")
        .select("id,titulo,resumen,fuente,embedding,cluster_id")
        .gte("published_at", since)
        .not_.is_("embedding", "null")
        .order("published_at", desc=True)
        .execute()
    )
    return res.data or []


def join_cluster(cluster_id: int, ids: list[int], absorbed: list[int]) -> None:
    """Pasa a `cluster_id` esas noticias y los grupos que absorbe. Los grupos van
    enteros, porque pueden tener textos de hace más días."""
    for column, values in (("id", ids), ("cluster_id", absorbed)):
        if values:
            (
                get_client()
                .table("resumenes")
                .update({"cluster_id": cluster_id})
                .in_(column, values)
                .execute()
            )


# ---------- utilidad ----------

def unjudged_items(since: str, limit: int) -> Optional[list[dict]]:
    """Devuelve lo publicado desde `since` que aún no se ha juzgado, lo más
    nuevo primero.

    None si no se puede consultar (por ejemplo, faltan las columnas). El
    scraper puede seguir sin este control.
    """
    try:
        res = (
            get_client()
            .table("resumenes")
            .select("id,titulo,resumen")
            # Y no `utilidad`: los veredictos del primer control no llevan nota.
            .is_("juicio->nota", "null")
            .gte("created_at", since)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return res.data or []
    except Exception as e:
        log.warning("No se pudo leer `utilidad` (¿falta ejecutar schema.sql?): %s", e)
        return None


def save_judgement(item_id: int, verdict: dict) -> bool:
    """Guarda si una noticia es útil. Si falla, se juzgará otra vez."""
    try:
        get_client().table("resumenes").update(verdict).eq("id", item_id).execute()
        return True
    except Exception as e:
        log.warning("No se pudo guardar la utilidad de %s: %s", item_id, e)
        return False


# ---------- scraper_runs ----------

def start_run() -> Optional[int]:
    """Crea una fila en scraper_runs y devuelve el id."""
    try:
        res = get_client().table("scraper_runs").insert({}).execute()
        if res.data:
            return res.data[0]["id"]
    except Exception:
        log.exception("No se pudo iniciar scraper_run")
    return None


def finish_run(run_id: int, **stats) -> None:
    """Cierra una fila en scraper_runs con las estadísticas finales."""
    if run_id is None:
        return
    try:
        from datetime import datetime, timezone
        stats["finished_at"] = datetime.now(tz=timezone.utc).isoformat()
        get_client().table("scraper_runs").update(stats).eq("id", run_id).execute()
    except Exception:
        log.exception("No se pudo cerrar scraper_run %s", run_id)
