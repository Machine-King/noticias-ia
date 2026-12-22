"""Embeddings multilingual con sentence-transformers.

Modelo: `paraphrase-multilingual-MiniLM-L12-v2` (~470 MB).
Dimensión: 384. Soporta español + inglés + 50 idiomas más.
Se usa para:
- Búsqueda semántica (frontend → RPC match_resumenes).
- Detección de duplicados cross-fuente (backend, ver dedup.py).
"""

from __future__ import annotations

import logging

log = logging.getLogger(__name__)

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
DIM = 384

_model = None


def _get_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer

        log.info("Cargando embeddings %s ...", MODEL_NAME)
        _model = SentenceTransformer(MODEL_NAME)
    return _model


def embed(text: str) -> list[float] | None:
    """Devuelve el embedding como list[float], o None si el texto está vacío.

    Antes devolvíamos vector de ceros, lo cual contamina pgvector: cosine
    contra (0,0,...,0) es indefinida y puede dar NaN en match_resumenes.
    """
    if not text or not text.strip():
        return None
    model = _get_model()
    vec = model.encode(text, normalize_embeddings=True)
    return vec.tolist()
