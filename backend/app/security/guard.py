"""Two layers in front of every route (0.27.0), so a route added later is covered without anyone remembering to.

`RequestGuard` refuses a request for an unknown host name, a changing request from another origin, too many requests from
one address and a body that is too large, all before any route or sign-in check reads it. `SecurityHeaders` adds the
response headers, to refusals as well. Both are plain ASGI. Ordinary bodies are small and are read here to be measured;
an upload is counted as it streams past, so it is never held in memory whole.
"""

from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import settings
from app.security import events
from app.security.rate_limit import REQUESTS, limiter, wait_message

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
UPLOAD_PATH = "/api/documents/upload"
FORM_OVERHEAD_BYTES = 64 * 1024  # the multipart wrapping around an uploaded file
# Over this a file is certainly too large; between `max_upload_bytes` and this the route says so in its own words.
UPLOAD_SLACK_BYTES = 1024 * 1024


def host_name(header: str) -> str:
    """The name in a Host header without its port; `[::1]` keeps its brackets."""
    header = header.strip().lower()
    if header.startswith("["):
        return header[: header.find("]") + 1]
    return header.split(":", 1)[0]


def host_allowed(header: str) -> bool:
    allowed = settings.allowed_hosts_list
    return "*" in allowed or host_name(header) in allowed


def origin_allowed(headers: Headers) -> bool:
    """Whether a changing request came from the app itself, from a listed origin, or from something that is not a browser."""
    origin = headers.get("origin")
    if origin is not None and origin.lower().rstrip("/") in [o.lower().rstrip("/") for o in settings.cors_origins_list]:
        return True
    site = headers.get("sec-fetch-site")  # set by the browser; a page cannot forge it
    if site is not None:
        return site in ("same-origin", "none")
    if origin is None:
        return True  # browsers always send Origin across origins, so this is curl, a script or a test
    return urlsplit(origin).netloc.lower() == headers.get("host", "").lower()


def body_limit(path: str) -> int:
    if path == UPLOAD_PATH:
        return settings.max_upload_bytes + FORM_OVERHEAD_BYTES + UPLOAD_SLACK_BYTES
    return settings.max_body_bytes


class RequestGuard:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        headers = Headers(scope=scope)
        path = scope["path"]
        address = scope["client"][0] if scope.get("client") else "unknown"

        async def refuse(status: int, detail: str, reason: str, extra: dict[str, str] | None = None) -> None:
            events.record("rate_limited" if status == 429 else "request_refused", reason=reason, ip=address, path=path)
            await JSONResponse({"detail": detail}, status_code=status, headers=extra)(scope, receive, send)

        if not host_allowed(headers.get("host", "")):
            return await refuse(400, "This server does not answer to that address.", "host")
        wait = limiter.hit(REQUESTS, address)
        if wait:
            return await refuse(429, f"Too many requests. {wait_message(wait)}", REQUESTS.name, {"Retry-After": str(wait)})
        if scope["method"] in UNSAFE_METHODS and not origin_allowed(headers):
            return await refuse(403, "This request came from another site and was refused.", "origin")

        limit = body_limit(path)
        too_large = "That is too large to accept."
        if path == UPLOAD_PATH:
            too_large = f"The file is larger than {settings.max_upload_bytes // (1024 * 1024)} MB."
        declared = headers.get("content-length", "")
        if declared.isdigit() and int(declared) > limit:
            return await refuse(413, too_large, "size")

        # A length need not be declared, so the bytes are counted too.
        if path == UPLOAD_PATH:
            received = 0

            async def counted() -> Message:
                nonlocal received
                message = await receive()
                if message["type"] == "http.request":
                    received += len(message.get("body", b""))
                    if received > limit:
                        events.record("request_refused", reason="size", ip=address, path=path)
                        raise HTTPException(status_code=413, detail=too_large)
                return message

            return await self.app(scope, counted, send)

        # Elsewhere read the body here and hand it on in one piece.
        body = bytearray()
        first: Message | None = None
        while first is None:
            message = await receive()
            if message["type"] != "http.request":
                first = message  # the caller went away
                break
            body += message.get("body", b"")
            if len(body) > limit:
                return await refuse(413, too_large, "size")
            if not message.get("more_body", False):
                first = {"type": "http.request", "body": bytes(body), "more_body": False}
        del body

        async def replay() -> Message:
            nonlocal first
            if first is not None:
                message, first = first, None
                return message
            return await receive()

        await self.app(scope, replay, send)


class SecurityHeaders:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in headers_for(scope["path"]).items():
                    headers.setdefault(name, value)
            await send(message)

        await self.app(scope, receive, send_with_headers)


def headers_for(path: str) -> dict[str, str]:
    headers = {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Cross-Origin-Resource-Policy": "same-site",
        "Content-Security-Policy": "frame-ancestors 'none'",  # the documentation pages load their own scripts
    }
    if path.startswith("/api/"):
        headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        headers["Cache-Control"] = "no-store"  # the answers are one person's own data
    if settings.session_cookie_secure:  # the site is served over HTTPS
        headers["Strict-Transport-Security"] = "max-age=31536000"
    return headers
