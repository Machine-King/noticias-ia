"""Pytest setup: añade el directorio backend al sys.path para que los
tests puedan importar `scraper`, `sources`, etc., sin instalar el paquete.
También define variables dummy de Supabase para que `db` no falle al importarse."""

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("SUPABASE_URL", "https://dummy.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "dummy_key_for_tests")
