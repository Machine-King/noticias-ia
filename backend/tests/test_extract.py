"""Tests de la lectura de feeds y del fallback de transcripciones (sin red)."""

import sys
import types

import pytest
import requests

import extract
from extract import (
    _caption_payload_to_text,
    _pick_caption_track,
)


class TestPickCaptionTrack:
    def test_prefers_spanish_json3(self):
        tracks = {
            "en": [{"ext": "vtt", "url": "en.vtt"}],
            "es": [
                {"ext": "vtt", "url": "es.vtt"},
                {"ext": "json3", "url": "es.json3"},
            ],
        }
        assert _pick_caption_track(tracks)["url"] == "es.json3"

    def test_falls_back_to_english(self):
        tracks = {"en": [{"ext": "json3", "url": "en.json3"}]}
        assert _pick_caption_track(tracks)["url"] == "en.json3"

    def test_accepts_vtt_if_no_json3(self):
        tracks = {"es": [{"ext": "vtt", "url": "es.vtt"}]}
        assert _pick_caption_track(tracks)["url"] == "es.vtt"

    def test_none_if_no_preferred_language(self):
        tracks = {"fr": [{"ext": "json3", "url": "fr.json3"}]}
        assert _pick_caption_track(tracks) is None

    def test_empty(self):
        assert _pick_caption_track({}) is None


class TestCaptionPayloadToText:
    def test_json3(self):
        payload = (
            '{"events":[{"segs":[{"utf8":"Hola "},{"utf8":"mundo"}]},'
            '{"segs":[{"utf8":"\\nAdiós"}]}]}'
        )
        assert _caption_payload_to_text(payload, "json3") == "Hola mundo Adiós"

    def test_json3_invalid(self):
        assert _caption_payload_to_text("no json", "json3") == ""

    def test_json3_without_events(self):
        assert _caption_payload_to_text("{}", "json3") == ""

    def test_vtt(self):
        payload = """WEBVTT
Kind: captions
Language: es

00:00:00.000 --> 00:00:02.000
Hola <c>mundo</c>

00:00:02.000 --> 00:00:04.000
Adiós
"""
        assert _caption_payload_to_text(payload, "vtt") == "Hola mundo Adiós"

    def test_unknown_ext(self):
        assert _caption_payload_to_text("x", "srv1") == ""


class TestFetchTranscriptFallback:
    def test_uses_ytdlp_when_ip_blocked(self, monkeypatch):
        def blocked(*args, **kwargs):
            raise extract.IpBlocked("vid")

        monkeypatch.setattr(extract._yt_api, "fetch", blocked)
        monkeypatch.setattr(
            extract, "_fetch_transcript_ytdlp", lambda video_id: "texto yt-dlp"
        )
        assert extract.fetch_transcript("vid") == "texto yt-dlp"

    def test_does_not_call_ytdlp_when_subs_disabled(self, monkeypatch):
        def disabled(*args, **kwargs):
            raise extract.TranscriptsDisabled("vid")

        called = []
        monkeypatch.setattr(extract._yt_api, "fetch", disabled)
        monkeypatch.setattr(
            extract,
            "_fetch_transcript_ytdlp",
            lambda video_id: called.append(video_id) or "texto",
        )
        assert extract.fetch_transcript("vid") == ""
        assert called == []

    def test_returns_text_from_api_when_available(self, monkeypatch):
        class Snippet:
            text = "hola"

        class Fetched:
            snippets = [Snippet(), Snippet()]

        monkeypatch.setattr(extract._yt_api, "fetch", lambda *a, **k: Fetched())
        monkeypatch.setattr(
            extract,
            "_fetch_transcript_ytdlp",
            lambda video_id: (_ for _ in ()).throw(AssertionError("no debe usarse")),
        )
        assert extract.fetch_transcript("vid") == "hola hola"


class _FakeResponse:
    def __init__(self, payload: str):
        self._payload = payload

    def read(self) -> bytes:
        return self._payload.encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class _FakeYDL:
    last_opts: dict | None = None

    def __init__(self, opts):
        _FakeYDL.last_opts = opts

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def extract_info(self, url, download=False):
        return {
            "subtitles": {},
            "automatic_captions": {
                "es": [{"ext": "json3", "url": "https://example.test/es.json3"}],
                "en": [{"ext": "json3", "url": "https://example.test/en.json3"}],
            },
        }

    def urlopen(self, url):
        return _FakeResponse(
            '{"events":[{"segs":[{"utf8":"Hola "},{"utf8":"mundo"}]}]}'
        )


def _install_fake_ytdlp(monkeypatch):
    fake = types.ModuleType("yt_dlp")
    fake.YoutubeDL = _FakeYDL
    monkeypatch.setitem(sys.modules, "yt_dlp", fake)


class TestYtdlpFallback:
    def test_parses_auto_captions(self, monkeypatch):
        _install_fake_ytdlp(monkeypatch)
        monkeypatch.delenv("YT_COOKIES_FILE", raising=False)
        monkeypatch.delenv("YT_COOKIES_FROM_BROWSER", raising=False)

        assert extract._fetch_transcript_ytdlp("vid") == "Hola mundo"
        assert _FakeYDL.last_opts["subtitleslangs"] == extract.YTDLP_LANGS

    def test_passes_cookies_from_browser(self, monkeypatch):
        _install_fake_ytdlp(monkeypatch)
        monkeypatch.delenv("YT_COOKIES_FILE", raising=False)
        monkeypatch.setenv("YT_COOKIES_FROM_BROWSER", "chrome")

        assert extract._fetch_transcript_ytdlp("vid") == "Hola mundo"
        assert _FakeYDL.last_opts["cookiesfrombrowser"] == ("chrome",)

    def test_passes_cookie_file(self, monkeypatch, tmp_path):
        _install_fake_ytdlp(monkeypatch)
        cookie = tmp_path / "cookies.txt"
        cookie.write_text("# Netscape HTTP Cookie File\n")
        monkeypatch.setenv("YT_COOKIES_FILE", str(cookie))
        monkeypatch.delenv("YT_COOKIES_FROM_BROWSER", raising=False)

        assert extract._fetch_transcript_ytdlp("vid") == "Hola mundo"
        assert _FakeYDL.last_opts["cookiefile"] == str(cookie)


RSS = """<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>Medio</title>
<item><title>La IA en España</title><link>/noticia</link></item>
</channel></rss>""".encode()


class TestFetchFeed:
    @pytest.fixture
    def respond(self, monkeypatch):
        """Hace que la descarga devuelva lo que se le pida."""

        def configure(body: bytes, status: int = 200):
            def fake_get(url, **kwargs):
                # Sin límite de tiempo, un servidor mudo cuelga la ejecución.
                assert kwargs["timeout"] == extract.REQUEST_TIMEOUT
                r = requests.Response()
                r.status_code = status
                r.url = url
                r.headers["Content-Type"] = "application/xml"
                r._content = body
                return r

            monkeypatch.setattr(extract.requests, "get", fake_get)

        return configure

    def test_returns_the_entries(self, respond):
        respond(RSS)
        [entry] = extract.fetch_feed("https://medio.test/rss").entries
        assert entry.title == "La IA en España"
        assert entry.link == "https://medio.test/noticia"

    @pytest.mark.parametrize(
        "body,status",
        [
            (RSS, 503),
            (b"<html><body>Acceso denegado</body></html>", 200),
            (b'<rss version="2.0"><channel></channel></rss>', 200),
            (b"", 200),
        ],
    )
    def test_unreadable_feed_raises(self, respond, body, status):
        respond(body, status)
        with pytest.raises((requests.HTTPError, ValueError)):
            extract.fetch_feed("https://medio.test/rss")
