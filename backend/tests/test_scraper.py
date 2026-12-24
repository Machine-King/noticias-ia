"""Tests del scraper (no requieren red, LLM, BD ni torch)."""

import sys
from datetime import datetime, timedelta, timezone
from time import struct_time
from types import SimpleNamespace

import pytest

import scraper
from scraper import (
    YOUTUBE_VIDEO_ID_RE,
    clean_text,
    find_image,
    is_recent,
    mentions_ai,
    parse_published,
)


# ---------- clean_text ----------

class TestCleanText:
    def test_strips_html_tags(self):
        assert clean_text("<p>Hola <b>mundo</b></p>") == "Hola mundo"

    def test_removes_urls(self):
        out = clean_text("Mira esto https://example.com/foo y luego nada")
        assert "http" not in out
        assert "Mira esto" in out

    def test_collapses_whitespace(self):
        assert clean_text("a\n\n   b\t\tc") == "a b c"

    def test_handles_empty_string(self):
        assert clean_text("") == ""

    def test_handles_none(self):
        assert clean_text(None) == ""  # type: ignore[arg-type]

    def test_preserves_accents_and_punct(self):
        out = clean_text("¿Qué tal? ¡Genial! España, año 2026.")
        assert "Qué" in out
        assert "España" in out


# ---------- parse_published ----------

def _struct_time_for(dt: datetime) -> struct_time:
    return dt.timetuple()


class TestParsePublished:
    def test_returns_iso_for_recent_date(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(hours=2)
        entry = {"published_parsed": _struct_time_for(dt)}
        out = parse_published(entry)
        assert out is not None
        assert "T" in out  # ISO 8601

    def test_keeps_the_utc_time(self):
        # Los feeds dan la hora en UTC, y el PC que recoge los videos no está en UTC.
        dt = datetime.now(tz=timezone.utc).replace(microsecond=0) - timedelta(hours=2)
        entry = {"published_parsed": _struct_time_for(dt)}
        assert parse_published(entry) == dt.isoformat()

    def test_skips_far_future(self):
        dt = datetime.now(tz=timezone.utc) + timedelta(days=30)
        entry = {"published_parsed": _struct_time_for(dt)}
        assert parse_published(entry) is None

    def test_skips_far_past(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(days=365 * 20)
        entry = {"published_parsed": _struct_time_for(dt)}
        assert parse_published(entry) is None

    def test_falls_back_to_updated(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(days=1)
        entry = {"published_parsed": None, "updated_parsed": _struct_time_for(dt)}
        assert parse_published(entry) is not None

    def test_no_dates(self):
        assert parse_published({}) is None


# ---------- YOUTUBE_VIDEO_ID_RE ----------

class TestYouTubeVideoIdRegex:
    @pytest.mark.parametrize(
        "url,expected",
        [
            ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"),
            ("https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
            ("https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
            (
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
                "dQw4w9WgXcQ",
            ),
        ],
    )
    def test_matches_common_formats(self, url, expected):
        m = YOUTUBE_VIDEO_ID_RE.search(url)
        assert m is not None
        assert m.group(1) == expected

    def test_no_match_for_random_url(self):
        assert YOUTUBE_VIDEO_ID_RE.search("https://example.com/foo") is None


# ---------- find_image ----------

class TestFindImage:
    def test_picks_media_content(self):
        entry = {"media_content": [{"url": "https://x.com/img.jpg"}]}
        assert find_image(entry) == "https://x.com/img.jpg"

    def test_picks_media_thumbnail(self):
        entry = {"media_thumbnail": [{"url": "https://x.com/thumb.jpg"}]}
        assert find_image(entry) == "https://x.com/thumb.jpg"

    def test_picks_image_link(self):
        entry = {
            "links": [
                {"href": "https://x.com/page", "type": "text/html"},
                {"href": "https://x.com/img.png", "type": "image/png"},
            ]
        }
        assert find_image(entry) == "https://x.com/img.png"

    def test_returns_none_when_no_image(self):
        assert find_image({"links": []}) is None


class TestIsRecent:
    """Filtra items con más de MAX_ITEM_AGE (7 días) de antigüedad."""

    def test_recent_iso_passes(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(hours=2)
        assert is_recent(dt.isoformat()) is True

    def test_six_days_passes(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(days=6)
        assert is_recent(dt.isoformat()) is True

    def test_eight_days_rejected(self):
        dt = datetime.now(tz=timezone.utc) - timedelta(days=8)
        assert is_recent(dt.isoformat()) is False

    def test_none_passes_by_default(self):
        # Cuando el feed no trae fecha, asumimos reciente.
        assert is_recent(None) is True

    def test_invalid_string_passes(self):
        # Si no podemos parsear, no rechazamos por la duda.
        assert is_recent("not-a-date") is True

    def test_z_suffix_iso(self):
        # Algunos feeds usan "Z" en lugar de "+00:00".
        dt = datetime.now(tz=timezone.utc) - timedelta(days=1)
        iso_with_z = dt.isoformat().replace("+00:00", "Z")
        assert is_recent(iso_with_z) is True


# ---------- Filtro de tema ----------

class TestMentionsAi:
    @pytest.mark.parametrize(
        "title,text",
        [
            ("La IA resuelve un problema de 170 años", ""),
            ("Novedades", "usa inteligencia artificial para resumir"),
            ("Claude Code: 10 trucos para programar mejor", ""),
            ("", "powered by AI."),
            ("", "modelos como GPT-5"),
            ("", "varias IAs compiten"),
        ],
    )
    def test_detects_mentions(self, title, text):
        assert mentions_ai(title, text) is True

    @pytest.mark.parametrize(
        "text",
        [
            "La policía vigila la vía cada día en Asia",  # "ia" dentro de palabra
            "Airbus y Dubái firman un acuerdo",  # "ai" dentro de palabra
            "Los mejores televisores para esta Navidad",
        ],
    )
    def test_ignores_other_topics(self, text):
        assert mentions_ai("", text) is False


AI_TEXT = "La inteligencia artificial " + "avanza " * 150
OTHER_TEXT = "El nuevo televisor " + "brilla " * 150


def _item(n: int = 1) -> dict:
    return {
        "tipo": "noticia",
        "id_url": f"https://x.com/{n}",
        "titulo": "Título",
        "fuente": "X",
    }


def _video(description: str = "") -> dict:
    return {
        **_item(),
        "tipo": "video",
        "_video_id": "abcdefghijk",
        "_description": description,
    }


@pytest.fixture
def env(monkeypatch):
    """Pipeline con red, LLM y BD simulados."""
    env = SimpleNamespace(
        texts={},
        transcript="",
        llm={
            "fallo": False,
            "relevante": True,
            "titulo": "",
            "resumen": "Un resumen.",
            "categoria": "producto",
            "quality": "ok",
            "needs_review": False,
        },
        llm_calls=0,
        llm_args=(),
        llm_kwargs={},
        inserted=[],
        remembered={},
    )

    def fake_llm(*args, **kwargs):
        env.llm_calls += 1
        env.llm_args = args
        env.llm_kwargs = kwargs
        return env.llm

    monkeypatch.setattr(
        scraper, "fetch_article", lambda url: (env.texts.get(url, AI_TEXT), None)
    )
    monkeypatch.setattr(scraper, "fetch_transcript", lambda video_id: env.transcript)
    monkeypatch.setattr(scraper, "llm_process", fake_llm)
    monkeypatch.setattr(
        scraper, "insert_resumen", lambda row: env.inserted.append(row) or True
    )
    monkeypatch.setattr(scraper, "insert_descartado", env.remembered.__setitem__)
    env.pipe = scraper.Pipeline(allowed_langs=None, do_embed=False)
    return env


@pytest.fixture
def run_env(env, monkeypatch):
    """Además, un feed con dos noticias y las tablas de control simuladas,
    sin nada pendiente de juzgar."""
    env.saved = {}
    env.discarded = set()
    monkeypatch.setattr(scraper, "RSS_FEEDS", [{"name": "X", "url": "u"}])
    monkeypatch.setattr(scraper, "discover_news", lambda feed: [_item(1), _item(2)])
    monkeypatch.setattr(scraper, "existing_ids", lambda ids: set())
    monkeypatch.setattr(scraper, "discarded_ids", lambda ids: env.discarded)
    monkeypatch.setattr(scraper, "unjudged_items", lambda since, limit: [])
    monkeypatch.setattr(scraper, "start_run", lambda: 1)
    monkeypatch.setattr(scraper, "finish_run", lambda run_id, **s: env.saved.update(s))
    return env


# ---------- discover_news ----------

class TestSourceTags:
    @pytest.fixture
    def titles(self, monkeypatch):
        """Títulos que deja pasar una fuente con la configuración dada."""
        entries = [
            {"title": "Lanzamiento", "link": "https://x.com/1", "tags": [{"term": "Product"}]},
            {"title": "Cliente", "link": "https://x.com/2", "tags": [{"term": "Startup"}]},
            {"title": "Sin etiqueta", "link": "https://x.com/3"},
        ]
        monkeypatch.setattr(
            scraper, "fetch_feed", lambda url: SimpleNamespace(entries=entries)
        )
        return lambda **config: [
            item["titulo"]
            for item in scraper.discover_news({"name": "X", "url": "u", **config})
        ]

    def test_only_the_chosen_tags(self, titles):
        assert titles(tags=["Product", "Release"]) == ["Lanzamiento"]

    def test_everything_without_tags(self, titles):
        assert titles() == ["Lanzamiento", "Cliente", "Sin etiqueta"]


class TestFeedArticle:
    @pytest.mark.parametrize("words,complete", [(300, True), (299, False)])
    def test_a_teaser_is_not_an_article(self, words, complete):
        entry = {"content": [{"value": "<p>" + "IA " * words + "</p>"}]}
        assert bool(scraper.feed_article(entry)) is complete

    def test_feed_without_content(self):
        assert scraper.feed_article({}) == ""

    def test_replaces_a_page_that_cannot_be_read(self, env):
        env.texts["https://x.com/1"] = ""
        assert env.pipe.process({**_item(), "_feed_text": AI_TEXT})
        assert "_feed_text" not in env.inserted[0]


class TestSpanishTitle:
    def test_translated_title_is_published(self, env):
        env.llm["titulo"] = "Título traducido"
        assert env.pipe.process(_item())
        assert env.inserted[0]["titulo"] == "Título traducido"

    @pytest.mark.parametrize("item,es_video", [(_item(), False), (_video(), True)])
    def test_only_videos_ask_for_their_own(self, env, item, es_video):
        env.transcript = AI_TEXT
        assert env.pipe.process(item)
        assert env.llm_kwargs == {"es_video": es_video}

    def test_original_title_without_translation(self, env):
        assert env.pipe.process(_item())
        assert env.inserted[0]["titulo"] == "Título"


class TestTopicFilter:
    def test_no_mention_is_skipped_without_calling_llm(self, env):
        env.texts["https://x.com/1"] = OTHER_TEXT
        assert env.pipe.process(_item()) is False
        assert env.llm_calls == 0
        assert env.pipe.off_topic == 1
        assert env.inserted == []

    def test_llm_can_discard_passing_mentions(self, env):
        env.llm.update(relevante=False, resumen="", quality="baja")
        assert env.pipe.process(_item()) is False
        assert env.pipe.off_topic == 1
        assert env.inserted == []

    def test_relevant_item_is_inserted(self, env):
        assert env.pipe.process(_item()) is True
        assert env.pipe.off_topic == 0
        # `relevante` no es una columna de la tabla: si se cuela, falla el insert.
        assert "relevante" not in env.inserted[0]

    @pytest.mark.parametrize("extra", [{"published_at": "2026-12-16T17:39:19+00:00"}, {}])
    def test_llm_receives_the_publication_date(self, env, extra):
        env.pipe.process({**_item(), **extra})
        assert env.llm_args[-1] == extra.get("published_at")

    def test_llm_failure_is_not_off_topic(self, env):
        env.llm.update(fallo=True, resumen="", quality="baja", needs_review=True)
        assert env.pipe.process(_item()) is False
        assert env.pipe.off_topic == 0

    def test_run_reports_off_topic_apart_from_errors(self, run_env):
        run_env.texts["https://x.com/1"] = OTHER_TEXT
        scraper.run(do_embed=False, only="news")
        assert run_env.saved["insertados"] == 1
        assert run_env.saved["errores"] == 0
        assert run_env.saved["notas"] == "fuera de tema: 1"


# ---------- Memoria de descartados ----------

URL = "https://x.com/1"


class TestDiscardMemory:
    def test_remembers_article_without_ai(self, env):
        env.texts[URL] = OTHER_TEXT
        env.pipe.process(_item())
        assert env.remembered == {URL: "tema"}

    @pytest.mark.parametrize(
        "verdict,motivo",
        [
            ({"relevante": False, "resumen": ""}, "tema"),
            ({"quality": "baja"}, "calidad"),
        ],
    )
    def test_remembers_llm_rejection(self, env, verdict, motivo):
        env.llm.update(verdict)
        env.pipe.process(_item())
        assert env.remembered == {URL: motivo}

    def test_remembers_video_judged_by_transcript(self, env):
        env.transcript = OTHER_TEXT
        env.pipe.process(_video())
        assert env.remembered == {URL: "tema"}

    def test_published_item_is_not_remembered(self, env):
        assert env.pipe.process(_item()) is True
        assert env.remembered == {}

    def test_llm_failure_is_retried(self, env):
        # Si Groq cae un día, recordarlo borraría todas sus noticias.
        env.llm.update(fallo=True, resumen="", quality="baja")
        env.pipe.process(_item())
        assert env.remembered == {}

    @pytest.mark.parametrize("relevante", [True, False])
    @pytest.mark.parametrize("description", [AI_TEXT, OTHER_TEXT])
    def test_video_without_transcript_is_retried(self, env, description, relevante):
        # YouTube puede dejar de bloquear la transcripción mañana.
        env.llm.update(relevante=relevante, resumen="", quality="baja")
        assert env.pipe.process(_video(description)) is False
        assert env.remembered == {}

    @pytest.mark.parametrize(
        "page",
        [
            "Acepta las cookies " + "para continuar " * 20,  # muro, no artículo
            "Error",
            "",
        ],
    )
    def test_almost_empty_page_is_retried(self, env, page):
        env.texts[URL] = page
        assert env.pipe.process(_item()) is False
        assert env.remembered == {}

    def test_run_skips_remembered_items(self, run_env):
        run_env.discarded = {URL}
        scraper.run(do_embed=False, only="news")
        assert run_env.llm_calls == 1
        assert [r["id_url"] for r in run_env.inserted] == ["https://x.com/2"]
        assert run_env.saved["nuevos"] == 1

    def test_run_works_without_the_table(self, run_env):
        # Entre actualizar el código y crear la tabla, todo debe seguir igual.
        run_env.texts[URL] = OTHER_TEXT
        run_env.discarded = None
        scraper.run(do_embed=False, only="news")
        assert run_env.saved["insertados"] == 1
        assert run_env.remembered == {}
        assert "sin memoria de descartados" in run_env.saved["notas"]


# ---------- Control de utilidad ----------

class TestUsefulness:
    """Las noticias ya están publicadas: si este control falla, la ejecución
    sigue siendo buena y se anota lo que queda por juzgar."""

    @pytest.fixture
    def run(self, run_env, monkeypatch):
        """Ejecuta el scraper con dos noticias pendientes de juzgar."""
        run_env.judged = {}
        monkeypatch.setattr(
            scraper, "unjudged_items", lambda since, limit: [{"id": 1}, {"id": 2}]
        )
        monkeypatch.setattr(
            scraper, "judge", lambda items: ((i["id"], {"utilidad": "util"}) for i in items)
        )
        monkeypatch.setattr(
            scraper,
            "save_judgement",
            lambda item_id, verdict: run_env.judged.update({item_id: verdict}) or True,
        )
        return lambda: scraper.run(do_embed=False, only="news")

    def test_verdicts_are_saved(self, run_env, run):
        assert run()["ok"] is True
        assert run_env.judged == {1: {"utilidad": "util"}, 2: {"utilidad": "util"}}
        assert "notas" not in run_env.saved

    def test_works_without_the_columns(self, run_env, run, monkeypatch):
        # Entre actualizar el código y crear las columnas, todo sigue igual.
        monkeypatch.setattr(scraper, "unjudged_items", lambda since, limit: None)
        assert run()["ok"] is True
        assert run_env.saved["insertados"] == 2
        assert run_env.saved["notas"] == "sin control de utilidad"

    def test_interrupted_half_way(self, run_env, run, monkeypatch):
        def interrupted(items):
            yield items[0]["id"], {"utilidad": "ruido"}
            raise ValueError("respuesta rara")

        monkeypatch.setattr(scraper, "judge", interrupted)
        assert run()["ok"] is True
        assert run_env.judged == {1: {"utilidad": "ruido"}}
        assert run_env.saved["notas"] == "sin juzgar: 1"

    def test_verdicts_that_cannot_be_saved(self, run_env, run, monkeypatch):
        monkeypatch.setattr(scraper, "save_judgement", lambda *_: False)
        assert run()["ok"] is True
        assert run_env.saved["notas"] == "sin juzgar: 2"


# ---------- Agrupación por historia ----------

class TestGrouping:
    @pytest.fixture
    def run(self, run_env, monkeypatch):
        monkeypatch.setattr(scraper, "embed", lambda text: [0.1])
        return lambda: scraper.run(only="news")

    def test_groups_once_everything_is_published(self, run_env, run, monkeypatch):
        published = []
        monkeypatch.setattr(
            scraper, "group_recent", lambda: published.append(len(run_env.inserted))
        )
        assert run()["ok"] is True
        assert published == [2]
        assert "notas" not in run_env.saved

    def test_failure_is_noted_but_does_not_fail_the_run(self, run_env, run, monkeypatch):
        monkeypatch.setattr(scraper, "group_recent", _fail)
        assert run()["ok"] is True
        assert run_env.saved["insertados"] == 2
        assert run_env.saved["notas"] == "sin agrupar"

    def test_is_skipped_without_embeddings(self, run_env, monkeypatch):
        monkeypatch.setattr(scraper, "group_recent", _fail)
        scraper.run(do_embed=False, only="news")
        assert "notas" not in run_env.saved


# ---------- Fuentes caídas y código de salida ----------

def _fail(*_args, **_kwargs):
    raise ConnectionError("sin respuesta")


class TestUnreadSources:
    def test_the_other_sources_are_still_processed(self, run_env, monkeypatch):
        monkeypatch.setattr(scraper, "RSS_FEEDS", [{"name": "Caída"}, {"name": "X"}])
        monkeypatch.setattr(
            scraper,
            "discover_news",
            lambda feed: _fail() if feed["name"] == "Caída" else [_item()],
        )
        assert scraper.run(do_embed=False, only="news")["ok"] is True
        assert run_env.saved["insertados"] == 1
        assert run_env.saved["notas"] == "sin leer: Caída"

    def test_failure_half_way_through_a_source(self, run_env, monkeypatch):
        # discover_* son generadores: el error salta al recorrerlos.
        def discover(feed):
            yield _item()
            _fail()

        monkeypatch.setattr(scraper, "discover_news", discover)
        assert scraper.run(do_embed=False, only="news")["ok"] is False
        assert run_env.saved["notas"] == "sin leer: X"


class TestExitCode:
    """Con un 1, Actions y la tarea de Windows marcan la ejecución en rojo."""

    @pytest.fixture
    def exit_code(self, run_env, monkeypatch):
        monkeypatch.setattr(scraper, "_setup_logging", lambda: None)
        monkeypatch.setattr(sys, "argv", ["scraper.py", "--only=news", "--no-embed"])
        return scraper.main

    def test_published(self, exit_code):
        assert exit_code() == 0

    def test_nothing_new(self, exit_code, monkeypatch):
        monkeypatch.setattr(scraper, "existing_ids", set)
        assert exit_code() == 0

    def test_everything_off_topic(self, run_env, exit_code):
        run_env.llm.update(relevante=False, resumen="", quality="baja")
        assert exit_code() == 0

    def test_one_failure_among_published(self, run_env, exit_code, monkeypatch):
        monkeypatch.setattr(
            scraper,
            "fetch_article",
            lambda url: _fail() if url == URL else (AI_TEXT, None),
        )
        assert exit_code() == 0
        assert run_env.saved["insertados"] == 1
        assert run_env.saved["notas"] == "fallos: 1"

    def test_llm_fails_for_everything(self, run_env, exit_code):
        run_env.llm.update(fallo=True, resumen="", quality="baja")
        assert exit_code() == 1
        assert run_env.saved["notas"] == "fallos: 2"

    @pytest.mark.parametrize(
        "name,broken",
        [
            ("insert_resumen", lambda row: False),  # Supabase rechaza el guardado
            ("fetch_article", _fail),
            ("discover_news", _fail),  # ninguna fuente responde
            ("existing_ids", _fail),  # Supabase caído
        ],
    )
    def test_broken_step(self, exit_code, monkeypatch, name, broken):
        monkeypatch.setattr(scraper, name, broken)
        assert exit_code() == 1

    def test_quota_exhausted(self, run_env, exit_code, monkeypatch):
        def saturated(*_args, **_kwargs):
            raise scraper.RateLimitExceeded(3000)

        monkeypatch.setattr(scraper, "llm_process", saturated)
        assert exit_code() == 1
        assert "rate limit" in run_env.saved["notas"]
