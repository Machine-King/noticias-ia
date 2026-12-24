"""Tests del sanitizador del LLM (sin red, sin API key real)."""

import os
from types import SimpleNamespace

import httpx
import pytest
from groq import RateLimitError

import llm

# Stub la GROQ_API_KEY para que el módulo llm pueda importarse aunque
# no haya credenciales reales (los tests no llaman al cliente).
os.environ.setdefault("GROQ_API_KEY", "stub_for_tests")

from llm import (
    _DEFAULT_FALLBACKS,
    CATEGORIAS,
    DEFAULT_MODEL,
    RateLimitExceeded,
    _call_with_retries,
    _failed_result,
    _parse_retry_delay,
    _validate,
    process,
)


class TestValidate:
    def test_valid_response_passes_through(self):
        out = _validate({
            "resumen": "OpenAI lanzó GPT-5 con grandes mejoras.",
            "categoria": "producto",
            "quality": "ok",
            "needs_review": False,
        })
        assert out["resumen"].startswith("OpenAI")
        assert out["categoria"] == "producto"
        assert out["quality"] == "ok"
        assert out["needs_review"] is False

    def test_invalid_categoria_falls_back_to_negocios(self):
        out = _validate({
            "resumen": "Algo",
            "categoria": "ciencia-ficción",
            "quality": "ok",
            "needs_review": False,
        })
        assert out["categoria"] == "negocios"

    def test_missing_categoria_falls_back(self):
        out = _validate({"resumen": "x", "quality": "ok"})
        assert out["categoria"] == "negocios"

    def test_empty_resumen_forces_quality_baja(self):
        out = _validate({
            "resumen": "   ",
            "categoria": "producto",
            "quality": "ok",
            "needs_review": False,
        })
        assert out["quality"] == "baja"
        assert out["resumen"] == ""

    def test_invalid_quality_defaults_to_ok(self):
        out = _validate({
            "resumen": "Hay contenido",
            "categoria": "producto",
            "quality": "excelente",  # inválido
        })
        assert out["quality"] == "ok"

    def test_missing_needs_review_defaults_false(self):
        out = _validate({
            "resumen": "x",
            "categoria": "producto",
            "quality": "ok",
        })
        assert out["needs_review"] is False

    def test_truthy_needs_review_normalized_to_bool(self):
        out = _validate({
            "resumen": "x",
            "categoria": "producto",
            "quality": "ok",
            "needs_review": "yes",  # truthy
        })
        assert out["needs_review"] is True

    @pytest.mark.parametrize("value", [False, "false", "False", "no"])
    def test_relevante_false_discards(self, value):
        # Ojo: bool("false") es True, por eso se interpreta el texto.
        out = _validate({"relevante": value, "resumen": "x"})
        assert out["relevante"] is False

    @pytest.mark.parametrize("data", [{}, {"relevante": None}, {"relevante": True}])
    def test_relevante_defaults_true(self, data):
        # Si el modelo omite el campo, mejor publicar de más que vaciar
        # la web sin avisar.
        assert _validate({"resumen": "x", **data})["relevante"] is True

    @pytest.mark.parametrize("data", [{}, {"resumen": "", "quality": "ok"}])
    def test_incomplete_answer_is_a_failure(self, data):
        # Sin resumen ni motivo no hay veredicto: hay que reintentarlo.
        assert _validate(data)["fallo"] is True

    @pytest.mark.parametrize(
        "data",
        [
            {"resumen": "x"},
            {"relevante": False, "resumen": ""},
            {"quality": "baja", "resumen": ""},
        ],
    )
    def test_verdicts_are_not_failures(self, data):
        assert _validate(data)["fallo"] is False

    def test_empty_dict(self):
        out = _validate({})
        assert out["categoria"] == "negocios"
        assert out["quality"] == "baja"  # forzado por resumen vacío
        assert out["needs_review"] is False
        assert out["resumen"] == ""


class TestFailedResult:
    def test_returns_safe_default(self):
        out = _failed_result()
        assert out["resumen"] == ""
        assert out["categoria"] in CATEGORIAS
        assert out["quality"] == "baja"
        assert out["needs_review"] is True
        # Un fallo del LLM no debe contarse como "fuera de tema" ni recordarse.
        assert out["relevante"] is True
        assert out["fallo"] is True


class TestPublicationDate:
    """Sin la fecha del artículo, el modelo convertía "finales de año" en
    2023 en noticias de 2026."""

    @pytest.mark.parametrize(
        "published_at,expected",
        [
            ("2026-12-16T17:39:19+00:00", "2026-12"),
            (None, "desconocida"),
        ],
    )
    def test_model_receives_the_month(self, monkeypatch, published_at, expected):
        sent = []

        def fake_call(*, model, messages):
            sent.extend(messages)
            return '{"resumen": "ok"}'

        monkeypatch.setattr(llm, "_call_with_retries", fake_call)
        process("Título", "X", "Texto", "es", published_at)

        assert f"\nFecha de publicación: {expected}\n" in sent[-1]["content"]


class TestSpanishTitle:
    """La web está en español: los titulares en otros idiomas se traducen."""

    @pytest.fixture
    def ask(self, monkeypatch):
        """Procesa un texto en `lang` y devuelve (mensaje enviado, titulo)."""
        def ask(lang, answer='{"titulo": "Título traducido", "resumen": "ok"}', **extra):
            sent = []

            def fake_call(*, model, messages):
                sent.extend(messages)
                return answer

            monkeypatch.setattr(llm, "_call_with_retries", fake_call)
            out = process(extra.pop("original", "Original title"), "X", "Text", lang, **extra)
            return sent[-1]["content"], out["titulo"]

        return ask

    def test_other_languages_are_translated(self, ask):
        message, titulo = ask("en")
        assert message.endswith(llm.SPANISH_TITLE)
        assert titulo == "Título traducido"

    @pytest.mark.parametrize("lang", ["es", None])
    def test_spanish_keeps_its_prompt_and_title(self, ask, lang):
        message, titulo = ask(lang)
        assert message.endswith("--- FIN DEL TEXTO ---\n\nDevuelve solo el JSON.")
        assert titulo == ""

    @pytest.mark.parametrize(
        "titulo,published",
        [("Meta lanza Muse.", "Meta lanza Muse"), ("Muse llega a EE. UU.", "Muse llega a EE. UU.")],
    )
    def test_no_final_period(self, titulo, published):
        assert _validate({"titulo": titulo, "resumen": "x"})["titulo"] == published

    @pytest.mark.parametrize("lang", ["es", "en", None])
    def test_videos_always_get_their_own(self, ask, lang):
        # El de YouTube puede ser «Te dejo la guía en los comentarios».
        message, titulo = ask(lang, es_video=True)
        assert message.endswith(llm.VIDEO_TITLE)
        assert titulo == "Título traducido"

    @pytest.mark.parametrize(
        "original,sent",
        [
            ("👉🏻 Te dejo la Guía Pro de ChatGPT fijada en los comentarios", "(sin título)"),
            ("¡Nuevo lenguaje de programación: Rattle! 🐍", "¡Nuevo lenguaje de programación: Rattle! 🐍"),
        ],
    )
    def test_ads_are_not_shown_to_the_model(self, ask, original, sent):
        message, _ = ask("es", es_video=True, original=original)
        assert message.startswith(f"Título: {sent}\n")

    @pytest.mark.parametrize("answer", ['{"resumen": "ok"}', '{"titulo": null}'])
    def test_title_missing_in_the_answer(self, ask, answer):
        assert ask("en", answer)[1] == ""


class TestParseRetryDelay:
    """El mensaje del 429 de Groq trae el delay sugerido en formato
    "try again in 36m31.104s". Parseamos a segundos."""

    def test_minutes_and_seconds(self):
        msg = "Rate limit reached. Please try again in 36m31.104s. Need more"
        assert _parse_retry_delay(Exception(msg)) == pytest.approx(2191.104, abs=0.01)

    def test_only_seconds(self):
        msg = "Please try again in 5.2s"
        assert _parse_retry_delay(Exception(msg)) == pytest.approx(5.2, abs=0.01)

    def test_hours_minutes_seconds(self):
        msg = "try again in 1h2m3s"
        assert _parse_retry_delay(Exception(msg)) == pytest.approx(3723.0, abs=0.01)

    def test_only_minutes(self):
        msg = "try again in 5m0s"
        assert _parse_retry_delay(Exception(msg)) == pytest.approx(300.0, abs=0.01)

    def test_no_match_returns_none(self):
        assert _parse_retry_delay(Exception("Some other error")) is None

    def test_case_insensitive(self):
        msg = "TRY AGAIN IN 10s"
        assert _parse_retry_delay(Exception(msg)) == pytest.approx(10.0, abs=0.01)


class TestCategoriasFrozen:
    """Si añadimos/quitamos categorías hay que actualizar también el
    frontend (CATEGORIA_LABEL/CATEGORIA_COLOR en lib/supabase.ts).
    Este test es un guardrail."""

    def test_six_categorias(self):
        assert len(CATEGORIAS) == 6

    def test_keeps_known_set(self):
        assert set(CATEGORIAS) == {
            "producto",
            "investigacion",
            "regulacion",
            "negocios",
            "tutorial",
            "opinion",
        }


class TestDefaultModel:
    """Guardrail: cambiar de modelo debe ser una decisión explícita. Groq
    retiró llama-3.3-70b-versatile y el scraper falló durante semanas."""

    def test_uses_supported_default_groq_model(self):
        assert DEFAULT_MODEL == "openai/gpt-oss-120b"
        assert _DEFAULT_FALLBACKS[0] == DEFAULT_MODEL
        assert not any(m.startswith("llama") for m in _DEFAULT_FALLBACKS)


class TestFallbackChain:
    """La cascada debe cubrir cualquier fallo del modelo principal, no
    solo los rate limits."""

    def test_falls_back_on_generic_error(self, monkeypatch):
        calls = []

        def fake_try_one_model(model, messages):
            calls.append(model)
            if model == "primary":
                raise RuntimeError("model_decommissioned")
            return '{"resumen": "ok"}'

        monkeypatch.setattr(llm, "FALLBACK_MODELS", ("backup",))
        monkeypatch.setattr(llm, "_try_one_model", fake_try_one_model)

        assert _call_with_retries(
            model="primary", messages=[]
        ) == '{"resumen": "ok"}'
        assert calls == ["primary", "backup"]

    def test_falls_back_on_rate_limit(self, monkeypatch):
        calls = []

        def fake_try_one_model(model, messages):
            calls.append(model)
            if model == "primary":
                raise RateLimitExceeded(600, "cuota agotada")
            return '{"resumen": "ok"}'

        monkeypatch.setattr(llm, "FALLBACK_MODELS", ("backup",))
        monkeypatch.setattr(llm, "_try_one_model", fake_try_one_model)

        assert _call_with_retries(
            model="primary", messages=[]
        ) == '{"resumen": "ok"}'
        assert calls == ["primary", "backup"]

    def test_raises_last_error_when_all_models_fail(self, monkeypatch):
        def fake_try_one_model(model, messages):
            raise RuntimeError(f"{model} caído")

        monkeypatch.setattr(llm, "FALLBACK_MODELS", ("backup",))
        monkeypatch.setattr(llm, "_try_one_model", fake_try_one_model)

        with pytest.raises(RuntimeError, match="backup caído"):
            _call_with_retries(model="primary", messages=[])

    def test_raises_rate_limit_when_all_models_saturated(self, monkeypatch):
        def fake_try_one_model(model, messages):
            raise RateLimitExceeded(600, f"{model} saturado")

        monkeypatch.setattr(llm, "FALLBACK_MODELS", ("backup",))
        monkeypatch.setattr(llm, "_try_one_model", fake_try_one_model)

        with pytest.raises(RateLimitExceeded):
            _call_with_retries(model="primary", messages=[])

    def test_does_not_duplicate_primary_in_chain(self, monkeypatch):
        calls = []

        def fake_try_one_model(model, messages):
            calls.append(model)
            raise RuntimeError("caído")

        monkeypatch.setattr(llm, "FALLBACK_MODELS", ("primary", "backup"))
        monkeypatch.setattr(llm, "_try_one_model", fake_try_one_model)

        with pytest.raises(RuntimeError):
            _call_with_retries(model="primary", messages=[])

        assert calls == ["primary", "backup"]


class TestAskJson:
    """Para juzgar se pregunta a un modelo concreto, y puede esperar a otro día."""

    @pytest.fixture
    def groq(self, monkeypatch):
        """Cliente falso: guarda lo que se le pide y contesta `answer`."""
        fake = SimpleNamespace(sent=[], answer='{"noticias": []}')

        def create(**request):
            fake.sent.append(request)
            if isinstance(fake.answer, Exception):
                raise fake.answer
            message = SimpleNamespace(content=fake.answer)
            return SimpleNamespace(choices=[SimpleNamespace(message=message)])

        completions = SimpleNamespace(create=create)
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
        monkeypatch.setattr(llm, "_get_client", lambda: client)
        return fake

    def test_asks_that_model_without_randomness(self, groq):
        answer = llm.ask_json("un-modelo", "Preguntas", "Noticias", max_tokens=900)
        assert answer == {"noticias": []}
        (request,) = groq.sent
        assert request["model"] == "un-modelo"
        assert request["temperature"] == 0
        assert request["max_tokens"] == 900

    def test_gives_up_instead_of_waiting_or_changing_model(self, groq, monkeypatch):
        monkeypatch.setattr(llm.time, "sleep", lambda secs: pytest.fail("no debe esperar"))
        groq.answer = RateLimitError(
            "Please try again in 2m0s.",
            response=httpx.Response(429, request=httpx.Request("POST", "https://x.com")),
            body=None,
        )
        with pytest.raises(RateLimitExceeded):
            llm.ask_json("un-modelo", "Preguntas", "Noticias", max_tokens=900)
        assert len(groq.sent) == 1
