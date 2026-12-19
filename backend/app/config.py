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
    login_max_failures: int = 5
    login_lock_minutes: int = 15

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
