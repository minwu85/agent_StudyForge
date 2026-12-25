"""Stops the server starting with a configuration that would undo the defences (0.27.0)."""

from app.config import Settings


class UnsafeConfiguration(RuntimeError):
    pass


def problems(settings: Settings) -> list[str]:
    found = []
    if "*" in settings.cors_origins_list:
        # With credentials allowed, this would let any website read a signed-in person's data.
        found.append("CORS_ORIGINS must list the app's addresses, never *.")
    if settings.environment != "production":
        return found
    if not settings.session_cookie_secure:
        found.append("SESSION_COOKIE_SECURE must be true, and the site served over HTTPS.")
    if any(not origin.startswith("https://") for origin in settings.cors_origins_list if origin != "*"):
        found.append("Every address in CORS_ORIGINS must use https.")
    if "*" in settings.allowed_hosts_list:
        found.append("ALLOWED_HOSTS must name the site, never *.")
    if ":studyforge@" in settings.database_url:
        found.append("DATABASE_URL still has the sample password.")
    if settings.code_execution_enabled:
        found.append("CODE_EXECUTION_ENABLED must be false: the sandbox is not a security boundary.")
    return found


def enforce(settings: Settings) -> None:
    found = problems(settings)
    if found:
        raise UnsafeConfiguration("The server will not start with this configuration. " + " ".join(found))
