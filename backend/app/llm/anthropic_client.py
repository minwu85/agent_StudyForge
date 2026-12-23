"""Claude through the Messages API, over plain `httpx` (the owner's choice: no SDK).

Request shape checked against the docs on 2026-12-23. API version 2026-10-21 rejects `temperature`, `top_p` and `top_k`,
so none are sent; thinking is left at the model's default and `output_config.effort` controls how hard it works.
"""

import httpx

from app.llm.client import LlmError, LlmResult

API_URL = "https://api.anthropic.com/v1/messages"
API_VERSION = "2026-10-21"
FALLBACK_BETA = "server-side-fallback-2026-07-01"

# Models on which the API can retry a refused request on another model itself. Others (Haiku) cannot.
FALLBACK_MODELS = frozenset({
    "claude-fable-5-2", "claude-mythos-5-2", "claude-fable-5-1", "claude-mythos-5-1", "claude-fable-5",
    "claude-opus-5-6", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-6", "claude-sonnet-5-5",
})
# Models that reject `output_config.effort`.
NO_EFFORT_MODELS = frozenset({"claude-haiku-4-5", "claude-sonnet-4-5"})


class AnthropicClient:
    def __init__(
        self,
        api_key: str,
        model: str,
        max_output_tokens: int,
        effort: str,
        timeout_seconds: float,
        transport: httpx.BaseTransport | None = None,
    ):
        self._api_key = api_key
        self.model = model
        self.max_output_tokens = max_output_tokens
        self.effort = effort
        self.timeout_seconds = timeout_seconds
        self._transport = transport  # tests pass a fake one; None means the real network

    def build_request(self, system: str, user: str, schema: dict | None = None) -> tuple[dict[str, str], dict]:
        headers = {"x-api-key": self._api_key, "anthropic-version": API_VERSION, "content-type": "application/json"}
        body: dict = {
            "model": self.model,
            "max_tokens": self.max_output_tokens,
            "system": system,
            "messages": [{"role": "user", "content": user}],
        }
        output_config: dict = {}
        if self.model not in NO_EFFORT_MODELS:
            output_config["effort"] = self.effort
        if schema is not None:
            output_config["format"] = {"type": "json_schema", "schema": schema}
        if output_config:
            body["output_config"] = output_config
        if self.model in FALLBACK_MODELS:
            body["fallbacks"] = "default"
            headers["anthropic-beta"] = FALLBACK_BETA
        return headers, body

    def complete(self, system: str, user: str, schema: dict | None = None) -> LlmResult:
        headers, body = self.build_request(system, user, schema)
        try:
            with httpx.Client(transport=self._transport, timeout=httpx.Timeout(self.timeout_seconds, connect=10.0)) as http:
                response = http.post(API_URL, headers=headers, json=body)
        except httpx.TimeoutException:
            raise LlmError(LlmError.TIMEOUT) from None
        except httpx.HTTPError:
            raise LlmError(LlmError.NETWORK) from None
        except UnicodeError:
            # A header that is not plain ASCII (a key pasted with a curly quote). The original error quotes the key, so
            # it is dropped here rather than left to reach the server log.
            raise LlmError(LlmError.BAD_KEY) from None

        if response.status_code != 200:
            raise LlmError(LlmError.HTTP, status=response.status_code)
        return self._read(response)

    def _read(self, response: httpx.Response) -> LlmResult:
        try:
            data = response.json()
            usage = data.get("usage") or {}
            tokens_in = int(usage.get("input_tokens") or 0)
            tokens_out = int(usage.get("output_tokens") or 0)
            stop = data.get("stop_reason")
            # Only text blocks are the answer: thinking and fallback markers are not.
            text = "".join(block.get("text", "") for block in data.get("content") or [] if block.get("type") == "text").strip()
            model = str(data.get("model") or self.model)
        except (ValueError, TypeError, AttributeError):
            raise LlmError(LlmError.BAD_RESPONSE) from None

        # A refusal is a 200 with `stop_reason: "refusal"`; anything it did write is discarded.
        if stop == "refusal":
            raise LlmError(LlmError.REFUSED, input_tokens=tokens_in, output_tokens=tokens_out)
        # A schema the model could not be held to: what it wrote is not to be trusted.
        if stop == "schema_enforcement_failed":
            raise LlmError(LlmError.BAD_RESPONSE, input_tokens=tokens_in, output_tokens=tokens_out)
        if not text:
            raise LlmError(LlmError.EMPTY, input_tokens=tokens_in, output_tokens=tokens_out)
        return LlmResult(text=text, model=model, input_tokens=tokens_in, output_tokens=tokens_out, truncated=stop == "max_tokens")
