"""What the app needs from a language model, and nothing about any particular provider.

The one implementation is `anthropic_client.py`. Another provider would be a second class with the same `complete`.
"""

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class LlmResult:
    text: str
    model: str  # the model that actually answered (a fallback model can differ from the one asked for)
    input_tokens: int
    output_tokens: int
    truncated: bool  # the answer stopped at the output limit


class LlmError(Exception):
    """A call that produced no usable answer. `reason` is one of the constants below; `status` is the HTTP status if any.

    The message never holds the key, the question or any document text, so it is safe to log.
    """

    TIMEOUT = "timeout"
    NETWORK = "network"
    HTTP = "http"
    REFUSED = "refused"
    EMPTY = "empty"
    BAD_RESPONSE = "bad_response"
    BAD_KEY = "bad_key"  # the configured key cannot even be put in a header

    def __init__(self, reason: str, status: int | None = None, input_tokens: int = 0, output_tokens: int = 0):
        super().__init__(reason if status is None else f"{reason} {status}")
        self.reason = reason
        self.status = status
        self.input_tokens = input_tokens  # a refused or empty answer can still have cost tokens
        self.output_tokens = output_tokens


class LlmClient(Protocol):
    def complete(self, system: str, user: str, schema: dict | None = None) -> LlmResult:
        """With a JSON schema, the reply's text is JSON held to it."""
