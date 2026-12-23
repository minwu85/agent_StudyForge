"""The request sent to Claude and how every kind of reply is read (0.22.0). No network: `httpx.MockTransport`."""

import json

import httpx
import pytest

from app.llm.anthropic_client import API_URL, AnthropicClient
from app.llm.client import LlmError
from app.services.ai_service import passages_that_fit
from app.rag.retriever import RetrievedChunk

KEY = "sk-ant-test-secret"


def reply(text="An answer.", **overrides):
    body = {
        "model": "claude-opus-5-6",
        "content": [{"type": "text", "text": text}],
        "stop_reason": "end_turn",
        "usage": {"input_tokens": 100, "output_tokens": 20},
    }
    body.update(overrides)
    return httpx.Response(200, json=body)


def client(handler, model="claude-opus-5-6"):
    return AnthropicClient(KEY, model, max_output_tokens=16000, effort="medium", timeout_seconds=90, transport=httpx.MockTransport(handler))


def sent(model="claude-opus-5-6"):
    seen = []

    def handler(request):
        seen.append(request)
        return reply()

    client(handler, model).complete("the system", "the question")
    return seen[0]


# --- the request ---------------------------------------------------------------------------------------------------


def test_it_posts_to_the_messages_api_with_the_key_and_version_headers():
    request = sent()

    assert (request.method, str(request.url)) == ("POST", API_URL)
    assert request.headers["x-api-key"] == KEY
    assert request.headers["anthropic-version"] == "2026-10-21"
    assert request.headers["content-type"] == "application/json"


def test_the_body_has_the_model_the_cap_the_system_prompt_one_user_turn_and_the_effort():
    body = json.loads(sent().content)

    assert body == {
        "model": "claude-opus-5-6",
        "max_tokens": 16000,
        "system": "the system",
        "messages": [{"role": "user", "content": "the question"}],
        "output_config": {"effort": "medium"},
        "fallbacks": "default",
    }


def test_a_model_that_can_retry_a_refusal_itself_is_asked_to():
    assert sent().headers["anthropic-beta"] == "server-side-fallback-2026-07-01"


@pytest.mark.parametrize("model", ["claude-haiku-5-5", "claude-haiku-4-5", "claude-opus-4-8"])
def test_other_models_get_no_fallback_field_or_header(model):
    request = sent(model)

    assert "fallbacks" not in json.loads(request.content)
    assert "anthropic-beta" not in request.headers


@pytest.mark.parametrize("model", ["claude-haiku-4-5", "claude-sonnet-4-5"])
def test_models_that_reject_effort_are_not_sent_one(model):
    assert "output_config" not in json.loads(sent(model).content)


def test_a_newer_haiku_does_get_the_effort():
    assert json.loads(sent("claude-haiku-5-5").content)["output_config"] == {"effort": "medium"}


def test_the_time_limit_is_the_one_configured():
    timeout = sent().extensions["timeout"]

    assert (timeout["read"], timeout["connect"]) == (90, 10.0)


SCHEMA = {"type": "object", "properties": {}}


@pytest.mark.parametrize("model, effort", [("claude-opus-5-6", {"effort": "medium"}), ("claude-haiku-4-5", {})])
def test_a_schema_is_sent_as_the_output_format(model, effort):
    _headers, body = client(lambda request: reply(), model).build_request("s", "q", SCHEMA)

    assert body["output_config"] == {**effort, "format": {"type": "json_schema", "schema": SCHEMA}}


def test_a_reply_that_could_not_be_held_to_the_schema_is_an_error_with_its_tokens():
    error = fails(lambda request: reply('{"half":', stop_reason="schema_enforcement_failed"))

    assert (error.reason, error.input_tokens, error.output_tokens) == (LlmError.BAD_RESPONSE, 100, 20)


# --- reading the reply ---------------------------------------------------------------------------------------------


def test_it_reads_the_text_the_model_and_the_tokens():
    result = client(lambda request: reply("  A heap.  ", model="claude-opus-4-8")).complete("s", "q")

    assert (result.text, result.model, result.input_tokens, result.output_tokens, result.truncated) == ("A heap.", "claude-opus-4-8", 100, 20, False)


def test_only_text_blocks_are_the_answer_and_several_are_joined():
    content = [
        {"type": "thinking", "thinking": "secret reasoning", "signature": "x"},
        {"type": "text", "text": "One. "},
        {"type": "fallback", "from": {"model": "a"}, "to": {"model": "b"}},
        {"type": "text", "text": "Two."},
        {"type": "a_block_added_later", "text": "not the answer"},
    ]

    assert client(lambda request: reply(content=content)).complete("s", "q").text == "One. Two."


def test_stopping_at_the_output_limit_is_reported():
    assert client(lambda request: reply(stop_reason="max_tokens")).complete("s", "q").truncated is True


def fails(handler) -> LlmError:
    with pytest.raises(LlmError) as info:
        client(handler).complete("the system prompt", "a private question")
    return info.value


def test_a_refusal_is_not_an_answer_even_with_partial_text_and_its_tokens_are_kept():
    error = fails(lambda request: reply("half an ans", stop_reason="refusal"))

    assert (error.reason, error.input_tokens, error.output_tokens) == (LlmError.REFUSED, 100, 20)


@pytest.mark.parametrize("content", [[], [{"type": "text", "text": "   "}], [{"type": "thinking", "thinking": "only"}]])
def test_a_reply_with_no_text_is_an_error(content):
    error = fails(lambda request: reply(content=content))

    assert (error.reason, error.input_tokens) == (LlmError.EMPTY, 100)


@pytest.mark.parametrize("status", [400, 401, 403, 404, 429, 500, 529])
def test_an_http_error_carries_its_status(status):
    error = fails(lambda request: httpx.Response(status, json={"type": "error", "error": {"type": "x", "message": "y"}}))

    assert (error.reason, error.status) == (LlmError.HTTP, status)


def raising(exception):
    def handler(request):
        raise exception

    return handler


def test_a_timeout_and_a_connection_failure_are_told_apart():
    assert fails(raising(httpx.ReadTimeout("slow"))).reason == LlmError.TIMEOUT
    assert fails(raising(httpx.ConnectError("no route"))).reason == LlmError.NETWORK


@pytest.mark.parametrize("response", [httpx.Response(200, content=b"<html>"), httpx.Response(200, json=["a list"]), httpx.Response(200, json={"usage": {"input_tokens": "many"}})])
def test_a_reply_it_cannot_read_is_an_error_not_a_crash(response):
    assert fails(lambda request: response).reason == LlmError.BAD_RESPONSE


def test_an_error_never_carries_the_key_or_what_was_sent():
    error = fails(lambda request: httpx.Response(400, text=f"echo {KEY} a private question"))

    assert KEY not in str(error) and "private" not in str(error) and str(error) == "http 400"


def test_a_key_that_cannot_go_in_a_header_is_an_error_that_does_not_quote_it():
    bad = AnthropicClient("sk-ant-\u201csecret\u201d", "claude-opus-5-6", 100, "low", 5, transport=httpx.MockTransport(lambda request: reply()))

    with pytest.raises(LlmError) as info:
        bad.complete("s", "q")

    assert info.value.reason == LlmError.BAD_KEY and "secret" not in str(info.value)
    assert info.value.__suppress_context__ is True and info.value.__cause__ is None  # the traceback cannot show it either


# --- which passages are sent ---------------------------------------------------------------------------------------


def passage(length: int, name: str = "x") -> RetrievedChunk:
    return RetrievedChunk(document_id=1, document_filename=name, page_number=1, content="a" * length, similarity=0.5)


def test_every_passage_is_sent_when_they_fit_exactly():
    passages = [passage(10), passage(10), passage(10)]

    assert passages_that_fit(passages, 30) == passages


def test_passages_are_dropped_whole_from_the_end_once_the_limit_is_passed():
    passages = [passage(10, "first"), passage(10, "second"), passage(10, "third")]

    assert passages_that_fit(passages, 29) == passages[:2]
    assert passages_that_fit(passages, 19) == passages[:1]


def test_a_later_small_passage_is_not_taken_in_place_of_a_bigger_better_one():
    passages = [passage(10), passage(50), passage(1)]

    assert passages_that_fit(passages, 20) == passages[:1]


def test_the_best_passage_is_always_sent_even_when_it_alone_is_too_long():
    passages = [passage(100), passage(1)]

    assert passages_that_fit(passages, 10) == passages[:1]
    assert passages_that_fit([], 10) == []
