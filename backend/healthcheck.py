"""Comprueba que todas las fuentes configuradas responden y traen entradas.

Útil tras editar `sources.py` y antes de programar la tarea, para detectar
feeds rotos o canales con channel_id mal copiado.

Uso:
    python healthcheck.py
"""

from __future__ import annotations

import sys
import time

from extract import fetch_feed
from sources import RSS_FEEDS, YOUTUBE_CHANNELS, youtube_feed_url


def check(name: str, url: str) -> tuple[bool, int, str]:
    t0 = time.perf_counter()
    try:
        n = len(fetch_feed(url).entries)
    except Exception as e:
        return False, 0, f"{time.perf_counter() - t0:.1f}s · {e}"
    return True, n, f"{time.perf_counter() - t0:.1f}s · {n} entradas"


def main() -> int:
    print("=== RSS portales ===")
    fails: list[str] = []
    for feed in RSS_FEEDS:
        ok, _, info = check(feed["name"], feed["url"])
        marker = "OK " if ok else "FAIL"
        print(f"  [{marker}] {feed['name']:<25} {info}")
        if not ok:
            fails.append(feed["name"])

    print("\n=== Canales YouTube ===")
    for ch in YOUTUBE_CHANNELS:
        ok, _, info = check(ch["name"], youtube_feed_url(ch["channel_id"]))
        marker = "OK " if ok else "FAIL"
        print(f"  [{marker}] {ch['name']:<25} {info}")
        if not ok:
            fails.append(ch["name"])

    total = len(RSS_FEEDS) + len(YOUTUBE_CHANNELS)
    print(f"\n{total - len(fails)}/{total} fuentes OK")
    if fails:
        print("Fuentes con problemas:", ", ".join(fails))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
