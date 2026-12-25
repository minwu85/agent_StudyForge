from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://studyforge:studyforge@localhost:5432/studyforge"
    cors_origins: str = "http://localhost:5173"
    storage_dir: str = "storage/documents"

    # Running student code is OFF unless explicitly enabled; see docs/backend.md ("Coding sandbox").
    code_execution_enabled: bool = False
    code_timeout_seconds: float = 5.0
    code_max_output_bytes: int = 10_000

    # Accounts (0.19.0). The scrypt cost is stored inside every hash, so raising it later upgrades old hashes at login.
    password_scrypt_n: int = 2**17
    password_scrypt_r: int = 8
    password_scrypt_p: int = 1
    session_days: int = 14
    session_cookie_name: str = "sf_session"
    session_cookie_secure: bool = False  # set true when the site is served over HTTPS
    login_max_failures: int = 20  # wrong passwords in a row before the account itself locks (one address is held at 5)
    login_lock_minutes: int = 15
    max_sessions_per_user: int = 10

    # Security (0.27.0); the requirements are in docs/security.md.
    environment: Literal["development", "production"] = "development"  # production refuses unsafe settings
    allowed_hosts: str = "localhost,127.0.0.1,[::1]"  # host names this server answers to
    allow_registration: bool = True  # the first account can always be created
    max_body_bytes: int = 1024 * 1024
    max_upload_bytes: int = 20 * 1024 * 1024
    max_pdf_pages: int = 500
    max_pdf_characters: int = 2_000_000
    max_documents_per_user: int = 100

    # The language model (0.22.0) is OFF unless the owner sets both of the first two; each person must also switch AI
    # answers on for themselves. See docs/backend.md ("Language model"). The key is a secret: it is never logged or returned.
    llm_enabled: bool = False
    anthropic_api_key: SecretStr = SecretStr("")
    llm_model: str = "claude-opus-5-6"
    llm_effort: Literal["low", "medium", "high", "xhigh", "max"] = "medium"
    llm_max_output_tokens: int = 16_000
    llm_timeout_seconds: float = 90.0
    llm_max_context_chars: int = 24_000
    llm_daily_limit_per_user: int = 50
    llm_daily_limit_total: int = 200  # for everyone together, so new accounts cannot multiply the bill

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_hosts_list(self) -> list[str]:
        return [host.strip().lower() for host in self.allowed_hosts.split(",") if host.strip()]


settings = Settings()
